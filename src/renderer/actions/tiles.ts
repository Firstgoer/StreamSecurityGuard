import { layoutStore } from '../store/layout-store';
import { audioStore } from '../store/audio-store';
import { syncAllMutes } from './audio';

/** Make a tile the main (large) one: click on a secondary, number keys, Enter on a focused tile. */
export function makeMain(slot: number): void {
  if (layoutStore.getState().mainSlot === slot) return;
  layoutStore.getState().setMainSlot(slot);
  audioStore.getState().setMainSlot(slot);
  // Re-apply mute states to all slots now that the audio main changed
  syncAllMutes();
}

/** The tile overlay element of a slot (StreamSlot renders it with `data-slot-index`). */
export function tileElement(slot: number): HTMLElement | null {
  return document.querySelector<HTMLElement>(`[data-slot-index="${slot}"]`);
}

/** Index of the tile that holds keyboard focus (the tile itself or a button inside it), or null. */
export function focusedTile(): number | null {
  const tile = document.activeElement?.closest<HTMLElement>('[data-slot-index]');
  return tile ? Number(tile.dataset.slotIndex) : null;
}
