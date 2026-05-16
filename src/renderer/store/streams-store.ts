import { create, StoreApi } from 'zustand';
import { StreamSlotState, Quality, StreamStatus, DEFAULT_SLOT_COUNT } from '../../shared/types';

function emptySlot(index: number): StreamSlotState {
  return { index, channel: null, quality: 'best', muted: true, delay: null, status: 'empty' };
}

interface StreamsState {
  slots: StreamSlotState[];
  setChannel:   (idx: number, channel: string, quality: Quality) => void;
  setStatus:    (idx: number, status: StreamStatus) => void;
  setDelay:     (idx: number, delay: number) => void;
  setMuted:     (idx: number, muted: boolean) => void;
  removeSlot:   (idx: number) => void;
  setSlotCount: (count: number) => void;
}

export function createStreamsStore(slotCount = DEFAULT_SLOT_COUNT): StoreApi<StreamsState> {
  return create<StreamsState>((set) => ({
    slots: Array.from({ length: slotCount }, (_, i) => emptySlot(i)),
    setChannel: (idx, channel, quality) =>
      set(s => { const slots = [...s.slots]; slots[idx] = { ...slots[idx], channel, quality, status: 'loading', delay: null }; return { slots }; }),
    setStatus: (idx, status) =>
      set(s => { const slots = [...s.slots]; slots[idx] = { ...slots[idx], status }; return { slots }; }),
    setDelay: (idx, delay) =>
      set(s => { const slots = [...s.slots]; slots[idx] = { ...slots[idx], delay }; return { slots }; }),
    setMuted: (idx, muted) =>
      set(s => { const slots = [...s.slots]; slots[idx] = { ...slots[idx], muted }; return { slots }; }),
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
