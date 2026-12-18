import { create } from 'zustand';
import { AudioMode } from '../../shared/types';

interface AudioState {
  mode: AudioMode;
  mainSlot: number;
  audioSlot: number;
  unmutedSlots: Set<number>;
  singleMuted: boolean;
  isSlotMuted:   (idx: number) => boolean;
  toggleMute:    (idx: number) => void;
  setAudioSlot:  (idx: number) => void;
  setSingleMuted:(v: boolean) => void;
  setMode:       (mode: AudioMode) => void;
  setMainSlot:   (idx: number) => void;
  initUnmuted:   (slots: number[]) => void;
  /** Restore main/audio slot from a saved session without touching the unmuted set. */
  restoreSlots:  (mainSlot: number | null, audioSlot: number | undefined) => void;
  muteSlot:    (idx: number) => void;
}

export function createAudioStore(mode: AudioMode = 'multi', mainSlot = 0) {
  return create<AudioState>((set, get) => ({
    mode,
    mainSlot,
    audioSlot: mainSlot,
    unmutedSlots: new Set<number>([mainSlot]),
    singleMuted: false,
    isSlotMuted: (idx) => {
      const { mode, audioSlot, unmutedSlots, singleMuted } = get();
      if (mode === 'multi') return !unmutedSlots.has(idx);
      return idx !== audioSlot || singleMuted;
    },
    toggleMute: (idx) =>
      set(s => {
        if (s.mode !== 'multi') return s;
        const unmutedSlots = new Set(s.unmutedSlots);
        if (unmutedSlots.has(idx)) unmutedSlots.delete(idx);
        else unmutedSlots.add(idx);
        return { unmutedSlots };
      }),
    setAudioSlot:  (idx) => set({ audioSlot: idx, singleMuted: false }),
    setSingleMuted:(v) => set({ singleMuted: v }),
    setMode:       (mode) => set({ mode }),
    initUnmuted:   (slots) => set({ unmutedSlots: new Set(slots) }),
    restoreSlots:  (mainSlot, audioSlot) => set(s => ({
      mainSlot:  mainSlot ?? s.mainSlot,
      audioSlot: typeof audioSlot === 'number' ? audioSlot : s.audioSlot,
    })),
    muteSlot:    (idx) => set(s => {
      if (s.mode !== 'multi') return s;
      const unmutedSlots = new Set(s.unmutedSlots);
      unmutedSlots.delete(idx);
      return { unmutedSlots };
    }),
    setMainSlot:   (idx) => set(s => {
      const unmutedSlots = new Set(s.unmutedSlots);
      unmutedSlots.delete(s.mainSlot);
      unmutedSlots.add(idx);
      return { mainSlot: idx, unmutedSlots };
    }),
  }));
}

export const audioStore = createAudioStore();
