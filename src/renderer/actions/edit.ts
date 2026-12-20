import { layoutStore } from '../store/layout-store';
import { streamsStore } from '../store/streams-store';
import { audioStore, swapIndex } from '../store/audio-store';
import { statsStore } from '../store/stats-store';
import { uiStore } from '../store/ui-store';
import { computeLayout, isChatShown, toBoundsMap } from '../layout/compute-layout';
import { channelFromInput } from '../channel-input';
import { swapSolo } from './audio';
import { MAX_SLOTS } from '../../shared/types';

import type { ElectronAPI } from '../../preload';
declare const window: Window & { electronAPI: ElectronAPI };

/**
 * Tiles `a` and `b` trade streams (edit mode reorder) without restarting them: main moves the
 * views and its per-slot tracking first, then every store follows. The main tile stays the same
 * stream (mainSlot moves with it), as do mute, audio source, volume, status and stats.
 */
export async function swapTiles(a: number, b: number): Promise<void> {
  const count = streamsStore.getState().slots.length;
  if (a === b || a < 0 || b < 0 || a >= count || b >= count) return;
  // Main first: anything it reports before this resolves still uses the old indices.
  await window.electronAPI.swapStreams(a, b);
  streamsStore.getState().swapSlots(a, b);
  audioStore.getState().swapSlots(a, b);
  statsStore.getState().swapStats(a, b);
  swapSolo(a, b);
  const { mainSlot, setMainSlot } = layoutStore.getState();
  if (mainSlot !== null) setMainSlot(swapIndex(mainSlot, a, b));
}

/** Move the stream in tile `from` to tile `to`, shifting the tiles between by one (drag and drop). */
export async function moveTile(from: number, to: number): Promise<void> {
  const step = to > from ? 1 : -1;
  for (let i = from; i !== to; i += step) await swapTiles(i, i + step);
}

/**
 * Put the channel typed into tile `slot`'s name field there (edit mode). Only that tile's stream
 * is replaced, at the channel's saved quality and volume; an empty or unchanged name does nothing.
 * Returns whether a stream was started.
 */
export async function replaceTileChannel(slot: number, text: string): Promise<boolean> {
  const channel = channelFromInput(text);
  const current = streamsStore.getState().slots[slot];
  if (!current || !channel || channel === current.channel) return false;
  const quality = uiStore.getState().getSavedQuality(channel);
  streamsStore.getState().setChannel(slot, channel, quality, uiStore.getState().getSavedVolume(channel));
  await window.electronAPI.addStream(slot, channel, quality);
  return true;
}

/**
 * Change the number of tiles in the documented order (main-side bounds + view teardown, then
 * layoutStore, then streamsStore). Shrinking drops the last tiles and stops their streams.
 */
export async function setTileCount(next: number): Promise<void> {
  const { slotCount, mainSlot, windowWidth, windowHeight, setSlotCount, setMainSlot } = layoutStore.getState();
  const count = Math.max(1, Math.min(MAX_SLOTS, next));
  if (count === slotCount) return;
  const removedSlots: number[] = [];
  for (let i = count; i < slotCount; i++) removedSlots.push(i);
  const nextMain = mainSlot !== null && mainSlot < count ? mainSlot : null;
  const nextMainChannel = nextMain !== null ? (streamsStore.getState().slots[nextMain]?.channel ?? null) : null;
  const layout = computeLayout({
    slotCount: count, mainSlot: nextMain, windowWidth, windowHeight,
    chatOpen: isChatShown(uiStore.getState().chatOpen, nextMainChannel),
  });
  await window.electronAPI.setSlotCount(toBoundsMap(layout), removedSlots);
  setSlotCount(count);
  if (nextMain !== mainSlot) setMainSlot(null);
  streamsStore.getState().setSlotCount(count);
}

/** The empty tile "−" removes: the last empty one, or null when every tile has a stream. */
export function emptyTileToRemove(): number | null {
  const { slots } = streamsStore.getState();
  for (let i = slots.length - 1; i >= 0; i--) if (!slots[i].channel) return i;
  return null;
}

/**
 * Remove one tile ("−"). An empty tile goes first (the last empty one): the streams after it
 * move up a tile without restarting. With `stopLast` (the user confirmed), a full grid loses its
 * last tile and that tile's stream. Never goes below one tile.
 */
export async function removeOneTile(stopLast = false): Promise<void> {
  const count = streamsStore.getState().slots.length;
  if (count <= 1) return;
  const empty = emptyTileToRemove();
  if (empty === null && !stopLast) return;
  if (empty !== null) await moveTile(empty, count - 1);
  await setTileCount(count - 1);
}
