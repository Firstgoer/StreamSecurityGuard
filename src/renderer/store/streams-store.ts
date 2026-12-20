import { create } from 'zustand';
import { nextBehindLive } from '../behind-live';
import { StreamSlotState, Quality, StreamStatus, StreamErrorReason, StreamMeta, DEFAULT_SLOT_COUNT } from '../../shared/types';

/** How long a tile's name pill glows green after it came back live (then it fades out). */
export const BACK_LIVE_GLOW_MS = 8000;

/** Statuses after which the next `playing` counts as the stream coming back. */
const DEAD_STATUSES: ReadonlySet<StreamStatus> = new Set<StreamStatus>(['offline', 'network_error']);

/**
 * The slot fields a status report changes. Going offline / disconnected marks the slot; the next
 * `playing` (after any number of `loading`s) stamps `backLiveAt`. Anything but `playing` clears
 * the frozen warning; a (re)start forgets the rendition on screen.
 */
function statusChanges(prev: StreamSlotState, status: StreamStatus, reason?: StreamErrorReason): Partial<StreamSlotState> {
  const changes: Partial<StreamSlotState> = { status, errorReason: status === 'error' ? (reason ?? 'unknown') : null };
  if (DEAD_STATUSES.has(status)) changes.wasDead = true;
  else if (status === 'playing' && prev.wasDead) { changes.wasDead = false; changes.backLiveAt = Date.now(); }
  else if (status === 'error') changes.wasDead = false;
  if (status !== 'playing') changes.frozen = false;
  if (status === 'loading' || DEAD_STATUSES.has(status) || status === 'error') changes.playingLevel = null;
  return changes;
}

function emptySlot(): StreamSlotState {
  return { channel: null, quality: 'best', volume: 1, delay: null, status: 'empty', availableQualities: null, retryAt: null, meta: null, behindLive: false };
}

/**
 * Merge `changes` into slot `idx`. Reports can still arrive for a slot that was
 * just removed (slot count shrank), so an out-of-range index is ignored instead
 * of growing the array.
 */
function patch(s: StreamsState, idx: number, changes: Partial<StreamSlotState>): StreamsState | Partial<StreamsState> {
  if (idx < 0 || idx >= s.slots.length) return s;
  const slots = [...s.slots];
  slots[idx] = { ...slots[idx], ...changes };
  return { slots };
}

interface StreamsState {
  slots: StreamSlotState[];
  /** `volume` is the new channel's starting volume (default 1); the same channel keeps its current one. */
  setChannel:          (idx: number, channel: string, quality: Quality, volume?: number) => void;
  setQuality:          (idx: number, quality: Quality) => void;
  setAvailableQualities:   (idx: number, qualities: Quality[]) => void;
  clearAvailableQualities: (idx: number) => void;
  /** Title and category from streamlink (main sends them on every start). */
  setMeta:             (idx: number, meta: StreamMeta | null) => void;
  /** `reason` matters only for `error` (missing: `unknown`); any other status clears it. */
  setStatus:           (idx: number, status: StreamStatus, reason?: StreamErrorReason) => void;
  setDelay:            (idx: number, delay: number) => void;
  /** The player's frozen-picture report (kept only while playing). */
  setFrozen:           (idx: number, frozen: boolean) => void;
  /** The rendition the player shows now. */
  setPlayingLevel:     (idx: number, level: string | null) => void;
  setRetryAt:          (idx: number, at: number | null) => void;
  setVolume:           (idx: number, volume: number) => void;
  removeSlot:          (idx: number) => void;
  /** Slots `a` and `b` trade places (edit mode reorder); out-of-range indices are ignored. */
  swapSlots:           (a: number, b: number) => void;
  setSlotCount:        (count: number) => void;
}

export function createStreamsStore(slotCount = DEFAULT_SLOT_COUNT) {
  return create<StreamsState>((set) => ({
    slots: Array.from({ length: slotCount }, () => emptySlot()),
    setChannel: (idx, channel, quality, volume = 1) =>
      set(s => {
        if (idx < 0 || idx >= s.slots.length) return s;
        const slots = [...s.slots];
        const prev = slots[idx];
        const channelChanged = prev.channel !== channel;
        // Preserve cached qualities and volume when channel hasn't changed (quality switch = same streamer)
        slots[idx] = { ...prev, channel, quality, status: 'loading', delay: null, behindLive: false, retryAt: null, errorReason: null,
          frozen: false, playingLevel: null,
          wasDead: channelChanged ? false : prev.wasDead, backLiveAt: channelChanged ? null : prev.backLiveAt,
          availableQualities: channelChanged ? null : prev.availableQualities,
          meta: channelChanged ? null : prev.meta,
          volume: channelChanged ? volume : prev.volume };
        return { slots };
      }),
    setQuality: (idx, quality) => set(s => patch(s, idx, { quality })),
    setAvailableQualities: (idx, availableQualities) => set(s => patch(s, idx, { availableQualities })),
    clearAvailableQualities: (idx) => set(s => patch(s, idx, { availableQualities: null })),
    setMeta: (idx, meta) => set(s => patch(s, idx, { meta })),
    setStatus: (idx, status, reason) =>
      set(s => (s.slots[idx] ? patch(s, idx, statusChanges(s.slots[idx], status, reason)) : s)),
    setDelay: (idx, delay) => set(s => patch(s, idx, { delay, behindLive: nextBehindLive(delay, !!s.slots[idx]?.behindLive) })),
    setFrozen: (idx, frozen) => set(s => patch(s, idx, { frozen: frozen && s.slots[idx]?.status === 'playing' })),
    setPlayingLevel: (idx, playingLevel) => set(s => patch(s, idx, { playingLevel })),
    setRetryAt: (idx, retryAt) => set(s => patch(s, idx, { retryAt })),
    setVolume: (idx, volume) => set(s => patch(s, idx, { volume })),
    removeSlot: (idx) =>
      set(s => {
        if (idx < 0 || idx >= s.slots.length) return s;
        const slots = [...s.slots]; slots[idx] = emptySlot(); return { slots };
      }),
    swapSlots: (a, b) =>
      set(s => {
        if (a === b || a < 0 || b < 0 || a >= s.slots.length || b >= s.slots.length) return s;
        const slots = [...s.slots];
        [slots[a], slots[b]] = [slots[b], slots[a]];
        return { slots };
      }),
    setSlotCount: (count) =>
      set(s => {
        const slots = Array.from({ length: count }, (_, i) => s.slots[i] ?? emptySlot());
        return { slots };
      }),
  }));
}

export const streamsStore = createStreamsStore();
