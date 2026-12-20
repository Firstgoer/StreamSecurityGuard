import { uiStore } from '../store/ui-store';
import { layoutStore } from '../store/layout-store';
import { gestureStore } from '../store/gesture-store';
import { ARROW_DIRECTIONS } from '../layout/tile-navigation';
import { endSolo, startSolo } from './audio';
import { focusedTile } from './tiles';

/** How long the tile numbers stay up after the last digit or arrow key (then they fade). */
export const TILE_NUMBERS_MS = 1500;

let numbersTimer: ReturnType<typeof setTimeout> | null = null;

/** Show every tile's number for TILE_NUMBERS_MS (restarts on every key). */
export function flashTileNumbers(): void {
  gestureStore.getState().setNumbersShown(true);
  if (numbersTimer !== null) clearTimeout(numbersTimer);
  numbersTimer = setTimeout(() => { numbersTimer = null; gestureStore.getState().setNumbersShown(false); }, TILE_NUMBERS_MS);
}

/** The same guards as App's tile keys: no shortcut while typing, with a dialog open or with Ctrl/Cmd/Alt. */
export function tileKeysBlocked(e: KeyboardEvent): boolean {
  const { editMode, settingsOpen, helpOpen, addStreams, installingUpdate } = uiStore.getState();
  if (installingUpdate !== null || addStreams !== null || editMode || settingsOpen || helpOpen) return true;
  const target = e.target as HTMLElement | null;
  if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return true;
  return !!(e.ctrlKey || e.metaKey || e.altKey);
}

/** The tile hold-S plays alone: the focused tile, else the one under the pointer, else main. */
export function soloTarget(): number | null {
  return focusedTile() ?? gestureStore.getState().hoveredSlot ?? layoutStore.getState().mainSlot;
}

/**
 * Wall keys App's handler does not own: hold S (physical key, so any layout) to hear one tile
 * alone, and the tile numbers after digit / arrow keys. Returns the cleanup.
 */
export function installWallKeys(): () => void {
  const onKeyDown = (e: KeyboardEvent) => {
    if (tileKeysBlocked(e)) return;
    if (e.code === 'KeyS') {
      if (e.repeat || e.shiftKey) return;
      const slot = soloTarget();
      if (slot !== null) startSolo(slot);
      return;
    }
    if (/^[0-9]$/.test(e.key) || ARROW_DIRECTIONS[e.key]) flashTileNumbers();
  };
  const onKeyUp = (e: KeyboardEvent) => { if (e.code === 'KeyS') endSolo(); };
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', endSolo);
  return () => {
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', endSolo);
    endSolo();
  };
}
