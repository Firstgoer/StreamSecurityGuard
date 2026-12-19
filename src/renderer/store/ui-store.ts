import { create } from 'zustand';
import { AvailableUpdates, DeviceCodeInfo, Preset, PublicAuth, Quality, StreamlinkStatus } from '../../shared/types';

/** Tabs of the Add streams panel. */
export type AddStreamsTab = 'channel' | 'following' | 'paste';

/** The open Add streams panel: the tile it was opened for (null: the first free ones) and its tab. */
export interface AddStreamsRequest {
  slot: number | null;
  tab:  AddStreamsTab;
}

interface UiState {
  chatOpen:       boolean;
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
  savePauseState:   boolean;
  saveQualityState: boolean;
  streamQualities:  Record<string, Quality>;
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
  appVersion:       string | null;
  hardwareAcceleration:        boolean;
  alwaysOnTop:                 boolean;
  appliedHardwareAcceleration: boolean;
  setChatOpen:            (v: boolean) => void;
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
  setSavePauseState:      (v: boolean) => void;
  setSaveQualityState:    (v: boolean) => void;
  setStreamQualities:     (q: Record<string, Quality>) => void;
  saveStreamQuality:      (channel: string, quality: Quality) => void;
  clearStreamQualities:   () => void;
  getSavedQuality:        (channel: string) => Quality;
  setDefaultQuality:      (q: Quality) => void;
  setLocale:              (locale: 'en' | 'ru') => void;
  setStreamlinkStatus:    (status: StreamlinkStatus | null) => void;
  setUpdateInfo:          (info: AvailableUpdates | null) => void;
  setUpdateReady:         (v: boolean) => void;
  setUpdateProgress:      (percent: number | null) => void;
  setUpdateFailed:        (v: boolean) => void;
  dismissUpdate:          (kind: 'app' | 'streamlink', version: string) => void;
  setAppVersion:          (v: string) => void;
  setHardwareAcceleration:        (v: boolean) => void;
  setAlwaysOnTop:                 (v: boolean) => void;
  setAppliedHardwareAcceleration: (v: boolean) => void;
}

export const uiStore = create<UiState>((set, get) => ({
  chatOpen:       false,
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
  savePauseState:   true,
  saveQualityState: true,
  streamQualities:  {},
  defaultQuality:   'best',
  locale:           'en',
  streamlinkStatus: null,
  updateInfo:       null,
  updateReady:      false,
  updateProgress:   null,
  updateFailed:     false,
  dismissedUpdates: {},
  appVersion:       null,
  hardwareAcceleration:        true,
  alwaysOnTop:                 false,
  appliedHardwareAcceleration: true,
  setChatOpen:            (chatOpen) => set({ chatOpen }),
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
  setSavePauseState:      (savePauseState) => set({ savePauseState }),
  setSaveQualityState:    (saveQualityState) => set({ saveQualityState }),
  setStreamQualities:     (streamQualities) => set({ streamQualities }),
  saveStreamQuality:      (channel, quality) => set(s => ({ streamQualities: { ...s.streamQualities, [channel]: quality } })),
  clearStreamQualities:   () => set({ streamQualities: {} }),
  setDefaultQuality:      (defaultQuality) => set({ defaultQuality }),
  setLocale:              (locale) => set({ locale }),
  setStreamlinkStatus:    (streamlinkStatus) => set({ streamlinkStatus }),
  setUpdateInfo:          (updateInfo) => set({ updateInfo }),
  setUpdateReady:         (updateReady) => set({ updateReady, updateProgress: null, updateFailed: false }),
  setUpdateProgress:      (updateProgress) => set({ updateProgress, updateFailed: false }),
  setUpdateFailed:        (updateFailed) => set({ updateFailed, updateProgress: null }),
  dismissUpdate:          (kind, version) => set(s => ({ dismissedUpdates: { ...s.dismissedUpdates, [kind]: version } })),
  setAppVersion:          (appVersion) => set({ appVersion }),
  setHardwareAcceleration:        (hardwareAcceleration) => set({ hardwareAcceleration }),
  setAlwaysOnTop:                 (alwaysOnTop) => set({ alwaysOnTop }),
  setAppliedHardwareAcceleration: (appliedHardwareAcceleration) => set({ appliedHardwareAcceleration }),
  getSavedQuality:        (channel) => {
    const { saveQualityState, streamQualities, defaultQuality } = get();
    return saveQualityState ? (streamQualities[channel] ?? defaultQuality) : defaultQuality;
  },
}));
