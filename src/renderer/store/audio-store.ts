import { create, StoreApi } from 'zustand';
import { AudioMode } from '../../shared/types';

interface AudioState {
  mode: AudioMode;
  mainSlot: number;
  audioSlot: number;
  unmutedSlots: Set<number>;
  isSlotMuted:  (idx: number) => boolean;
  toggleMute:   (idx: number) => void;
  setAudioSlot: (idx: number) => void;
  setMode:      (mode: AudioMode) => void;
  setMainSlot:  (idx: number) => void;
}

export function createAudioStore(mode: AudioMode = 'multi', mainSlot = 0): StoreApi<AudioState> {
  return create<AudioState>((set, get) => ({
    mode,
    mainSlot,
    audioSlot: mainSlot,
    unmutedSlots: new Set<number>(),
    isSlotMuted: (idx) => {
      const { mode, mainSlot, audioSlot, unmutedSlots } = get();
      if (mode === 'multi') return idx !== mainSlot && !unmutedSlots.has(idx);
      return idx !== audioSlot;
    },
    toggleMute: (idx) =>
      set(s => {
        if (s.mode !== 'multi') return s;
        const unmutedSlots = new Set(s.unmutedSlots);
        if (unmutedSlots.has(idx)) unmutedSlots.delete(idx);
        else unmutedSlots.add(idx);
        return { unmutedSlots };
      }),
    setAudioSlot: (idx) => set({ audioSlot: idx }),
    setMode:      (mode) => set({ mode }),
    setMainSlot:  (idx) => set(s => {
      const unmutedSlots = new Set(s.unmutedSlots);
      unmutedSlots.delete(idx);
      return { mainSlot: idx, unmutedSlots };
    }),
  }));
}

export const audioStore = createAudioStore();
