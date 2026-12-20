import { uiStore } from '../store/ui-store';
import { streamsStore } from '../store/streams-store';
import { tilesWithStatus } from '../stream-counts';
import { tileElement } from './tiles';
import type { StreamStatus } from '../../shared/types';

/** How long the tiles a top bar count points at stay outlined. */
export const HIGHLIGHT_MS = 2000;

let timer: ReturnType<typeof setTimeout> | null = null;

/**
 * Show where the tiles with one of `statuses` are (a top bar count was clicked): focus the first
 * and outline them all for HIGHLIGHT_MS. Nothing happens when none matches.
 */
export function highlightTiles(statuses: readonly StreamStatus[]): void {
  const tiles = tilesWithStatus(streamsStore.getState().slots, statuses);
  if (tiles.length === 0) return;
  tileElement(tiles[0])?.focus();
  if (timer) clearTimeout(timer);
  uiStore.getState().setHighlightSlots(tiles);
  timer = setTimeout(() => {
    timer = null;
    uiStore.getState().setHighlightSlots([]);
  }, HIGHLIGHT_MS);
}
