import { layoutStore } from '../store/layout-store';
import { audioStore } from '../store/audio-store';
import { streamsStore } from '../store/streams-store';
import { uiStore } from '../store/ui-store';
import { magnifierRect } from '../layout/compute-layout';
import { syncAllMutes } from './audio';
import { rememberChannelVolume } from './channel-volume';

import type { ElectronAPI } from '../../preload';
declare const window: Window & { electronAPI: ElectronAPI };

/** Volume change per + / − key press. */
export const VOLUME_STEP = 0.1;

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

/** Pause or resume a tile (pause button, P key). Only a playing or paused stream can. */
export function togglePause(slot: number): void {
  const s = streamsStore.getState().slots[slot];
  if (!s?.channel || (s.status !== 'playing' && s.status !== 'paused')) return;
  const next = s.status !== 'paused';
  streamsStore.getState().setStatus(slot, next ? 'paused' : 'playing');
  window.electronAPI.setPaused(slot, next);
}

/** Restart a tile's stream (refresh button, R key). */
export function refreshTile(slot: number): void {
  const s = streamsStore.getState().slots[slot];
  if (!s?.channel) return;
  streamsStore.getState().clearAvailableQualities(slot);
  window.electronAPI.refreshStream(slot, s.channel, s.quality);
}

/** Set a tile's volume (slider), clamped to 0–1, and remember it for the tile's channel. */
export function setTileVolume(slot: number, volume: number): void {
  const v = Math.round(Math.min(1, Math.max(0, volume)) * 100) / 100;
  streamsStore.getState().setVolume(slot, v);
  window.electronAPI.setVolume(slot, v);
  const channel = streamsStore.getState().slots[slot]?.channel;
  if (channel) rememberChannelVolume(channel, v);
}

/** Nudge a tile's volume by `delta` (+ / − keys). */
export function changeVolume(slot: number, delta: number): void {
  const s = streamsStore.getState().slots[slot];
  if (!s?.channel) return;
  setTileVolume(slot, s.volume + delta);
}

/** Show a tile's video large in the middle of the window until `endQuickLook` (right-hold, hold Z). */
export function quickLook(slot: number): void {
  if (!streamsStore.getState().slots[slot]?.channel || uiStore.getState().magnifiedSlot !== null) return;
  const { windowWidth, windowHeight } = layoutStore.getState();
  uiStore.getState().setMagnifiedSlot(slot);
  window.electronAPI.magnifySlot(slot, magnifierRect(windowWidth, windowHeight));
}

/** End the quick look, if one is showing. */
export function endQuickLook(): void {
  const idx = uiStore.getState().magnifiedSlot;
  if (idx === null) return;
  uiStore.getState().setMagnifiedSlot(null);
  window.electronAPI.demagnifySlot(idx);
}

/** The tile the A key adds to: the focused tile if it is empty, else the first empty tile, else null. */
export function addTarget(focused: number | null): number | null {
  const slots = streamsStore.getState().slots;
  if (focused !== null && slots[focused] && !slots[focused].channel) return focused;
  const first = slots.findIndex(s => !s.channel);
  return first >= 0 ? first : null;
}

/**
 * The tile C makes main in the equal grid (no main tile yet): the focused tile, else the one
 * you hear (single mode's audio source, or the first unmuted tile in multi mode), else the
 * first playing tile. Null when no tile has a stream to chat with.
 */
export function chatTarget(focused: number | null): number | null {
  const slots = streamsStore.getState().slots;
  const has = (i: number | null): i is number => i !== null && !!slots[i]?.channel;
  if (has(focused)) return focused;
  const { mode, audioSlot, isSlotMuted } = audioStore.getState();
  if (mode === 'single' && has(audioSlot)) return audioSlot;
  if (mode === 'multi') {
    const heard = slots.findIndex((s, i) => !!s.channel && !isSlotMuted(i));
    if (heard >= 0) return heard;
  }
  const playing = slots.findIndex(s => !!s.channel && s.status === 'playing');
  return playing >= 0 ? playing : null;
}
