import { WebContents, BrowserWindow } from 'electron';
import * as crypto from 'crypto';
import * as https from 'https';
import { SessionStore } from './session-store';
import { IPC } from '../shared/ipc-channels';

const CLIENT_ID = process.env.TWITCH_CLIENT_ID ?? 'TWITCH_CLIENT_ID';
const CLIENT_SECRET = process.env.TWITCH_CLIENT_SECRET ?? 'TWITCH_CLIENT_SECRET';
const REDIRECT_URI = 'http://localhost:17817/';
const SCOPES = 'user:read:follows chat:read';

export class TwitchClient {
  private store: SessionStore;
  private ui: WebContents;
  private pendingVerifier: string | null = null;
  private followingPollTimer: ReturnType<typeof setInterval> | null = null;

  constructor(store: SessionStore, ui: WebContents) {
    this.store = store;
    this.ui = ui;
  }

  async validateAndRefresh(): Promise<string> {
    const auth = this.store.getAuth();
    if (!auth) return '';

    const valid = await this.validateToken(auth.twitchToken);
    if (valid) return auth.twitchToken;

    console.log('[twitch] token invalid, attempting refresh...');
    try {
      const tokens = await this.post('https://id.twitch.tv/oauth2/token', {
        client_id: CLIENT_ID,
        client_secret: CLIENT_SECRET,
        grant_type: 'refresh_token',
        refresh_token: auth.refreshToken,
      });
      if (!tokens.access_token) throw new Error('no access_token in refresh response');
      const newAuth = {
        ...auth,
        twitchToken: tokens.access_token as string,
        refreshToken: (tokens.refresh_token as string | undefined) ?? auth.refreshToken,
      };
      this.store.setAuth(newAuth);
      this.ui.send(IPC.AUTH_CHANGED, newAuth);
      console.log('[twitch] token refreshed');
      return newAuth.twitchToken;
    } catch (err) {
      console.error('[twitch] token refresh failed:', (err as Error).message);
      this.store.setAuth(null);
      this.ui.send(IPC.AUTH_CHANGED, null);
      return '';
    }
  }

  private validateToken(token: string): Promise<boolean> {
    return new Promise((resolve) => {
      const req = https.get(
        'https://id.twitch.tv/oauth2/validate',
        { headers: { Authorization: `OAuth ${token}` } },
        (res) => { res.resume(); resolve(res.statusCode === 200); },
      );
      req.on('error', () => resolve(false));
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

    const popup = new BrowserWindow({
      width: 500,
      height: 700,
      webPreferences: { nodeIntegration: false, contextIsolation: true },
      title: 'Connect Twitch',
      autoHideMenuBar: true,
    });

    const handleCallbackUrl = (url: string) => {
      if (!url.startsWith(REDIRECT_URI)) return false;
      const code = new URL(url).searchParams.get('code');
      popup.destroy();
      if (code && this.pendingVerifier) {
        this.handleCode(code, this.pendingVerifier).catch(err => console.error('OAuth callback error', err));
      }
      return true;
    };

    popup.webContents.on('will-redirect', (_event, url) => { handleCallbackUrl(url); });
    popup.webContents.on('will-navigate', (event, url) => { if (handleCallbackUrl(url)) event.preventDefault(); });

    popup.loadURL(`https://id.twitch.tv/oauth2/authorize?${params}`);
  }

  private async handleCode(code: string, verifier: string): Promise<void> {
    try {
      const tokens = await this.exchangeCode(code, verifier);
      this.pendingVerifier = null;
      const user = await this.fetchUser(tokens.access_token);
      const auth = {
        twitchToken: tokens.access_token,
        refreshToken: tokens.refresh_token,
        username: user.login,
        avatar: user.profile_image_url,
      };
      this.store.setAuth(auth);
      this.ui.send(IPC.AUTH_CHANGED, auth);
      this.startFollowingPoll();
    } catch (err) {
      console.error('OAuth exchange failed', err);
    }
  }

  private exchangeCode(code: string, verifier: string): Promise<{ access_token: string; refresh_token: string }> {
    return this.post('https://id.twitch.tv/oauth2/token', {
      client_id: CLIENT_ID,
      client_secret: CLIENT_SECRET,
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

  async getFollowingAll(): Promise<{ live: { login: string; title: string }[]; offline: string[] }> {
    const auth = this.store.getAuth();
    if (!auth) return { live: [], offline: [] };
    try {
      const user = await this.fetchUser(auth.twitchToken);
      const followed = await this.helixGet(
        `/helix/channels/followed?user_id=${user.id}&first=100`,
        auth.twitchToken,
      );
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const allLogins: string[] = followed.data.map((c: any) => c.broadcaster_login as string);
      if (allLogins.length === 0) return { live: [], offline: [] };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const ids = followed.data.map((c: any) => c.broadcaster_id).join('&user_id=');
      const liveRes = await this.helixGet(`/helix/streams?user_id=${ids}`, auth.twitchToken);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const live: { login: string; title: string }[] = liveRes.data.map((s: any) => ({ login: s.user_login as string, title: s.title as string }));
      const liveSet = new Set(live.map(s => s.login));
      const offline = allLogins.filter(l => !liveSet.has(l)).sort();
      return { live, offline };
    } catch {
      return { live: [], offline: [] };
    }
  }

  async getStreamInfo(channel: string): Promise<{ viewerCount: number; startedAt: string } | null> {
    const auth = this.store.getAuth();
    if (!auth) return null;
    try {
      const res = await this.helixGet(`/helix/streams?user_login=${encodeURIComponent(channel.toLowerCase())}`, auth.twitchToken);
      const stream = res.data?.[0];
      if (!stream) return null;
      return { viewerCount: stream.viewer_count as number, startedAt: stream.started_at as string };
    } catch {
      return null;
    }
  }

  startFollowingPoll(): void {
    if (this.followingPollTimer) return;
    this.followingPollTimer = setInterval(async () => {
      const channels = await this.getFollowingLive();
      this.ui.send(IPC.FOLLOWING_LIST, channels.map(c => c.login));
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
            'Content-Length': Buffer.byteLength(payload),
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
