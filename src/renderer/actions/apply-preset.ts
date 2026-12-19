import { layoutStore } from '../store/layout-store';
import { streamsStore } from '../store/streams-store';
import { audioStore } from '../store/audio-store';
import { uiStore } from '../store/ui-store';
import { computeLayout, isChatShown, toBoundsMap } from '../layout/compute-layout';

import type { ElectronAPI } from '../../preload';
declare const window: Window & { electronAPI: ElectronAPI };

/**
 * Switch to `slotCount` slots playing `streams` (a loaded or imported preset), in the
 * documented order: main-side bounds + view teardown, then layoutStore, then streamsStore.
 * No slot is main afterwards. Each new stream starts muted at its channel's remembered volume, so loading a preset never makes
 * several streams audible; slots the preset leaves empty stop whatever was playing there.
 */
export async function applySlotsAndStreams(slotCount: number, streams: readonly (string | null)[]): Promise<void> {
  const { slotCount: currentCount, windowWidth, windowHeight } = layoutStore.getState();
  const removedSlots: number[] = [];
  for (let i = slotCount; i < currentCount; i++) removedSlots.push(i);
  const layout = computeLayout({
    slotCount, mainSlot: null, windowWidth, windowHeight,
    chatOpen: isChatShown(uiStore.getState().chatOpen, null),
  });
  await window.electronAPI.setSlotCount(toBoundsMap(layout), removedSlots);
  layoutStore.getState().setSlotCount(slotCount);
  streamsStore.getState().setSlotCount(slotCount);
  layoutStore.getState().setMainSlot(null);

  for (let i = 0; i < slotCount; i++) {
    const ch = streams[i] ?? null;
    if (ch) {
      const q = uiStore.getState().getSavedQuality(ch);
      streamsStore.getState().setChannel(i, ch, q, uiStore.getState().getSavedVolume(ch));
      audioStore.getState().muteSlot(i);
      window.electronAPI.addStream(i, ch, q);
    } else if (streamsStore.getState().slots[i]?.channel) {
      window.electronAPI.removeStream(i);
      streamsStore.getState().removeSlot(i);
    }
  }
}
