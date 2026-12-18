import { WebContents } from 'electron';
import * as https from 'https';
import { SessionStore } from './session-store';
import { IPC } from '../shared/ipc-channels';
import { DeviceCodeInfo } from '../shared/types';

interface HelixResponse<T> { data: T[] }
interface HelixFollowEntry { broadcaster_id: string; broadcaster_login: string }
interface HelixStreamEntry { user_login: string; title: string; viewer_count: number; started_at: string }
interface HelixUserEntry { id: string; login: string; profile_image_url: string }
interface TokenResponse { access_token?: string; refresh_token?: string; message?: string }
interface DeviceCodeResponse {
  device_code?: string;
  user_code?: string;
  verification_uri?: string;
  expires_in?: number;
  interval?: number;
  message?: string;
}

// The Twitch app must be registered with client type "Public": the client ID is
// shipped in the app and no client secret exists (a desktop app can't keep one).
/* istanbul ignore next */
const CLIENT_ID = process.env.TWITCH_CLIENT_ID ?? 'TWITCH_CLIENT_ID';
const SCOPES = 'user:read:follows chat:read';

export class TwitchClient {
  private store: SessionStore;
  private ui: WebContents;
  private refreshInFlight: Promise<string> | null = null;
  private loginGeneration = 0;
  private loginPollTimer: ReturnType<typeof setTimeout> | null = null;
  private followingPollTimer: ReturnType<typeof setInterval> | null = null;

  constructor(store: SessionStore, ui: WebContents) {
    this.store = store;
    this.ui = ui;
  }

  // Public-client refresh tokens are single-use, so concurrent callers (e.g. several
  // slots hitting an auth error at once) must share one refresh, not race with it.
  validateAndRefresh(): Promise<string> {
    if (!this.refreshInFlight) {
      this.refreshInFlight = this.doValidateAndRefresh().finally(() => { this.refreshInFlight = null; });
    }
    return this.refreshInFlight;
  }

  private async doValidateAndRefresh(): Promise<string> {
    const auth = this.store.getAuth();
    if (!auth) return '';

    const valid = await this.validateToken(auth.twitchToken);
    if (valid) return auth.twitchToken;

    console.log('[twitch] token invalid, attempting refresh...');
    try {
      const tokens = await this.post<TokenResponse>('https://id.twitch.tv/oauth2/token', {
        client_id: CLIENT_ID,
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

  // Device Code Grant Flow: no client secret, no local redirect server.
  // Returns the code to show the user; polling continues in the background and
  // ends with AUTH_CHANGED (success) or AUTH_LOGIN_FAILED (expired/denied/error).
  async startLoginFlow(): Promise<DeviceCodeInfo | null> {
    this.cancelLogin();
    const gen = ++this.loginGeneration;

    let device: DeviceCodeResponse;
    try {
      device = await this.post<DeviceCodeResponse>('https://id.twitch.tv/oauth2/device', {
        client_id: CLIENT_ID,
        scopes: SCOPES,
      });
    } catch (err) {
      console.error('[twitch] device code request failed:', (err as Error).message);
      return null;
    }
    if (!device.device_code || !device.user_code || !device.verification_uri) {
      console.error('[twitch] device code request rejected:', device.message ?? 'unknown error');
      return null;
    }

    const deadline = Date.now() + (device.expires_in ?? 1800) * 1000;
    // The activation page is not opened automatically: the Settings panel shows the code
    // with an "Open twitch.tv/activate" button, so the user decides when to switch to the browser.
    this.scheduleDevicePoll(gen, device.device_code, (device.interval ?? 5) * 1000, deadline);

    return {
      userCode: device.user_code,
      verificationUri: device.verification_uri,
      expiresIn: device.expires_in ?? 1800,
    };
  }

  cancelLogin(): void {
    this.loginGeneration++;
    if (this.loginPollTimer) {
      clearTimeout(this.loginPollTimer);
      this.loginPollTimer = null;
    }
  }

  private scheduleDevicePoll(gen: number, deviceCode: string, intervalMs: number, deadline: number): void {
    this.loginPollTimer = setTimeout(() => {
      this.loginPollTimer = null;
      this.pollDeviceToken(gen, deviceCode, intervalMs, deadline)
        .catch(err => console.error('[twitch] device poll error', err));
    }, intervalMs);
  }

  private async pollDeviceToken(gen: number, deviceCode: string, intervalMs: number, deadline: number): Promise<void> {
    if (gen !== this.loginGeneration) return;
    if (Date.now() >= deadline) { this.failLogin(gen, 'device code expired'); return; }

    let tokens: TokenResponse;
    try {
      tokens = await this.post<TokenResponse>('https://id.twitch.tv/oauth2/token', {
        client_id: CLIENT_ID,
        scopes: SCOPES,
        device_code: deviceCode,
        grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
      });
    } catch (err) {
      // Transient network error: keep polling until the code expires.
      console.warn('[twitch] device poll request failed:', (err as Error).message);
      if (gen === this.loginGeneration) this.scheduleDevicePoll(gen, deviceCode, intervalMs, deadline);
      return;
    }
    if (gen !== this.loginGeneration) return;

    if (tokens.access_token && tokens.refresh_token) {
      try {
        await this.completeLogin(tokens.access_token, tokens.refresh_token);
      } catch (err) {
        this.failLogin(gen, (err as Error).message);
      }
      return;
    }

    if (tokens.message === 'authorization_pending') {
      this.scheduleDevicePoll(gen, deviceCode, intervalMs, deadline);
    } else if (tokens.message === 'slow_down') {
      this.scheduleDevicePoll(gen, deviceCode, intervalMs + 5000, deadline);
    } else {
      this.failLogin(gen, tokens.message ?? 'unknown error');
    }
  }

  private failLogin(gen: number, reason: string): void {
    if (gen !== this.loginGeneration) return;
    console.error('[twitch] device login failed:', reason);
    this.ui.send(IPC.AUTH_LOGIN_FAILED);
  }

  private async completeLogin(accessToken: string, refreshToken: string): Promise<void> {
    const user = await this.fetchUser(accessToken);
    const auth = {
      twitchToken: accessToken,
      refreshToken,
      username: user.login,
      avatar: user.profile_image_url,
    };
    this.store.setAuth(auth);
    this.ui.send(IPC.AUTH_CHANGED, auth);
    this.startFollowingPoll();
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
