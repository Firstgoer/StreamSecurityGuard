import { create } from 'zustand';
import { Preset, Quality } from '../../shared/types';

export interface AuthInfo {
  twitchToken: string;
  refreshToken: string;
  username: string;
  avatar: string;
}

interface UiState {
  chatOpen:       boolean;
  editMode:       boolean;
  settingsOpen:   boolean;
  helpOpen:       boolean;
  magnifiedSlot:  number | null;
  auth:           AuthInfo | null;
  presets:        Preset[];
  lowLatency:       boolean;
  savePauseState:   boolean;
  saveQualityState: boolean;
  streamQualities:  Record<string, Quality>;
  locale:           'en' | 'ru';
  setChatOpen:            (v: boolean) => void;
  setEditMode:            (v: boolean) => void;
  setSettingsOpen:        (v: boolean) => void;
  setHelpOpen:            (v: boolean) => void;
  setMagnifiedSlot:       (idx: number | null) => void;
  setAuth:                (auth: AuthInfo | null) => void;
  setPresets:             (presets: Preset[]) => void;
  setLowLatency:          (v: boolean) => void;
  setSavePauseState:      (v: boolean) => void;
  setSaveQualityState:    (v: boolean) => void;
  setStreamQualities:     (q: Record<string, Quality>) => void;
  saveStreamQuality:      (channel: string, quality: Quality) => void;
  clearStreamQualities:   () => void;
  getSavedQuality:        (channel: string) => Quality;
  setLocale:              (locale: 'en' | 'ru') => void;
}

export const uiStore = create<UiState>((set, get) => ({
  chatOpen:       false,
  editMode:       false,
  settingsOpen:   false,
  helpOpen:       false,
  magnifiedSlot:  null,
  auth:             null,
  presets:          [],
  lowLatency:       false,
  savePauseState:   true,
  saveQualityState: true,
  streamQualities:  {},
  locale:           'en',
  setChatOpen:            (chatOpen) => set({ chatOpen }),
  setEditMode:            (editMode) => set({ editMode }),
  setSettingsOpen:        (settingsOpen) => set({ settingsOpen }),
  setHelpOpen:            (helpOpen) => set({ helpOpen }),
  setMagnifiedSlot:       (magnifiedSlot) => set({ magnifiedSlot }),
  setAuth:                (auth) => set({ auth }),
  setPresets:             (presets) => set({ presets }),
  setLowLatency:          (lowLatency) => set({ lowLatency }),
  setSavePauseState:      (savePauseState) => set({ savePauseState }),
  setSaveQualityState:    (saveQualityState) => set({ saveQualityState }),
  setStreamQualities:     (streamQualities) => set({ streamQualities }),
  saveStreamQuality:      (channel, quality) => set(s => ({ streamQualities: { ...s.streamQualities, [channel]: quality } })),
  clearStreamQualities:   () => set({ streamQualities: {} }),
  setLocale:              (locale) => set({ locale }),
  getSavedQuality:        (channel) => {
    const { saveQualityState, streamQualities } = get();
    return saveQualityState ? (streamQualities[channel] ?? 'best') : 'best';
  },
}));
