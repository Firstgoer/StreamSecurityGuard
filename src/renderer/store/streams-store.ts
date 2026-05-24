import { create } from 'zustand';
import { StreamSlotState, Quality, StreamStatus, DEFAULT_SLOT_COUNT } from '../../shared/types';

function emptySlot(index: number): StreamSlotState {
  return { index, channel: null, quality: 'best', muted: true, volume: 1, delay: null, status: 'empty', availableQualities: null };
}

interface StreamsState {
  slots: StreamSlotState[];
  setChannel:          (idx: number, channel: string, quality: Quality) => void;
  setQuality:          (idx: number, quality: Quality) => void;
  setAvailableQualities:   (idx: number, qualities: Quality[]) => void;
  clearAvailableQualities: (idx: number) => void;
  setStatus:           (idx: number, status: StreamStatus) => void;
  setDelay:            (idx: number, delay: number) => void;
  setMuted:            (idx: number, muted: boolean) => void;
  setVolume:           (idx: number, volume: number) => void;
  removeSlot:          (idx: number) => void;
  setSlotCount:        (count: number) => void;
}

export function createStreamsStore(slotCount = DEFAULT_SLOT_COUNT) {
  return create<StreamsState>((set) => ({
    slots: Array.from({ length: slotCount }, (_, i) => emptySlot(i)),
    setChannel: (idx, channel, quality) =>
      set(s => {
        if (idx < 0 || idx >= s.slots.length) return s;
        const slots = [...s.slots];
        const prev = slots[idx];
        const channelChanged = prev.channel !== channel;
        // Preserve cached qualities and volume when channel hasn't changed (quality switch = same streamer)
        slots[idx] = { ...prev, channel, quality, status: 'loading', delay: null,
          availableQualities: channelChanged ? null : prev.availableQualities,
          volume: channelChanged ? 1 : prev.volume };
        return { slots };
      }),
    setQuality: (idx, quality) =>
      set(s => { const slots = [...s.slots]; slots[idx] = { ...slots[idx], quality }; return { slots }; }),
    setAvailableQualities: (idx, availableQualities) =>
      set(s => { const slots = [...s.slots]; slots[idx] = { ...slots[idx], availableQualities }; return { slots }; }),
    clearAvailableQualities: (idx) =>
      set(s => { const slots = [...s.slots]; slots[idx] = { ...slots[idx], availableQualities: null }; return { slots }; }),
    setStatus: (idx, status) =>
      set(s => { const slots = [...s.slots]; slots[idx] = { ...slots[idx], status }; return { slots }; }),
    setDelay: (idx, delay) =>
      set(s => { const slots = [...s.slots]; slots[idx] = { ...slots[idx], delay }; return { slots }; }),
    setMuted: (idx, muted) =>
      set(s => { const slots = [...s.slots]; slots[idx] = { ...slots[idx], muted }; return { slots }; }),
    setVolume: (idx, volume) =>
      set(s => { const slots = [...s.slots]; slots[idx] = { ...slots[idx], volume }; return { slots }; }),
    removeSlot: (idx) =>
      set(s => { const slots = [...s.slots]; slots[idx] = emptySlot(idx); return { slots }; }),
    setSlotCount: (count) =>
      set(s => {
        const slots = Array.from({ length: count }, (_, i) => s.slots[i] ?? emptySlot(i));
        return { slots };
      }),
  }));
}

export const streamsStore = createStreamsStore();
