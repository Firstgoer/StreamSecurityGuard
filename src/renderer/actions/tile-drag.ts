import { layoutStore } from '../store/layout-store';
import { streamsStore } from '../store/streams-store';
import { uiStore } from '../store/ui-store';
import { gestureStore } from '../store/gesture-store';
import { swapTiles } from './edit';
import { makeMain } from './tiles';

/**
 * How far (px) a left press must move before it becomes a drag. Below it the press stays a click
 * (make main) or half of a double-click (grid), so a slightly shaky click never drags.
 */
export const DRAG_TOLERANCE = 8;

/** Elements inside a tile that keep their own mouse handling: no drag starts on them. */
const NO_DRAG = 'button, input, [data-tile-controls], [data-quality-picker], [data-no-drag]';

interface Press { slot: number; x: number; y: number; dragging: boolean }
let press: Press | null = null;

/** Nothing over the wall that dragging would fight with: quick look, edit mode, dialogs. */
export function canDragTiles(): boolean {
  const { magnifiedSlot, editMode, settingsOpen, helpOpen, addStreams, installingUpdate } = uiStore.getState();
  return magnifiedSlot === null && !editMode && !settingsOpen && !helpOpen && addStreams === null && installingUpdate === null;
}

/** Whether a mouse-down on `target` may start a drag (not on a tile's own buttons or slider). */
export function dragStartsOn(target: EventTarget | null): boolean {
  return !(target instanceof Element && target.closest(NO_DRAG));
}

/**
 * A left press on a tile with a stream: watch the pointer. Past DRAG_TOLERANCE it becomes a drag
 * (ghost + outlined target, see StreamSlot); releasing over another tile swaps the two (no restart).
 * Esc, the window losing focus, or releasing outside any tile (or on the same tile) cancels.
 */
export function beginTileDrag(slot: number, x: number, y: number): void {
  if (press || !canDragTiles() || !streamsStore.getState().slots[slot]?.channel) return;
  press = { slot, x, y, dragging: false };
  window.addEventListener('mousemove', onMove);
  window.addEventListener('mouseup', onUp);
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('blur', cancelTileDrag);
}

/** Drop the press or drag, if any, without swapping. */
export function cancelTileDrag(): void {
  if (!press) return;
  press = null;
  window.removeEventListener('mousemove', onMove);
  window.removeEventListener('mouseup', onUp);
  window.removeEventListener('keydown', onKey, true);
  window.removeEventListener('blur', cancelTileDrag);
  document.body.style.cursor = '';
  gestureStore.getState().setDrag({ dragFrom: null, dragOver: null, dragPos: null });
}

/** The tile a drag would land on: the hovered one, unless it is the dragged tile itself. */
export function dropTarget(): number | null {
  const { dragFrom, hoveredSlot } = gestureStore.getState();
  return dragFrom !== null && hoveredSlot !== dragFrom ? hoveredSlot : null;
}

function onMove(e: MouseEvent): void {
  if (!press) return;
  if (!press.dragging) {
    // The button came up outside the window: no drag.
    if ((e.buttons & 1) === 0) { cancelTileDrag(); return; }
    if (Math.hypot(e.clientX - press.x, e.clientY - press.y) < DRAG_TOLERANCE) return;
    if (!canDragTiles()) { cancelTileDrag(); return; }
    press.dragging = true;
    document.body.style.cursor = 'grabbing';
    gestureStore.getState().setDrag({ dragFrom: press.slot });
  }
  gestureStore.getState().setDrag({ dragPos: { x: e.clientX, y: e.clientY }, dragOver: dropTarget() });
}

function onUp(e: MouseEvent): void {
  if (e.button !== 0 || !press) return;
  const { slot, dragging } = press;
  const to = dragging ? dropTarget() : null;
  cancelTileDrag();
  if (!dragging) return;
  // The click that follows this mouse-up must not make the tile main.
  suppressNextClick();
  if (to !== null) void dropTile(slot, to);
}

function onKey(e: KeyboardEvent): void {
  if (e.key !== 'Escape' || !press?.dragging) return;
  // Esc cancels only the drag (it would otherwise blur the tile or close something).
  e.preventDefault();
  e.stopPropagation();
  cancelTileDrag();
  suppressNextClick();
}

/** Swallow the click the browser sends right after a drag's mouse-up (none comes when the drag crossed tiles). */
function suppressNextClick(): void {
  const stop = (ev: Event) => { ev.stopPropagation(); ev.preventDefault(); };
  window.addEventListener('click', stop, { capture: true, once: true });
  setTimeout(() => window.removeEventListener('click', stop, { capture: true }), 0);
}

/**
 * Tile `from` was dropped on tile `to`: they trade streams without restarting (swapTiles). When
 * one of them is the main tile, the stream that lands on the main tile's place becomes main, and
 * the old main stream takes the other tile's place, as if it had been clicked.
 */
export async function dropTile(from: number, to: number): Promise<void> {
  const main = layoutStore.getState().mainSlot;
  await swapTiles(from, to);
  if (main !== null && (from === main || to === main)) makeMain(main);
}
