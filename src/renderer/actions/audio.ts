import { audioStore, swapIndex } from '../store/audio-store';
import { streamsStore } from '../store/streams-store';
import { gestureStore } from '../store/gesture-store';

import type { ElectronAPI } from '../../preload';
declare const window: Window & { electronAPI: ElectronAPI };

/**
 * Whether a slot's player should be muted right now: while S is held only the solo tile plays,
 * otherwise the audio store decides. The store itself never holds the solo state, so nothing
 * temporary is saved and letting go of S restores exactly what was there.
 */
export function playerMuted(slot: number): boolean {
  const solo = gestureStore.getState().soloSlot;
  return solo !== null ? slot !== solo : audioStore.getState().isSlotMuted(slot);
}

/**
 * Push the mute state to every slot's player. `fade`: the players ramp over ~100 ms instead of
 * cutting (single mode moving the sound to another stream).
 */
export function syncAllMutes(fade = false): void {
  const count = streamsStore.getState().slots.length;
  for (let i = 0; i < count; i++) {
    if (fade) window.electronAPI.setMute(i, playerMuted(i), true);
    else window.electronAPI.setMute(i, playerMuted(i));
  }
}

/**
 * The mute button / M key / middle click on a slot. Multi mode: flip that slot's mute.
 * Single mode: mute or unmute the audio source, or make this slot the audio source (the old one
 * fades out while the new one fades in). While S is held the change is stored and heard on release.
 */
export function toggleMute(slot: number): void {
  const { mode, audioSlot, singleMuted, toggleMute: flip, setSingleMuted, setAudioSlot } = audioStore.getState();
  const solo = gestureStore.getState().soloSlot !== null;
  if (mode === 'multi') {
    flip(slot);
    if (!solo) window.electronAPI.setMute(slot, audioStore.getState().isSlotMuted(slot));
  } else if (slot === audioSlot) {
    setSingleMuted(!singleMuted);
    if (!solo) window.electronAPI.setMute(slot, !singleMuted);
  } else {
    // setAudioSlot also clears singleMuted, so every other slot goes quiet.
    setAudioSlot(slot);
    if (!solo) syncAllMutes(true);
  }
}

/**
 * Hold S: `slot` plays alone (at its own volume), every other tile is muted. Only a tile with a
 * stream, and only one solo at a time. Returns whether it started.
 */
export function startSolo(slot: number): boolean {
  if (gestureStore.getState().soloSlot !== null || !streamsStore.getState().slots[slot]?.channel) return false;
  gestureStore.getState().setSoloSlot(slot);
  syncAllMutes();
  return true;
}

/** S released (or the window lost focus): every tile goes back to the audio store's state. */
export function endSolo(): void {
  if (gestureStore.getState().soloSlot === null) return;
  gestureStore.getState().setSoloSlot(null);
  syncAllMutes();
}

/** Tiles `a` and `b` traded streams: the solo goes with its stream. */
export function swapSolo(a: number, b: number): void {
  const solo = gestureStore.getState().soloSlot;
  if (solo !== null) gestureStore.getState().setSoloSlot(swapIndex(solo, a, b));
}
