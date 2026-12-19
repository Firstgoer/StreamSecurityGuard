export type Quality = 'best' | '1080p60' | '720p60'  | '720p30' | '720p' | '480p30' | '480p' | '360p30' | '360p'  | '160p30' | 'worst';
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
  availableQualities: Quality[] | null;
  /** When main's next background retry of this dead tile is due (epoch ms); absent/null: none. */
  retryAt?: number | null;
  /** Why the slot can't play while its status is `error`; null/absent otherwise. */
  errorReason?: StreamErrorReason | null;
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
  savePauseState: boolean;
  saveQualityState: boolean;
  locale?: 'en' | 'ru';
  hardwareAcceleration: boolean;
  /** Window stays above other windows (top bar pin). Optional: older saved data has no flag. */
  alwaysOnTop?: boolean;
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
}

/** A live channel the user follows (Helix /streams/followed). `game` is '' when Twitch has no category. */
export interface FollowedLive {
  login: string;
  title: string;
  viewers: number;
  game: string;
}

/** The user's followed channels: live ones (most watched first, as Helix sends them) and offline logins. */
export interface FollowingResult {
  live: FollowedLive[];
  offline: string[];
}

/** Viewer count and start time of a live stream (Helix). */
export interface StreamInfo {
  viewerCount: number;
  startedAt: string;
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
}

export const QUALITIES: Quality[] = ['best', '1080p60', '720p60', '720p30', '720p', '480p30', '480p', '360p30', '360p', '160p30', 'worst'];
export const DEFAULT_SLOT_COUNT = 4;
export const CHAT_PANEL_WIDTH = 320;
export const MAX_SLOTS = 20;
