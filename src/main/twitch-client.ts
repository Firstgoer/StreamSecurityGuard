import { WebContents, shell } from 'electron';
import * as crypto from 'crypto';
import * as http from 'http';
import * as https from 'https';
import { SessionStore } from './session-store';
import { IPC } from '../shared/ipc-channels';

const CLIENT_ID = process.env.TWITCH_CLIENT_ID ?? 'TWITCH_CLIENT_ID';
const CALLBACK_PORT = 17817;
const REDIRECT_URI = `http://localhost:${CALLBACK_PORT}/`;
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

  async startLoginFlow(): Promise<void> {
    const verifier = crypto.randomBytes(32).toString('base64url');
    const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
    this.pendingVerifier = verifier;

    // Start a one-shot local server to receive the OAuth callback
    await this.startCallbackServer();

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

  private startCallbackServer(): Promise<void> {
    return new Promise((resolve, reject) => {
      const server = http.createServer();
      server.on('request', (req: http.IncomingMessage, res: http.ServerResponse) => {
        const url = new URL(req.url ?? '/', `http://localhost:${CALLBACK_PORT}`);
        const code = url.searchParams.get('code');

        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(`<!DOCTYPE html>
<html><head><meta charset="utf-8">
<script>
  // window.open() tabs close via script; for direct-nav tabs some browsers block it.
  // We open a new tab from here that closes itself immediately, which also closes this page.
  try { window.close(); } catch(_) {}
  setTimeout(() => { try { window.close(); } catch(_) {} }, 200);
</script></head>
<body style="font-family:system-ui;background:#0a0a12;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;height:100vh;gap:12px;margin:0">
<h2 style="margin:0">Logged in &#10003;</h2>
<p style="color:#6b7280;margin:0">You can close this tab and return to StreamSecurityGuard.</p>
<button onclick="window.close()" style="margin-top:8px;background:#4f46e5;border:none;color:#fff;padding:8px 20px;border-radius:6px;cursor:pointer;font-size:14px">Close tab</button>
</body></html>`);
        server.close();

        if (code && this.pendingVerifier) {
          this.handleCode(code, this.pendingVerifier).catch(err => console.error('OAuth callback error', err));
        }
      });
      server.on('error', reject);
      server.listen(CALLBACK_PORT, '127.0.0.1', () => resolve());
    });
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
