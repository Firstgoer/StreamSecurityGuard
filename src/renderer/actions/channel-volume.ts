import { uiStore } from '../store/ui-store';

import type { ElectronAPI } from '../../preload';
declare const window: Window & { electronAPI: ElectronAPI };

/** How long a channel's volume must stay unchanged before it is written to disk. */
export const CHANNEL_VOLUME_SAVE_DELAY = 400;

/** Volumes changed but not yet written, by lowercased channel. */
const pending = new Map<string, number>();
let timer: ReturnType<typeof setTimeout> | null = null;

/**
 * Remember `channel`'s volume. uiStore has it at once (the next start of the channel uses it);
 * the disk write waits until the volume has settled for CHANNEL_VOLUME_SAVE_DELAY, so dragging
 * the slider writes once instead of dozens of times a second.
 */
export function rememberChannelVolume(channel: string, volume: number): void {
  const key = channel.toLowerCase();
  uiStore.getState().saveChannelVolume(key, volume);
  pending.set(key, volume);
  if (timer !== null) clearTimeout(timer);
  timer = setTimeout(flushChannelVolumes, CHANNEL_VOLUME_SAVE_DELAY);
}

/** Write every pending volume now (also on window close, so nothing is lost). */
export function flushChannelVolumes(): void {
  if (timer !== null) { clearTimeout(timer); timer = null; }
  for (const [channel, volume] of pending) window.electronAPI.setChannelVolume(channel, volume);
  pending.clear();
}

/** Settings > Clear all: forget every remembered volume. Playing streams keep theirs. */
export async function forgetChannelVolumes(): Promise<void> {
  if (timer !== null) { clearTimeout(timer); timer = null; }
  pending.clear();
  await window.electronAPI.clearChannelVolumes();
  uiStore.getState().clearChannelVolumes();
}
