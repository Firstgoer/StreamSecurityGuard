import { audioStore } from '../store/audio-store';
import { streamsStore } from '../store/streams-store';

import type { ElectronAPI } from '../../preload';
declare const window: Window & { electronAPI: ElectronAPI };

/** Push the audio store's mute state to every slot's player. */
export function syncAllMutes(): void {
  const { isSlotMuted } = audioStore.getState();
  const count = streamsStore.getState().slots.length;
  for (let i = 0; i < count; i++) window.electronAPI.setMute(i, isSlotMuted(i));
}

/**
 * The mute button / M key / middle click on a slot. Multi mode: flip that slot's mute.
 * Single mode: mute or unmute the audio source, or make this slot the audio source.
 */
export function toggleMute(slot: number): void {
  const { mode, audioSlot, singleMuted, toggleMute: flip, setSingleMuted, setAudioSlot } = audioStore.getState();
  if (mode === 'multi') {
    flip(slot);
    window.electronAPI.setMute(slot, audioStore.getState().isSlotMuted(slot));
  } else if (slot === audioSlot) {
    setSingleMuted(!singleMuted);
    window.electronAPI.setMute(slot, !singleMuted);
  } else {
    // setAudioSlot also clears singleMuted, so every other slot goes quiet.
    setAudioSlot(slot);
    syncAllMutes();
  }
}
