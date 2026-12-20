import { create } from 'zustand';

/** Transient pointer / keyboard state of the tile wall (nothing here is saved). */
interface GestureState {
  /** The tile under the mouse pointer, or null. */
  hoveredSlot: number | null;
  /** Tile numbers are showing (after a digit or arrow key; they fade out by themselves). */
  numbersShown: boolean;
  /** The tile being dragged onto another (after the press moved past DRAG_TOLERANCE), or null. */
  dragFrom: number | null;
  /** The tile the dragged one would land on, or null. */
  dragOver: number | null;
  /** The pointer while dragging (window coordinates), for the ghost. */
  dragPos: { x: number; y: number } | null;
  /** The tile playing alone while S is held, or null. */
  soloSlot: number | null;
  setHoveredSlot: (slot: number | null) => void;
  setNumbersShown: (shown: boolean) => void;
  setDrag: (drag: Partial<Pick<GestureState, 'dragFrom' | 'dragOver' | 'dragPos'>>) => void;
  setSoloSlot: (slot: number | null) => void;
}

export const gestureStore = create<GestureState>((set) => ({
  hoveredSlot: null,
  numbersShown: false,
  dragFrom: null,
  dragOver: null,
  dragPos: null,
  soloSlot: null,
  setHoveredSlot: (hoveredSlot) => set({ hoveredSlot }),
  setNumbersShown: (numbersShown) => set({ numbersShown }),
  setDrag: (drag) => set(drag),
  setSoloSlot: (soloSlot) => set({ soloSlot }),
}));
