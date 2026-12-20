import 'electron-log/preload';
import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import { IPC } from './shared/ipc-channels';
import type {
  SlotBounds, Quality, AudioMode, MinAutoQuality, Session, Preset, Preferences, DeviceCodeInfo, PublicAuth,
  StreamlinkStatus, AppInfo, FollowingResult, AvailableUpdates, UpdateCheckResult, StreamStats, StreamInfo, ChatUpdateArgs, StreamErrorReason, StreamMeta,
} from './shared/types';

/** Unsubscribes a push-event listener added by one of the `on*` functions below. */
export type Unsubscribe = () => void;

/**
 * Listen to a main → renderer push channel. Returns a function that removes exactly this
 * listener (the wrapper registered with ipcRenderer), so effects can clean up on unmount.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function subscribe<A extends any[]>(channel: string, listener: (...args: A) => void): Unsubscribe {
  const wrapper = (_e: IpcRendererEvent, ...args: unknown[]) => listener(...(args as A));
  ipcRenderer.on(channel, wrapper);
  return () => { ipcRenderer.removeListener(channel, wrapper); };
}

const electronApi = {
  // Stats
  setStatsEnabled: (slotIndex: number, enabled: boolean) =>
      ipcRenderer.invoke(IPC.SET_STATS_ENABLED, slotIndex, enabled),

  // Stream control
  addStream:     (slotIndex: number, channel: string, quality: Quality) =>
      ipcRenderer.invoke(IPC.ADD_STREAM, slotIndex, channel, quality),
  removeStream:  (slotIndex: number) =>
      ipcRenderer.invoke(IPC.REMOVE_STREAM, slotIndex),
  refreshStream: (slotIndex: number, channel: string, quality: Quality) =>
      ipcRenderer.invoke(IPC.REFRESH_STREAM, slotIndex, channel, quality),
  setQuality:    (slotIndex: number, channel: string, quality: Quality) =>
      ipcRenderer.invoke(IPC.SET_QUALITY, slotIndex, channel, quality),
  /** `fade`: the player ramps the volume over ~100 ms instead of cutting (single mode source switch). */
  setMute:       (slotIndex: number, muted: boolean, fade?: boolean) =>
      fade ? ipcRenderer.invoke(IPC.SET_MUTE, slotIndex, muted, true) : ipcRenderer.invoke(IPC.SET_MUTE, slotIndex, muted),
  setVolume:     (slotIndex: number, volume: number) =>
      ipcRenderer.invoke(IPC.SET_VOLUME, slotIndex, volume),
  setPaused:     (slotIndex: number, paused: boolean) =>
      ipcRenderer.invoke(IPC.SET_PAUSED, slotIndex, paused),
  magnifySlot:   (slotIndex: number, bounds: SlotBounds) =>
      ipcRenderer.invoke(IPC.MAGNIFY_SLOT, slotIndex, bounds),
  demagnifySlot: (slotIndex: number) =>
      ipcRenderer.invoke(IPC.DEMAGNIFY_SLOT, slotIndex),
  updateBounds:  (boundsMap: Record<number, SlotBounds>) =>
      ipcRenderer.invoke(IPC.UPDATE_BOUNDS, boundsMap),

  // Slot count / edit mode
  setSlotCount:   (boundsMap: Record<number, SlotBounds>, removedSlots: number[]) =>
      ipcRenderer.invoke(IPC.SET_SLOT_COUNT, boundsMap, removedSlots),
  swapStreams:    (a: number, b: number) => ipcRenderer.invoke(IPC.SWAP_STREAMS, a, b),
  enterEditMode:  () => ipcRenderer.invoke(IPC.ENTER_EDIT_MODE),
  exitEditMode:   () => ipcRenderer.invoke(IPC.EXIT_EDIT_MODE),

  // Preferences
  setDefaultQuality:    (q: Quality) => ipcRenderer.invoke(IPC.SET_DEFAULT_QUALITY, q),
  setAudioMode:         (mode: AudioMode) => ipcRenderer.invoke(IPC.SET_AUDIO_MODE, mode),
  setLowLatency:        (enabled: boolean) => ipcRenderer.invoke(IPC.SET_LOW_LATENCY, enabled),
  setCatchUp:           (enabled: boolean) => ipcRenderer.invoke(IPC.SET_CATCH_UP, enabled),
  setMinAutoQuality:    (min: MinAutoQuality) => ipcRenderer.invoke(IPC.SET_MIN_AUTO_QUALITY, min),
  setStreamQuality:     (channel: string, quality: Quality) => ipcRenderer.invoke(IPC.SET_STREAM_QUALITY, channel, quality),
  clearStreamQualities: () => ipcRenderer.invoke(IPC.CLEAR_STREAM_QUALITIES),
  setChannelVolume:     (channel: string, volume: number) => ipcRenderer.invoke(IPC.SET_CHANNEL_VOLUME, channel, volume),
  clearChannelVolumes:  () => ipcRenderer.invoke(IPC.CLEAR_CHANNEL_VOLUMES),
  setSavePauseState:    (enabled: boolean) => ipcRenderer.invoke(IPC.SET_SAVE_PAUSE_STATE, enabled),
  setSaveQualityState:      (enabled: boolean) => ipcRenderer.invoke(IPC.SET_SAVE_QUALITY_STATE, enabled),
  setChatPanelOpen:         (v: boolean) => ipcRenderer.invoke(IPC.SET_CHAT_PANEL_OPEN, v),
  setChatPanelWidth:        (width: number) => ipcRenderer.invoke(IPC.SET_CHAT_PANEL_WIDTH, width),
  setLocale:                (locale: 'en' | 'ru') => ipcRenderer.invoke(IPC.SET_LOCALE, locale),
  setHardwareAcceleration:  (enabled: boolean) => ipcRenderer.invoke(IPC.SET_HARDWARE_ACCELERATION, enabled),
  restartApp:               () => ipcRenderer.invoke(IPC.RESTART_APP),
  getStreamInfo:            (channel: string): Promise<StreamInfo | null> => ipcRenderer.invoke(IPC.GET_STREAM_INFO, channel),

  // Session + presets
  saveSession:   (session: Session) => ipcRenderer.invoke(IPC.SAVE_SESSION, session),
  loadSession:   () => ipcRenderer.invoke(IPC.LOAD_SESSION),
  savePreset:    (preset: Preset) => ipcRenderer.invoke(IPC.SAVE_PRESET, preset),
  deletePreset:  (name: string) => ipcRenderer.invoke(IPC.DELETE_PRESET, name),

  // Auth
  getAuth:      () => ipcRenderer.invoke(IPC.AUTH_GET),
  // App version and streamlink's status, pulled on mount (the pushes may have come before).
  getAppInfo:   (): Promise<AppInfo> => ipcRenderer.invoke(IPC.APP_INFO_GET),
  login:        (): Promise<DeviceCodeInfo | null> => ipcRenderer.invoke(IPC.AUTH_LOGIN),
  cancelLogin:  () => ipcRenderer.invoke(IPC.AUTH_LOGIN_CANCEL),
  logout:       () => ipcRenderer.invoke(IPC.AUTH_LOGOUT),
  getFollowing: (): Promise<FollowingResult> => ipcRenderer.invoke(IPC.GET_FOLLOWING),

  // Push events: main → renderer. Each returns a function that removes the listener.
  onStreamStatus:     (cb: (slotIndex: number, status: string, reason?: StreamErrorReason) => void) =>
      subscribe(IPC.STREAM_STATUS, (idx: number, status: string, reason?: StreamErrorReason) => cb(idx, status, reason)),
  onStreamDelay:      (cb: (slotIndex: number, delay: number) => void) =>
      subscribe(IPC.STREAM_DELAY, (idx: number, delay: number) => cb(idx, delay)),
  onStreamStats:      (cb: (slotIndex: number, stats: StreamStats) => void) =>
      subscribe(IPC.STREAM_STATS, (idx: number, stats: StreamStats) => cb(idx, stats)),
  onStreamRetry:      (cb: (slotIndex: number, at: number | null) => void) =>
      subscribe(IPC.STREAM_RETRY, (idx: number, at: number | null) => cb(idx, at)),
  onStreamQualities:  (cb: (slotIndex: number, qualities: Quality[]) => void) =>
      subscribe(IPC.STREAM_QUALITIES, (idx: number, qualities: Quality[]) => cb(idx, qualities)),
  onStreamMeta:       (cb: (slotIndex: number, meta: StreamMeta) => void) =>
      subscribe(IPC.STREAM_META, (idx: number, meta: StreamMeta) => cb(idx, meta)),
  onStreamLevel:      (cb: (slotIndex: number, level: string | null) => void) =>
      subscribe(IPC.STREAM_LEVEL, (idx: number, level: string | null) => cb(idx, level)),
  onStreamFrozen:     (cb: (slotIndex: number, frozen: boolean) => void) =>
      subscribe(IPC.STREAM_FROZEN, (idx: number, frozen: boolean) => cb(idx, frozen)),
  onAuthChanged:      (cb: (auth: PublicAuth | null) => void) =>
      subscribe(IPC.AUTH_CHANGED, (auth: PublicAuth | null) => cb(auth)),
  onLoginFailed:      (cb: () => void) =>
      subscribe(IPC.AUTH_LOGIN_FAILED, () => cb()),
  onPrefsInit:        (cb: (prefs: Preferences, presets: Preset[], streamQualities: Record<string, Quality>, appVersion: string, appliedHardwareAcceleration: boolean, channelVolumes: Record<string, number>) => void) =>
      subscribe(IPC.PREFS_INIT, (prefs: Preferences, presets: Preset[], streamQualities: Record<string, Quality>, appVersion: string, appliedHardwareAcceleration: boolean, channelVolumes: Record<string, number>) =>
        cb(prefs, presets, streamQualities, appVersion, appliedHardwareAcceleration, channelVolumes)),
  onStreamlinkStatus: (cb: (status: StreamlinkStatus) => void) =>
      subscribe(IPC.STREAMLINK_STATUS, (status: StreamlinkStatus) => cb(status)),
  onUpdateAvailable:  (cb: (info: AvailableUpdates) => void) =>
      subscribe(IPC.UPDATE_AVAILABLE, (info: AvailableUpdates) => cb(info)),
  onUpdateReady:      (cb: () => void) =>
      subscribe(IPC.UPDATE_READY, () => cb()),
  onUpdateProgress:   (cb: (percent: number) => void) =>
      subscribe(IPC.UPDATE_PROGRESS, (percent: number) => cb(percent)),
  onUpdateFailed:     (cb: () => void) =>
      subscribe(IPC.UPDATE_FAILED, () => cb()),
  /** Quit (after a short beat), install the downloaded update and reopen; false when none is downloaded. */
  installUpdate: (): Promise<boolean> => ipcRenderer.invoke(IPC.INSTALL_UPDATE),
  /** Manual "Check for updates" (app + streamlink); a check already running is shared. */
  checkForUpdates: (): Promise<UpdateCheckResult> => ipcRenderer.invoke(IPC.CHECK_FOR_UPDATES),

  openExternal: (url: string) => ipcRenderer.invoke(IPC.OPEN_EXTERNAL, url),
  /** Look for streamlink again (after installing it); resolves true when it was found. */
  recheckStreamlink: (): Promise<boolean> => ipcRenderer.invoke(IPC.STREAMLINK_RECHECK),
  copyText:     (text: string) => ipcRenderer.invoke(IPC.CLIPBOARD_WRITE, text),
  chatUpdate: (args: ChatUpdateArgs) =>
      ipcRenderer.invoke(IPC.CHAT_UPDATE, args),
  setModalOpen: (open: boolean) => ipcRenderer.invoke(IPC.SET_MODAL_OPEN, open),
  /** Open `channel`'s chat in its own window (an open one is reused and switched to it). */
  popOutChat:   (channel: string) => ipcRenderer.invoke(IPC.CHAT_POPOUT, channel),
  setWindowTitle: (title: string) => ipcRenderer.invoke(IPC.SET_WINDOW_TITLE, title),
  getRecentChannels: (): Promise<string[]> => ipcRenderer.invoke(IPC.RECENT_CHANNELS_GET),
  setAlwaysOnTop: (value: boolean) => ipcRenderer.invoke(IPC.SET_ALWAYS_ON_TOP, value),
}

export type ElectronAPI = typeof electronApi;

contextBridge.exposeInMainWorld('electronAPI', electronApi);
