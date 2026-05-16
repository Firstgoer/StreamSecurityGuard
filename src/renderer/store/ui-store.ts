import { create } from 'zustand';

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
  fullscreenSlot: number | null;
  helpOpen:       boolean;
  auth:           AuthInfo | null;
  setChatOpen:       (v: boolean) => void;
  setEditMode:       (v: boolean) => void;
  setSettingsOpen:   (v: boolean) => void;
  setFullscreenSlot: (idx: number | null) => void;
  setHelpOpen:       (v: boolean) => void;
  setAuth:           (auth: AuthInfo | null) => void;
}

export const uiStore = create<UiState>((set) => ({
  chatOpen:       false,
  editMode:       false,
  settingsOpen:   false,
  fullscreenSlot: null,
  helpOpen:       false,
  auth:           null,
  setChatOpen:       (chatOpen) => set({ chatOpen }),
  setEditMode:       (editMode) => set({ editMode }),
  setSettingsOpen:   (settingsOpen) => set({ settingsOpen }),
  setFullscreenSlot: (fullscreenSlot) => set({ fullscreenSlot }),
  setHelpOpen:       (helpOpen) => set({ helpOpen }),
  setAuth:           (auth) => set({ auth }),
}));
