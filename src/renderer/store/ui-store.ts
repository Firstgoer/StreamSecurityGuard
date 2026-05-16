import { create } from 'zustand';

interface UiState {
  chatOpen:       boolean;
  editMode:       boolean;
  settingsOpen:   boolean;
  fullscreenSlot: number | null;
  helpOpen:       boolean;
  setChatOpen:       (v: boolean) => void;
  setEditMode:       (v: boolean) => void;
  setSettingsOpen:   (v: boolean) => void;
  setFullscreenSlot: (idx: number | null) => void;
  setHelpOpen:       (v: boolean) => void;
}

export const uiStore = create<UiState>((set) => ({
  chatOpen:       false,
  editMode:       false,
  settingsOpen:   false,
  fullscreenSlot: null,
  helpOpen:       false,
  setChatOpen:       (chatOpen) => set({ chatOpen }),
  setEditMode:       (editMode) => set({ editMode }),
  setSettingsOpen:   (settingsOpen) => set({ settingsOpen }),
  setFullscreenSlot: (fullscreenSlot) => set({ fullscreenSlot }),
  setHelpOpen:       (helpOpen) => set({ helpOpen }),
}));
