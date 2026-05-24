import { WebContents, shell } from 'electron';
import * as crypto from 'crypto';
import * as http from 'http';
import * as https from 'https';
import { SessionStore } from './session-store';
import { IPC } from '../shared/ipc-channels';
import { en, ru } from '../shared/i18n';

interface HelixResponse<T> { data: T[] }
interface HelixFollowEntry { broadcaster_id: string; broadcaster_login: string }
interface HelixStreamEntry { user_login: string; title: string; viewer_count: number; started_at: string }
interface HelixUserEntry { id: string; login: string; profile_image_url: string }
interface TokenResponse { access_token?: string; refresh_token?: string }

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
      const tokens = await this.post<TokenResponse>('https://id.twitch.tv/oauth2/token', {
        client_id: CLIENT_ID,
        client_secret: CLIENT_SECRET,
        grant_type: 'refresh_token',
        refresh_token: auth.refreshToken,
      });
      if (!tokens.access_token) throw new Error('no access_token in refresh response');
      const newAuth = {
        ...auth,
        twitchToken: tokens.access_token,
        refreshToken: tokens.refresh_token ?? auth.refreshToken,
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
      req.setTimeout(5000, () => req.destroy());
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

    const t = this.store.getPreferences().locale === 'ru' ? ru : en;

    const buildPage = (success: boolean) => {
      const heading = success ? t.oauth_success : t.oauth_error;
      const sub = success ? t.oauth_successSub : t.oauth_errorSub;
      return `<!DOCTYPE html><html lang="${this.store.getPreferences().locale}"><head><meta charset="utf-8"><title>StreamSecurityGuard</title></head>
<body style="font-family:sans-serif;text-align:center;padding:60px;background:#0f0f0f;color:#fff">
<h2>${heading}</h2><p>${sub}</p></body></html>`;
    };

    const server = http.createServer((req, res) => {
      const url = new URL(req.url ?? '/', REDIRECT_URI);
      const code = url.searchParams.get('code');
      const html = buildPage(!!code);
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(html);
      server.close();
      if (code && this.pendingVerifier) {
        this.handleCode(code, this.pendingVerifier).catch(err => console.error('OAuth callback error', err));
      }
    });

    const timeout = setTimeout(() => server.close(), 5 * 60 * 1000);
    server.on('close', () => clearTimeout(timeout));
    server.listen(17817, '127.0.0.1');

    shell.openExternal(`https://id.twitch.tv/oauth2/authorize?${params}`);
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
      const followed = await this.helixGet<HelixFollowEntry>(
        `/helix/channels/followed?user_id=${user.id}&first=100`,
        auth.twitchToken,
      );
      const ids = followed.data.map((c) => c.broadcaster_id).join('&user_id=');
      if (!ids) return [];
      const live = await this.helixGet<HelixStreamEntry>(`/helix/streams?user_id=${ids}`, auth.twitchToken);
      return live.data.map((s) => ({ login: s.user_login, title: s.title }));
    } catch {
      return [];
    }
  }

  async getFollowingAll(): Promise<{ live: { login: string; title: string }[]; offline: string[] }> {
    const auth = this.store.getAuth();
    if (!auth) return { live: [], offline: [] };
    try {
      const user = await this.fetchUser(auth.twitchToken);
      const followed = await this.helixGet<HelixFollowEntry>(
        `/helix/channels/followed?user_id=${user.id}&first=100`,
        auth.twitchToken,
      );
      const allLogins: string[] = followed.data.map((c) => c.broadcaster_login);
      if (allLogins.length === 0) return { live: [], offline: [] };
      const ids = followed.data.map((c) => c.broadcaster_id).join('&user_id=');
      const liveRes = await this.helixGet<HelixStreamEntry>(`/helix/streams?user_id=${ids}`, auth.twitchToken);
      const live: { login: string; title: string }[] = liveRes.data.map((s) => ({ login: s.user_login, title: s.title }));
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
      const res = await this.helixGet<HelixStreamEntry>(`/helix/streams?user_login=${encodeURIComponent(channel.toLowerCase())}`, auth.twitchToken);
      const stream = res.data?.[0];
      if (!stream) return null;
      return { viewerCount: stream.viewer_count, startedAt: stream.started_at };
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

  stopFollowingPoll(): void {
    if (this.followingPollTimer) {
      clearInterval(this.followingPollTimer);
      this.followingPollTimer = null;
    }
  }

  private fetchUser(token: string): Promise<HelixUserEntry> {
    return this.helixGet<HelixUserEntry>('/helix/users', token).then((r) => r.data[0]);
  }

  private helixGet<T>(path: string, token: string): Promise<HelixResponse<T>> {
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

  private post<T>(url: string, body: Record<string, string>): Promise<T> {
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
