import { shell } from 'electron';

/**
 * Domains (and all their subdomains) the HLS proxy (PLAYER_FETCH_HLS) may fetch from.
 * Seen in practice: streamlink hands out `https://<pop>.playlist.ttvnw.net/...` media playlists
 * whose segments live on `https://<id>.j.cloudfront.hls.ttvnw.net/...`; older and other edges
 * use `usher.ttvnw.net`, `video-weaver.<pop>.hls.ttvnw.net` and `video-edge-*.ttvnw.net`.
 * `live-video.net` is the Amazon IVS edge Twitch also serves playlists from.
 * Anything else (localhost, LAN addresses, other sites, other schemes) is refused, so the
 * stream views cannot use the main process as an open proxy.
 */
export const HLS_DOMAINS = ['ttvnw.net', 'live-video.net', 'twitch.tv'] as const;

/** Hosts the UI may open in the default browser (release pages, Twitch device login). */
export const EXTERNAL_HOSTS = ['github.com', 'twitch.tv', 'www.twitch.tv', 'streamlink.github.io'] as const;

function parseHttps(url: unknown): URL | null {
  if (typeof url !== 'string') return null;
  let u: URL;
  try { u = new URL(url); } catch { return null; }
  // No credentials and no custom port: a real Twitch/GitHub URL never has either.
  if (u.protocol !== 'https:' || u.username || u.password || u.port) return null;
  return u;
}

function onDomain(host: string, domain: string): boolean {
  return host === domain || host.endsWith(`.${domain}`);
}

/** True for an https URL on one of HLS_DOMAINS. */
export function isAllowedHlsUrl(url: unknown): boolean {
  const u = parseHttps(url);
  return !!u && HLS_DOMAINS.some(d => onDomain(u.hostname, d));
}

/** True for an https URL whose host is exactly one of `hosts` (any https host when omitted). */
export function isAllowedExternalUrl(url: unknown, hosts?: readonly string[]): boolean {
  const u = parseHttps(url);
  return !!u && (!hosts || hosts.includes(u.hostname));
}

/** Open `url` in the default browser if isAllowedExternalUrl allows it; otherwise refuse (and log). */
export async function openExternalSafe(url: unknown, hosts?: readonly string[]): Promise<boolean> {
  if (!isAllowedExternalUrl(url, hosts)) {
    console.warn('[open-external] refused:', String(url).slice(0, 100));
    return false;
  }
  await shell.openExternal(url as string);
  return true;
}

/** True when the chat view may navigate to `url`: Twitch pages (twitch.tv and subdomains) over https. */
export function isAllowedChatUrl(url: unknown): boolean {
  const u = parseHttps(url);
  return !!u && onDomain(u.hostname, 'twitch.tv');
}

/**
 * True for Twitch's own login/sign-up pages, which the chat opens as a popup. Those stay in the
 * app (in the chat session, so the login sticks); every other popup opens in the default browser.
 */
export function isTwitchLoginUrl(url: unknown): boolean {
  const u = parseHttps(url);
  if (!u || !isAllowedChatUrl(url)) return false;
  return u.hostname === 'id.twitch.tv' || u.hostname === 'passport.twitch.tv'
    || /^\/(login|signup|passport-callback)(\/|$)/.test(u.pathname);
}
