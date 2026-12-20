/** A Twitch rendition name such as '1080p60', '720p' or (older Twitch naming) '480p30'. */
export type NamedQuality = `${number}p` | `${number}p${number}`;
/**
 * How a stream picks its rendition (see stream-view/levels.ts):
 * - 'auto': hls.js picks by bandwidth (ABR), uncapped.
 * - 'match': ABR, but never above what the tile can show (its size × devicePixelRatio).
 * - 'best' / 'worst': the highest / lowest rendition, pinned.
 * - a NamedQuality: that rendition pinned; a channel without it plays the nearest lower one.
 */
export type Quality = 'auto' | 'match' | 'best' | 'worst' | NamedQuality;
/**
 * The lowest rendition Auto / Match tile size may pick (Settings > Lowest auto quality): 'any'
 * leaves it to the tile size and bandwidth; a height ('480p') keeps small tiles at least that sharp,
 * so a tile that becomes main does not start from a blurry picture.
 */
export type MinAutoQuality = 'any' | '360p' | '480p' | '720p';
export const MIN_AUTO_QUALITIES: readonly MinAutoQuality[] = ['any', '360p', '480p', '720p'];
export type AudioMode = 'multi' | 'single';
export type StreamStatus = 'empty' | 'loading' | 'playing' | 'offline' | 'paused' | 'error' | 'network_error';
/**
 * Why a slot is in `error` (can't play), sent by main with that status on `STREAM_STATUS`.
 * The renderer translates it; a player-reported `error` arrives without one and means `unknown`.
 */
export type StreamErrorReason = 'unauthorized' | 'not_found' | 'streamlink_missing' | 'unknown';

export interface SlotBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface StreamSlotState {
  channel: string | null;
  quality: Quality;
  volume: number;
  delay: number | null;
  status: StreamStatus;
  /** The channel's renditions, highest first (from the player's levels); null until known. */
  availableQualities: Quality[] | null;
  /** Title and category streamlink reported when the stream started; null/absent when unknown. */
  meta?: StreamMeta | null;
  /** Far behind live (over 30 s, until back under 25 s: renderer/behind-live.ts); absent: no. */
  behindLive?: boolean;
  /** When main's next background retry of this dead tile is due (epoch ms); absent/null: none. */
  retryAt?: number | null;
  /** Why the slot can't play while its status is `error`; null/absent otherwise. */
  errorReason?: StreamErrorReason | null;
  /**
   * When the tile last came back by itself: its status went from `offline` / `network_error`
   * (through any `loading`) to `playing` (epoch ms); null/absent: never. The pill glows green for
   * a few seconds after it (BACK_LIVE_GLOW_MS); a window title could use it too.
   */
  backLiveAt?: number | null;
  /** Set while the tile is offline / disconnected, so the next `playing` counts as back live. */
  wasDead?: boolean;
  /** The picture stopped: no new frame for 10 s while playing (the player reports it). */
  frozen?: boolean;
  /** The rendition the player is showing (e.g. '720p60'; multivariant playlists only); null/absent: unknown. */
  playingLevel?: string | null;
}

export interface Session {
  slotCount: number;
  streams: (string | null)[];
  mainSlot: number | null;
  audioSlot: number;
  mutedSlots: number[];
  pausedSlots?: number[];
  volumes?: number[];
}

export interface Preset {
  name: string;
  streams: (string | null)[];
  slotCount: number;
}

export interface DeviceCodeInfo {
  userCode: string;
  verificationUri: string;
  expiresIn: number;
}

export interface Preferences {
  chatPanelOpen: boolean;
  defaultQuality: Quality;
  audioMode: AudioMode;
  lowLatency: boolean;
  /** Play slightly faster after a stall until back near live. Optional: older saved data has none (on). */
  catchUp?: boolean;
  /** Floor for Auto / Match tile size. Optional: older saved data has none ('any'). */
  minAutoQuality?: MinAutoQuality;
  savePauseState: boolean;
  saveQualityState: boolean;
  locale?: 'en' | 'ru';
  hardwareAcceleration: boolean;
  /** Window stays above other windows (top bar pin). Optional: older saved data has no flag. */
  alwaysOnTop?: boolean;
  /** Chat panel width in px, dragged at its left edge (CHAT_WIDTH_MIN–CHAT_WIDTH_MAX). Absent: CHAT_PANEL_WIDTH. */
  chatPanelWidth?: number;
}

/** Normal (non-maximized, non-fullscreen) bounds, from `BrowserWindow.getNormalBounds()`. */
export interface WindowBounds extends SlotBounds {
  /** Optional: data saved by older versions has no flag. */
  isMaximized?: boolean;
}

/** What the renderer gets about the login (see toPublicAuth): never the tokens. */
export interface PublicAuth {
  username: string;
  avatar: string;
}

/** Live numbers from a stream's player (Stats panel). */
export interface StreamStats {
  width: number;
  height: number;
  /** Seconds of media buffered ahead. */
  bufferLength: number;
  /** Estimated bandwidth, kbps. */
  bandwidth: number;
  /** Frames rendered per second since the previous sample; absent on the first sample after a start. */
  fps?: number;
}

/** Sent with PLAYER_LOAD: how the player should play this stream. */
export interface PlayerLoadOptions {
  /** Stay close to the live edge (Settings > Low latency), read when the stream starts. */
  lowLatency: boolean;
  /** Catch up to live by playing slightly faster (Settings > Catch up to live); PLAYER_CATCH_UP changes it later. */
  catchUp: boolean;
  /** The rendition to play; PLAYER_SET_QUALITY changes it later without a reload. Absent: 'best'. */
  quality?: Quality;
  /** Floor for Auto / Match tile size; PLAYER_MIN_AUTO_QUALITY changes it later. Absent: 'any'. */
  minAutoQuality?: MinAutoQuality;
  /**
   * The URL is Twitch's multivariant playlist (every rendition): the player picks the rendition
   * itself and reports the names it found. False: a single rendition's playlist (fallback).
   */
  master?: boolean;
}

/** What streamlink says about a live stream (`--json` metadata). Empty strings when it says nothing. */
export interface StreamMeta {
  title: string;
  category: string;
  /** The channel's display name (streamlink's `author`, e.g. 'xQc'); '' or absent when unknown. */
  author?: string;
}

/** PLAYER_FETCH_HLS result: the body and how long main waited for the response headers. */
export interface HlsFetchResult {
  data: ArrayBuffer;
  /** ms from sending the request to the response headers (time to first byte). */
  ttfbMs: number;
}

/** A live channel the user follows (Helix /streams/followed). `game` is '' when Twitch has no category. */
export interface FollowedLive {
  login: string;
  title: string;
  viewers: number;
  game: string;
  /** Helix `thumbnail_url`: a template with `{width}` / `{height}` (see previewUrl). Absent: none. */
  thumbnail?: string;
}

/** The user's followed channels: live ones (most watched first, as Helix sends them) and offline logins. */
export interface FollowingResult {
  live: FollowedLive[];
  offline: string[];
}

/** Viewer count, start time, title and category of a live stream (Helix). */
export interface StreamInfo {
  viewerCount: number;
  startedAt: string;
  /** Optional: absent when Helix sent none. */
  title?: string;
  /** Category (Helix `game_name`); '' or absent when there is none. */
  category?: string;
}

/** Where the chat panel goes, and for which channel. */
export interface ChatUpdateArgs extends SlotBounds {
  open: boolean;
  channel: string | null;
}

export interface StreamlinkStatus {
  available: boolean;
  version?: string;
  checking?: boolean;
  downloading?: boolean;
  progress?: number;
  extracting?: boolean;
  /** Background update of the app-managed copy (Windows); streams keep playing meanwhile. */
  updating?: boolean;
}

/**
 * What Settings > About shows, pulled by the UI on mount (`APP_INFO_GET`) so a renderer reload or
 * a push sent before it subscribed never leaves "…". `streamlinkStatus` is null until the resolver
 * has reported anything; the `STREAMLINK_STATUS` push fills it in later.
 */
export interface AppInfo {
  appVersion: string;
  streamlinkStatus: StreamlinkStatus | null;
  /** The app version when this launch is the first one after an update (else null). */
  updatedTo: string | null;
}

export interface UpdateInfo {
  latestVersion: string;
  releaseUrl: string;
}

/**
 * App side of a manual update check (`IPC.CHECK_FOR_UPDATES`). `available` is for builds without
 * the auto-updater (macOS, Linux, dev): a newer GitHub release the user installs by hand.
 */
export type AppUpdateCheck =
  | { state: 'upToDate' }
  | { state: 'available'; version: string; releaseUrl: string }
  | { state: 'downloading'; version: string; percent: number }
  | { state: 'ready'; version: string }
  | { state: 'failed' };

/**
 * Streamlink side of an update check. A newer version is shown by About's own link (a
 * user-installed streamlink) or updated in the background (`updating`, the app-managed copy).
 * `unknown`: streamlink is not found (yet), so there is no version to compare.
 */
export type StreamlinkUpdateCheck = 'upToDate' | 'available' | 'updating' | 'failed' | 'unknown';

/** Result of `IPC.CHECK_FOR_UPDATES` (Settings > About "Check for updates"). */
export interface UpdateCheckResult {
  app: AppUpdateCheck;
  streamlink: StreamlinkUpdateCheck;
}

/** Payload of `IPC.UPDATE_AVAILABLE`. */
export interface AvailableUpdates {
  app?: UpdateInfo;
  streamlink?: UpdateInfo;
}

export interface StoredData {
  auth: {
    twitchToken: string;
    refreshToken: string;
    username: string;
    avatar: string;
  } | null;
  lastSession: Session | null;
  presets: Preset[];
  preferences: Preferences;
  streamQualities: Record<string, Quality>;
  /** Remembered volume (0–1) per channel, keyed by lowercased Twitch login. */
  channelVolumes: Record<string, number>;
  windowBounds: WindowBounds | null;
  /** The app version of the last launch; a different one at start means the app was updated. */
  lastRunVersion: string | null;
  /** Where the popped-out chat window was last (normal bounds); null: never opened. */
  chatPopoutBounds: SlotBounds | null;
  /** Channels last added to a tile, newest first, lowercased (Add streams > Channel quick picks). */
  recentChannels: string[];
}

/** Quality modes that are not a rendition name, listed first in pickers. */
export const QUALITY_MODES: Quality[] = ['auto', 'match'];
/** The usual Twitch renditions, highest first: shown until a stream reports its own. */
export const NAMED_QUALITIES: NamedQuality[] = ['1080p60', '720p60', '720p', '480p', '360p', '160p'];
/** Every choice a picker offers before the channel's renditions are known. */
export const QUALITIES: Quality[] = [...QUALITY_MODES, 'best', ...NAMED_QUALITIES, 'worst'];
/** The picker's choices for a channel whose renditions are `named` (highest first). */
export function qualityChoices(named: readonly Quality[] | null): Quality[] {
  if (!named) return QUALITIES;
  const renditions = named.filter(q => q !== 'best' && q !== 'worst' && !QUALITY_MODES.includes(q));
  return [...QUALITY_MODES, 'best', ...renditions, 'worst'];
}
export const DEFAULT_SLOT_COUNT = 4;
/** Default chat panel width (the panel's whole column: drag handle + chat). */
export const CHAT_PANEL_WIDTH = 320;
export const CHAT_WIDTH_MIN = 260;
export const CHAT_WIDTH_MAX = 600;
/** How many recently added channels main keeps (the Channel tab shows up to 10 of them). */
export const RECENT_CHANNELS_MAX = 20;
export const MAX_SLOTS = 20;
