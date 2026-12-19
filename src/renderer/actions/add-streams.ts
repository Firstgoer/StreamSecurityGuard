import { layoutStore } from '../store/layout-store';
import { streamsStore } from '../store/streams-store';
import { audioStore } from '../store/audio-store';
import { uiStore } from '../store/ui-store';
import { setTileCount } from './edit';
import { MAX_SLOTS } from '../../shared/types';

import type { ElectronAPI } from '../../preload';
declare const window: Window & { electronAPI: ElectronAPI };

/** Channels playing (or trying to) in some tile right now. */
export function channelsOnScreen(): Set<string> {
  return new Set(streamsStore.getState().slots.map(s => s.channel).filter((c): c is string => !!c));
}

/** Empty tiles in the order the Add streams panel fills them: `preferred` first (if empty), then by index. */
export function freeTiles(preferred: number | null): number[] {
  const slots = streamsStore.getState().slots;
  const free = slots.map((s, i) => (s.channel ? -1 : i)).filter(i => i >= 0);
  if (preferred === null || !free.includes(preferred)) return free;
  return [preferred, ...free.filter(i => i !== preferred)];
}

/**
 * Start `channels` in the free tiles (see freeTiles), each muted, with its remembered quality
 * and volume.
 * Channels beyond the free tiles are skipped. Returns how many were added. Never changes the
 * main tile and pauses nothing.
 */
export function addChannels(channels: readonly string[], preferred: number | null): number {
  const tiles = freeTiles(preferred);
  const n = Math.min(tiles.length, channels.length);
  for (let j = 0; j < n; j++) {
    const idx = tiles[j];
    const name = channels[j];
    const quality = uiStore.getState().getSavedQuality(name);
    streamsStore.getState().setChannel(idx, name, quality, uiStore.getState().getSavedVolume(name));
    audioStore.getState().muteSlot(idx);
    window.electronAPI.addStream(idx, name, quality);
  }
  return n;
}

/** How many tiles can still be added (MAX_SLOTS in all). */
export function tilesLeft(): number {
  return MAX_SLOTS - layoutStore.getState().slotCount;
}

/** Add `count` empty tiles at the end (capped at MAX_SLOTS); the main tile and every stream stay. */
export async function addTiles(count: number): Promise<void> {
  await setTileCount(layoutStore.getState().slotCount + Math.max(0, count));
}
