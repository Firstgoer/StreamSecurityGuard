import { create } from 'zustand';
import { DeviceCodeInfo, Preset, PublicAuth, Quality } from '../../shared/types';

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

export interface UpdateInfo {
  latestVersion: string;
  releaseUrl: string;
}

/** The login as the UI sees it: name and avatar only, the tokens stay in the main process. */
export type AuthInfo = PublicAuth;

interface UiState {
  chatOpen:       boolean;
  editMode:       boolean;
  settingsOpen:   boolean;
  helpOpen:       boolean;
  importOpen:     boolean;
  statsOpen:      boolean;
  magnifiedSlot:  number | null;
  auth:           AuthInfo | null;
  deviceLogin:    DeviceCodeInfo | null;
  loginFailed:    boolean;
  presets:        Preset[];
  lowLatency:       boolean;
  savePauseState:   boolean;
  saveQualityState: boolean;
  streamQualities:  Record<string, Quality>;
  /** Quality for channels without a remembered one (Settings > Default quality). */
  defaultQuality:   Quality;
  locale:           'en' | 'ru';
  streamlinkStatus: StreamlinkStatus | null;
  updateInfo:       { app?: UpdateInfo; streamlink?: UpdateInfo } | null;
  updateReady:      boolean;
  /** App update download progress (0-100) while it downloads in the background. */
  updateProgress:   number | null;
  updateFailed:     boolean;
  dismissedUpdates: { app?: string; streamlink?: string };
  appVersion:       string | null;
  hardwareAcceleration:        boolean;
  appliedHardwareAcceleration: boolean;
  setChatOpen:            (v: boolean) => void;
  setEditMode:            (v: boolean) => void;
  setSettingsOpen:        (v: boolean) => void;
  setHelpOpen:            (v: boolean) => void;
  setImportOpen:          (v: boolean) => void;
  setStatsOpen:           (v: boolean) => void;
  setMagnifiedSlot:       (idx: number | null) => void;
  setAuth:                (auth: AuthInfo | null) => void;
  setDeviceLogin:         (info: DeviceCodeInfo | null) => void;
  setLoginFailed:         (v: boolean) => void;
  setPresets:             (presets: Preset[]) => void;
  setLowLatency:          (v: boolean) => void;
  setSavePauseState:      (v: boolean) => void;
  setSaveQualityState:    (v: boolean) => void;
  setStreamQualities:     (q: Record<string, Quality>) => void;
  saveStreamQuality:      (channel: string, quality: Quality) => void;
  clearStreamQualities:   () => void;
  getSavedQuality:        (channel: string) => Quality;
  setDefaultQuality:      (q: Quality) => void;
  setLocale:              (locale: 'en' | 'ru') => void;
  setStreamlinkStatus:    (status: StreamlinkStatus | null) => void;
  setUpdateInfo:          (info: { app?: UpdateInfo; streamlink?: UpdateInfo } | null) => void;
  setUpdateReady:         (v: boolean) => void;
  setUpdateProgress:      (percent: number | null) => void;
  setUpdateFailed:        (v: boolean) => void;
  dismissUpdate:          (kind: 'app' | 'streamlink', version: string) => void;
  setAppVersion:          (v: string) => void;
  setHardwareAcceleration:        (v: boolean) => void;
  setAppliedHardwareAcceleration: (v: boolean) => void;
}

export const uiStore = create<UiState>((set, get) => ({
  chatOpen:       false,
  editMode:       false,
  settingsOpen:   false,
  helpOpen:       false,
  importOpen:     false,
  statsOpen:      false,
  magnifiedSlot:  null,
  auth:             null,
  deviceLogin:      null,
  loginFailed:      false,
  presets:          [],
  lowLatency:       false,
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
  appliedHardwareAcceleration: true,
  setChatOpen:            (chatOpen) => set({ chatOpen }),
  setEditMode:            (editMode) => set({ editMode }),
  setSettingsOpen:        (settingsOpen) => set({ settingsOpen }),
  setHelpOpen:            (helpOpen) => set({ helpOpen }),
  setImportOpen:          (importOpen) => set({ importOpen }),
  setStatsOpen:           (statsOpen) => set({ statsOpen }),
  setMagnifiedSlot:       (magnifiedSlot) => set({ magnifiedSlot }),
  setAuth:                (auth) => set(auth ? { auth, deviceLogin: null, loginFailed: false } : { auth }),
  setDeviceLogin:         (deviceLogin) => set({ deviceLogin }),
  setLoginFailed:         (loginFailed) => set({ loginFailed }),
  setPresets:             (presets) => set({ presets }),
  setLowLatency:          (lowLatency) => set({ lowLatency }),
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
  setAppliedHardwareAcceleration: (appliedHardwareAcceleration) => set({ appliedHardwareAcceleration }),
  getSavedQuality:        (channel) => {
    const { saveQualityState, streamQualities, defaultQuality } = get();
    return saveQualityState ? (streamQualities[channel] ?? defaultQuality) : defaultQuality;
  },
}));
