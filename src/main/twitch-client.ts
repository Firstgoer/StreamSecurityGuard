import { WebContents } from 'electron';
import * as https from 'https';
import { SessionStore } from './session-store';
import { IPC } from '../shared/ipc-channels';
import { DeviceCodeInfo } from '../shared/types';

interface HelixResponse<T> { data: T[]; pagination?: { cursor?: string } }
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
// Twitch requires apps to validate tokens hourly; it also refreshes ours before it expires.
const TOKEN_CHECK_INTERVAL_MS = 60 * 60 * 1000;
// Helix lists return at most 100 entries per page; stop after this many pages (10 000
// entries) so a misbehaving cursor can never loop forever.
const MAX_PAGES = 10;

type TokenState = 'valid' | 'invalid' | 'unknown';

/** A Helix call answered with an HTTP error (401 = token expired or revoked). */
export class HelixError extends Error {
  constructor(readonly status: number, path: string) {
    super(`Helix ${path} returned HTTP ${status}`);
  }
}

export class TwitchClient {
  private store: SessionStore;
  private ui: WebContents;
  private refreshInFlight: Promise<string> | null = null;
  private loginGeneration = 0;
  // Bumped by logout(): a refresh or login that awaited across a logout must not store its
  // tokens afterwards (that would silently log the user back in).
  private authGeneration = 0;
  private loginPollTimer: ReturnType<typeof setTimeout> | null = null;
  private tokenCheckTimer: ReturnType<typeof setInterval> | null = null;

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
    const gen = this.authGeneration;

    const state = await this.validateToken(auth.twitchToken);
    if (gen !== this.authGeneration) return '';
    if (state === 'valid') return auth.twitchToken;
    // Offline, timed out or Twitch is having trouble: keep the login and try again later.
    if (state === 'unknown') return auth.twitchToken;

    console.log('[twitch] token invalid, attempting refresh...');
    try {
      const { status, body: tokens } = await this.postWithStatus<TokenResponse>('https://id.twitch.tv/oauth2/token', {
        client_id: CLIENT_ID,
        grant_type: 'refresh_token',
        refresh_token: auth.refreshToken,
      });
      if (gen !== this.authGeneration) return '';
      if (status === 400 || status === 401) {
        // Twitch rejected the refresh token itself (expired after 30 days, revoked, or the
        // app was disconnected): only now is the login really gone.
        console.error('[twitch] refresh token rejected:', tokens.message ?? status);
        this.stopTokenCheck();
        this.store.setAuth(null);
        this.ui.send(IPC.AUTH_CHANGED, null);
        return '';
      }
      if (!tokens.access_token) throw new Error(`no access_token in refresh response (HTTP ${status})`);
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
      // Network error or server trouble: the refresh token was not used up, so keep the
      // login; the next hourly check or Twitch call tries again.
      console.error('[twitch] token refresh failed, will retry:', (err as Error).message);
      return gen === this.authGeneration ? auth.twitchToken : '';
    }
  }

  /** valid: 200. invalid: 401 (expired/revoked). unknown: offline, timeout or server error. */
  private validateToken(token: string): Promise<TokenState> {
    return new Promise((resolve) => {
      const req = https.get(
        'https://id.twitch.tv/oauth2/validate',
        { headers: { Authorization: `OAuth ${token}` } },
        (res) => {
          res.resume();
          resolve(res.statusCode === 200 ? 'valid' : res.statusCode === 401 ? 'invalid' : 'unknown');
        },
      );
      req.on('error', () => resolve('unknown'));
      req.setTimeout(5000, () => req.destroy());
    });
  }

  /** Hourly token check while logged in (keeps long sessions working). */
  startTokenCheck(): void {
    if (this.tokenCheckTimer) return;
    this.tokenCheckTimer = setInterval(() => { void this.validateAndRefresh(); }, TOKEN_CHECK_INTERVAL_MS);
  }

  stopTokenCheck(): void {
    if (this.tokenCheckTimer) {
      clearInterval(this.tokenCheckTimer);
      this.tokenCheckTimer = null;
    }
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

  /** Ends the login: stops polling and the token check, and voids any refresh in flight. */
  logout(): void {
    this.authGeneration++;
    this.cancelLogin();
    this.stopTokenCheck();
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
        await this.completeLogin(gen, tokens.access_token, tokens.refresh_token);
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

  private async completeLogin(gen: number, accessToken: string, refreshToken: string): Promise<void> {
    // The new token isn't stored yet, so call Helix with it directly.
    const user = (await this.helixGet<HelixUserEntry>('/helix/users', accessToken)).data[0];
    // Cancelled or logged out while fetching the user (logout also bumps loginGeneration).
    if (gen !== this.loginGeneration) return;
    const auth = {
      twitchToken: accessToken,
      refreshToken,
      username: user.login,
      avatar: user.profile_image_url,
    };
    this.store.setAuth(auth);
    this.ui.send(IPC.AUTH_CHANGED, auth);
    this.startTokenCheck();
  }

  /** Every live channel the user follows (all pages, not just the first 20/100). */
  async getFollowingLive(): Promise<{ login: string; title: string }[]> {
    const auth = this.store.getAuth();
    if (!auth) return [];
    try {
      const user = await this.fetchUser();
      return await this.fetchLiveFollowed(user.id);
    } catch {
      return [];
    }
  }

  async getFollowingAll(): Promise<{ live: { login: string; title: string }[]; offline: string[] }> {
    const auth = this.store.getAuth();
    if (!auth) return { live: [], offline: [] };
    try {
      const user = await this.fetchUser();
      const followed = await this.helixPaged<HelixFollowEntry>(`/helix/channels/followed?user_id=${user.id}&first=100`);
      if (followed.length === 0) return { live: [], offline: [] };
      const live = await this.fetchLiveFollowed(user.id);
      const liveSet = new Set(live.map(s => s.login));
      const offline = followed.map((c) => c.broadcaster_login).filter(l => !liveSet.has(l)).sort();
      return { live, offline };
    } catch {
      return { live: [], offline: [] };
    }
  }

  private async fetchLiveFollowed(userId: string): Promise<{ login: string; title: string }[]> {
    const streams = await this.helixPaged<HelixStreamEntry>(`/helix/streams/followed?user_id=${userId}&first=100`);
    return streams.map((s) => ({ login: s.user_login, title: s.title }));
  }

  /** Follows Helix cursor pagination (`pagination.cursor` -> `after=`), up to MAX_PAGES pages. */
  private async helixPaged<T>(path: string): Promise<T[]> {
    const items: T[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < MAX_PAGES; page++) {
      const url = cursor ? `${path}&after=${encodeURIComponent(cursor)}` : path;
      const res = await this.helix<T>(url);
      items.push(...(res.data ?? []));
      cursor = res.pagination?.cursor;
      if (!cursor) break;
    }
    return items;
  }

  async getStreamInfo(channel: string): Promise<{ viewerCount: number; startedAt: string } | null> {
    const auth = this.store.getAuth();
    if (!auth) return null;
    try {
      const res = await this.helix<HelixStreamEntry>(`/helix/streams?user_login=${encodeURIComponent(channel.toLowerCase())}`);
      const stream = res.data?.[0];
      if (!stream) return null;
      return { viewerCount: stream.viewer_count, startedAt: stream.started_at };
    } catch {
      return null;
    }
  }

  private fetchUser(): Promise<HelixUserEntry> {
    return this.helix<HelixUserEntry>('/helix/users').then((r) => r.data[0]);
  }

  /** Helix call with the stored token; on 401 refreshes the token once and retries. */
  private async helix<T>(path: string): Promise<HelixResponse<T>> {
    const token = this.store.getAuth()?.twitchToken ?? '';
    try {
      return await this.helixGet<T>(path, token);
    } catch (err) {
      if (!(err instanceof HelixError) || err.status !== 401) throw err;
      const fresh = await this.validateAndRefresh();
      if (!fresh || fresh === token) throw err;
      return this.helixGet<T>(path, fresh);
    }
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
            if (res.statusCode && res.statusCode >= 400) return reject(new HelixError(res.statusCode, path.split('?')[0]));
            try { resolve(JSON.parse(data)); } catch (e) { reject(e); }
          });
        },
      );
      req.on('error', reject);
    });
  }

  private post<T>(url: string, body: Record<string, string>): Promise<T> {
    return this.postWithStatus<T>(url, body).then(r => r.body);
  }

  private postWithStatus<T>(url: string, body: Record<string, string>): Promise<{ status: number; body: T }> {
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
          res.on('end', () => {
            try { resolve({ status: res.statusCode ?? 0, body: JSON.parse(data) }); } catch (e) { reject(e); }
          });
        },
      );
      req.on('error', reject);
      req.write(payload);
      req.end();
    });
  }
}
