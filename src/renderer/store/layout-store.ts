import { create } from 'zustand';
import { DEFAULT_SLOT_COUNT } from '../../shared/types';

interface LayoutState {
  slotCount:    number;
  mainSlot:     number | null;
  windowWidth:  number;
  windowHeight: number;
  setSlotCount:  (n: number) => void;
  setMainSlot:   (idx: number | null) => void;
  setWindowSize: (w: number, h: number) => void;
}

export const layoutStore = create<LayoutState>((set) => ({
  slotCount:    DEFAULT_SLOT_COUNT,
  mainSlot:     null,
  windowWidth:  window.innerWidth,
  windowHeight: window.innerHeight,
  setSlotCount:  (slotCount) => set({ slotCount }),
  setMainSlot:   (mainSlot) => set({ mainSlot }),
  setWindowSize: (windowWidth, windowHeight) => set({ windowWidth, windowHeight }),
}));
