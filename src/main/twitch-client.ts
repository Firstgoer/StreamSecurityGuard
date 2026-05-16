import { BrowserWindow, shell, app } from 'electron';
import * as crypto from 'crypto';
import * as https from 'https';
import { SessionStore } from './session-store';
import { IPC } from '../shared/ipc-channels';

const CLIENT_ID = process.env.TWITCH_CLIENT_ID ?? 'YOUR_TWITCH_CLIENT_ID';
const REDIRECT_URI = 'streamguard://auth/callback';
const SCOPES = 'user:read:follows chat:read';

export class TwitchClient {
  private store: SessionStore;
  private win: BrowserWindow;
  private pendingVerifier: string | null = null;
  private followingPollTimer: ReturnType<typeof setInterval> | null = null;

  constructor(store: SessionStore, win: BrowserWindow) {
    this.store = store;
    this.win = win;
    app.on('open-url', (_event, url) => this.handleCallback(url));
    app.on('second-instance', (_e, argv) => {
      const url = argv.find(a => a.startsWith('streamguard://'));
      if (url) this.handleCallback(url);
    });
  }

  async startLoginFlow(): Promise<void> {
    const verifier = crypto.randomBytes(32).toString('base64url');
    const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
    this.pendingVerifier = verifier;

    const params = new URLSearchParams({
      client_id: CLIENT_ID,
      redirect_uri: REDIRECT_URI,
      response_type: 'code',
      scope: SCOPES,
      code_challenge: challenge,
      code_challenge_method: 'S256',
    });
    await shell.openExternal(`https://id.twitch.tv/oauth2/authorize?${params}`);
  }

  private async handleCallback(url: string): Promise<void> {
    const parsed = new URL(url);
    const code = parsed.searchParams.get('code');
    if (!code || !this.pendingVerifier) return;

    try {
      const tokens = await this.exchangeCode(code, this.pendingVerifier);
      this.pendingVerifier = null;
      const user = await this.fetchUser(tokens.access_token);
      const auth = {
        twitchToken: tokens.access_token,
        refreshToken: tokens.refresh_token,
        username: user.login,
        avatar: user.profile_image_url,
      };
      this.store.setAuth(auth);
      this.win.webContents.send(IPC.AUTH_CHANGED, auth);
      this.startFollowingPoll();
    } catch (err) {
      console.error('OAuth exchange failed', err);
    }
  }

  private exchangeCode(code: string, verifier: string): Promise<{ access_token: string; refresh_token: string }> {
    return this.post('https://id.twitch.tv/oauth2/token', {
      client_id: CLIENT_ID,
      code,
      code_verifier: verifier,
      grant_type: 'authorization_code',
      redirect_uri: REDIRECT_URI,
    });
  }

  async getFollowingLive(): Promise<{ login: string; title: string }[]> {
    const auth = this.store.getAuth();
    if (!auth) return [];
    try {
      const user = await this.fetchUser(auth.twitchToken);
      const followed = await this.helixGet(
        `/helix/channels/followed?user_id=${user.id}&first=100`,
        auth.twitchToken,
      );
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const ids = followed.data.map((c: any) => c.broadcaster_id).join('&user_id=');
      if (!ids) return [];
      const live = await this.helixGet(`/helix/streams?user_id=${ids}`, auth.twitchToken);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return live.data.map((s: any) => ({ login: s.user_login, title: s.title }));
    } catch {
      return [];
    }
  }

  startFollowingPoll(): void {
    if (this.followingPollTimer) return;
    this.followingPollTimer = setInterval(async () => {
      const channels = await this.getFollowingLive();
      this.win.webContents.send(IPC.FOLLOWING_LIST, channels.map(c => c.login));
    }, 60_000);
  }

  private fetchUser(token: string): Promise<{ id: string; login: string; profile_image_url: string }> {
    return this.helixGet('/helix/users', token).then((r: { data: { id: string; login: string; profile_image_url: string }[] }) => r.data[0]);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private helixGet(path: string, token: string): Promise<any> {
    return new Promise((resolve, reject) => {
      const req = https.get(
        `https://api.twitch.tv${path}`,
        { headers: { Authorization: `Bearer ${token}`, 'Client-Id': CLIENT_ID } },
        (res) => {
          let data = '';
          res.on('data', d => (data += d));
          res.on('end', () => {
            try { resolve(JSON.parse(data)); } catch (e) { reject(e); }
          });
        },
      );
      req.on('error', reject);
    });
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private post(url: string, body: Record<string, string>): Promise<any> {
    const payload = new URLSearchParams(body).toString();
    return new Promise((resolve, reject) => {
      const u = new URL(url);
      const req = https.request(
        {
          hostname: u.hostname,
          path: u.pathname,
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            'Content-Length': payload.length,
          },
        },
        (res) => {
          let data = '';
          res.on('data', d => (data += d));
          res.on('end', () => { try { resolve(JSON.parse(data)); } catch (e) { reject(e); } });
        },
      );
      req.on('error', reject);
      req.write(payload);
      req.end();
    });
  }
}
