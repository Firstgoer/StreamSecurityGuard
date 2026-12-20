import { create } from 'zustand';
import { AvailableUpdates, CHAT_PANEL_WIDTH, DeviceCodeInfo, MinAutoQuality, Preset, PublicAuth, Quality, StreamlinkStatus, UpdateCheckResult } from '../../shared/types';

/** Settings > About's manual update check: running, or its last result. */
export type ManualUpdateCheck = { status: 'checking' } | { status: 'done'; result: UpdateCheckResult };

/** Tabs of the Add streams panel. */
export type AddStreamsTab = 'channel' | 'following' | 'paste';

/** The open Add streams panel: the tile it was opened for (null: the first free ones) and its tab. */
export interface AddStreamsRequest {
  slot: number | null;
  tab:  AddStreamsTab;
}

interface UiState {
  chatOpen:       boolean;
  /** Chat column width in px as saved / dragged (App clamps it to the window: clampChatWidth). */
  chatWidth:      number;
  /** The chat's edge is being dragged: the UI shell goes over the chat view to keep the pointer. */
  chatResizing:   boolean;
  /** Tiles outlined for a moment (a top bar problem count was clicked). */
  highlightSlots: number[];
  editMode:       boolean;
  settingsOpen:   boolean;
  helpOpen:       boolean;
  statsOpen:      boolean;
  magnifiedSlot:  number | null;
  /** The Add streams panel, when open (empty tile, A key, top bar +, edit mode, Settings, first run). */
  addStreams:     AddStreamsRequest | null;
  /** Tile asked to open its quality picker (Q key); the tile opens it and clears this. */
  qualityPickerSlot: number | null;
  /** The login as the UI sees it: name and avatar only, the tokens stay in the main process. */
  auth:           PublicAuth | null;
  deviceLogin:    DeviceCodeInfo | null;
  loginFailed:    boolean;
  presets:        Preset[];
  lowLatency:       boolean;
  catchUp:          boolean;
  minAutoQuality:   MinAutoQuality;
  savePauseState:   boolean;
  saveQualityState: boolean;
  streamQualities:  Record<string, Quality>;
  /** Remembered volume (0–1) per channel, keyed by lowercased login. */
  channelVolumes:   Record<string, number>;
  /** Quality for channels without a remembered one (Settings > Default quality). */
  defaultQuality:   Quality;
  locale:           'en' | 'ru';
  streamlinkStatus: StreamlinkStatus | null;
  updateInfo:       AvailableUpdates | null;
  updateReady:      boolean;
  /** App update download progress (0-100) while it downloads in the background. */
  updateProgress:   number | null;
  updateFailed:     boolean;
  dismissedUpdates: { app?: string; streamlink?: string };
  /** The manual "Check for updates" (null until the user runs one). */
  manualUpdateCheck: ManualUpdateCheck | null;
  /** Version being installed after "Restart to update": shows the installing card until the app quits. */
  installingUpdate: string | null;
  /** Set on the first launch after an update: Settings > About notes "Updated to v…". */
  updatedTo:        string | null;
  appVersion:       string | null;
  hardwareAcceleration:        boolean;
  alwaysOnTop:                 boolean;
  appliedHardwareAcceleration: boolean;
  setChatOpen:            (v: boolean) => void;
  setChatWidth:           (px: number) => void;
  setChatResizing:        (v: boolean) => void;
  setHighlightSlots:      (slots: number[]) => void;
  setEditMode:            (v: boolean) => void;
  setSettingsOpen:        (v: boolean) => void;
  setHelpOpen:            (v: boolean) => void;
  setStatsOpen:           (v: boolean) => void;
  setMagnifiedSlot:       (idx: number | null) => void;
  openAddStreams:         (slot?: number | null, tab?: AddStreamsTab) => void;
  closeAddStreams:        () => void;
  setQualityPickerSlot:   (idx: number | null) => void;
  setAuth:                (auth: PublicAuth | null) => void;
  setDeviceLogin:         (info: DeviceCodeInfo | null) => void;
  setLoginFailed:         (v: boolean) => void;
  setPresets:             (presets: Preset[]) => void;
  setLowLatency:          (v: boolean) => void;
  setCatchUp:             (v: boolean) => void;
  setMinAutoQuality:      (v: MinAutoQuality) => void;
  setSavePauseState:      (v: boolean) => void;
  setSaveQualityState:    (v: boolean) => void;
  setStreamQualities:     (q: Record<string, Quality>) => void;
  saveStreamQuality:      (channel: string, quality: Quality) => void;
  clearStreamQualities:   () => void;
  getSavedQuality:        (channel: string) => Quality;
  setChannelVolumes:      (v: Record<string, number>) => void;
  saveChannelVolume:      (channel: string, volume: number) => void;
  clearChannelVolumes:    () => void;
  /** The channel's remembered volume, else `fallback` (default 1). */
  getSavedVolume:         (channel: string, fallback?: number) => number;
  setDefaultQuality:      (q: Quality) => void;
  setLocale:              (locale: 'en' | 'ru') => void;
  setStreamlinkStatus:    (status: StreamlinkStatus | null) => void;
  setUpdateInfo:          (info: AvailableUpdates | null) => void;
  setUpdateReady:         (v: boolean) => void;
  setUpdateProgress:      (percent: number | null) => void;
  setUpdateFailed:        (v: boolean) => void;
  dismissUpdate:          (kind: 'app' | 'streamlink', version: string) => void;
  setManualUpdateCheck:   (check: ManualUpdateCheck | null) => void;
  setInstallingUpdate:    (version: string | null) => void;
  setUpdatedTo:           (version: string | null) => void;
  setAppVersion:          (v: string) => void;
  setHardwareAcceleration:        (v: boolean) => void;
  setAlwaysOnTop:                 (v: boolean) => void;
  setAppliedHardwareAcceleration: (v: boolean) => void;
}

export const uiStore = create<UiState>((set, get) => ({
  chatOpen:       false,
  chatWidth:      CHAT_PANEL_WIDTH,
  chatResizing:   false,
  highlightSlots: [],
  editMode:       false,
  settingsOpen:   false,
  helpOpen:       false,
  statsOpen:      false,
  magnifiedSlot:  null,
  addStreams:     null,
  qualityPickerSlot: null,
  auth:             null,
  deviceLogin:      null,
  loginFailed:      false,
  presets:          [],
  lowLatency:       false,
  catchUp:          true,
  minAutoQuality:   'any',
  savePauseState:   true,
  saveQualityState: true,
  streamQualities:  {},
  channelVolumes:   {},
  defaultQuality:   'best',
  locale:           'en',
  streamlinkStatus: null,
  updateInfo:       null,
  updateReady:      false,
  updateProgress:   null,
  updateFailed:     false,
  dismissedUpdates: {},
  manualUpdateCheck: null,
  installingUpdate: null,
  updatedTo:        null,
  appVersion:       null,
  hardwareAcceleration:        true,
  alwaysOnTop:                 false,
  appliedHardwareAcceleration: true,
  setChatOpen:            (chatOpen) => set({ chatOpen }),
  setChatWidth:           (chatWidth) => set({ chatWidth }),
  setChatResizing:        (chatResizing) => set({ chatResizing }),
  setHighlightSlots:      (highlightSlots) => set({ highlightSlots }),
  setEditMode:            (editMode) => set({ editMode }),
  setSettingsOpen:        (settingsOpen) => set({ settingsOpen }),
  setHelpOpen:            (helpOpen) => set({ helpOpen }),
  setStatsOpen:           (statsOpen) => set({ statsOpen }),
  setMagnifiedSlot:       (magnifiedSlot) => set({ magnifiedSlot }),
  openAddStreams:         (slot = null, tab = 'channel') => set({ addStreams: { slot, tab } }),
  closeAddStreams:        () => set({ addStreams: null }),
  setQualityPickerSlot:   (qualityPickerSlot) => set({ qualityPickerSlot }),
  setAuth:                (auth) => set(auth ? { auth, deviceLogin: null, loginFailed: false } : { auth }),
  setDeviceLogin:         (deviceLogin) => set({ deviceLogin }),
  setLoginFailed:         (loginFailed) => set({ loginFailed }),
  setPresets:             (presets) => set({ presets }),
  setLowLatency:          (lowLatency) => set({ lowLatency }),
  setCatchUp:             (catchUp) => set({ catchUp }),
  setMinAutoQuality:      (minAutoQuality) => set({ minAutoQuality }),
  setSavePauseState:      (savePauseState) => set({ savePauseState }),
  setSaveQualityState:    (saveQualityState) => set({ saveQualityState }),
  setStreamQualities:     (streamQualities) => set({ streamQualities }),
  saveStreamQuality:      (channel, quality) => set(s => ({ streamQualities: { ...s.streamQualities, [channel]: quality } })),
  clearStreamQualities:   () => set({ streamQualities: {} }),
  setChannelVolumes:      (channelVolumes) => set({ channelVolumes }),
  saveChannelVolume:      (channel, volume) => set(s => ({ channelVolumes: { ...s.channelVolumes, [channel.toLowerCase()]: volume } })),
  clearChannelVolumes:    () => set({ channelVolumes: {} }),
  setDefaultQuality:      (defaultQuality) => set({ defaultQuality }),
  setLocale:              (locale) => set({ locale }),
  setStreamlinkStatus:    (streamlinkStatus) => set({ streamlinkStatus }),
  // Merged: an app push and a streamlink push each carry only their own part.
  setUpdateInfo:          (info) => set(s => ({ updateInfo: info ? { ...s.updateInfo, ...info } : null })),
  setUpdateReady:         (updateReady) => set({ updateReady, updateProgress: null, updateFailed: false }),
  setUpdateProgress:      (updateProgress) => set({ updateProgress, updateFailed: false }),
  // A failed install (quitAndInstall could not start the installer) also takes the installing card down.
  setUpdateFailed:        (updateFailed) => set(updateFailed ? { updateFailed, updateProgress: null, installingUpdate: null } : { updateFailed, updateProgress: null }),
  dismissUpdate:          (kind, version) => set(s => ({ dismissedUpdates: { ...s.dismissedUpdates, [kind]: version } })),
  setManualUpdateCheck:   (manualUpdateCheck) => set({ manualUpdateCheck }),
  setInstallingUpdate:    (installingUpdate) => set({ installingUpdate }),
  setUpdatedTo:           (updatedTo) => set({ updatedTo }),
  setAppVersion:          (appVersion) => set({ appVersion }),
  setHardwareAcceleration:        (hardwareAcceleration) => set({ hardwareAcceleration }),
  setAlwaysOnTop:                 (alwaysOnTop) => set({ alwaysOnTop }),
  setAppliedHardwareAcceleration: (appliedHardwareAcceleration) => set({ appliedHardwareAcceleration }),
  getSavedQuality:        (channel) => {
    const { saveQualityState, streamQualities, defaultQuality } = get();
    return saveQualityState ? (streamQualities[channel] ?? defaultQuality) : defaultQuality;
  },
  getSavedVolume:         (channel, fallback = 1) => get().channelVolumes[channel.toLowerCase()] ?? fallback,
}));
