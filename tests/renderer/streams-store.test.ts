import { createStreamsStore } from '../../src/renderer/store/streams-store';

describe('streamsStore', () => {
  it('initialises 4 empty slots', () => {
    const store = createStreamsStore(4);
    expect(store.getState().slots).toHaveLength(4);
    expect(store.getState().slots[0].status).toBe('empty');
  });

  it('setChannel starts a new channel at the given volume (default 1); the same channel keeps its own', () => {
    const store = createStreamsStore(2);
    store.getState().setChannel(0, 'xqc', 'best', 0.4);
    expect(store.getState().slots[0].volume).toBe(0.4);
    store.getState().setChannel(0, 'xqc', '720p60', 0.9); // quality switch: same streamer
    expect(store.getState().slots[0].volume).toBe(0.4);
    store.getState().setChannel(1, 'shroud', 'best');
    expect(store.getState().slots[1].volume).toBe(1);
  });

  it('setChannel updates channel and status', () => {
    const store = createStreamsStore(4);
    store.getState().setChannel(0, 'xqc', 'best');
    expect(store.getState().slots[0].channel).toBe('xqc');
    expect(store.getState().slots[0].status).toBe('loading');
  });

  it('setDelay updates delay for correct slot', () => {
    const store = createStreamsStore(4);
    store.getState().setDelay(2, 14);
    expect(store.getState().slots[2].delay).toBe(14);
  });

  it('setRetryAt stores the next retry time; setChannel clears it', () => {
    const store = createStreamsStore(4);
    store.getState().setRetryAt(1, 5000);
    expect(store.getState().slots[1].retryAt).toBe(5000);
    store.getState().setRetryAt(9, 5000); // out of range: ignored
    store.getState().setChannel(1, 'xqc', 'best');
    expect(store.getState().slots[1].retryAt).toBeNull();
  });

  it('setChannel preserves availableQualities when switching quality on same channel', () => {
    const store = createStreamsStore(4);
    store.getState().setChannel(0, 'xqc', 'best');
    store.getState().setAvailableQualities(0, ['1080p60', '720p60', 'best']);
    store.getState().setChannel(0, 'xqc', '720p60');
    expect(store.getState().slots[0].availableQualities).toEqual(['1080p60', '720p60', 'best']);
  });

  it('setChannel clears availableQualities when channel changes', () => {
    const store = createStreamsStore(4);
    store.getState().setChannel(0, 'xqc', 'best');
    store.getState().setAvailableQualities(0, ['1080p60', 'best']);
    store.getState().setChannel(0, 'other_channel', 'best');
    expect(store.getState().slots[0].availableQualities).toBeNull();
  });

  it('setChannel resets volume to 1 when channel changes', () => {
    const store = createStreamsStore(4);
    store.getState().setChannel(0, 'xqc', 'best');
    store.getState().setVolume(0, 0.5);
    store.getState().setChannel(0, 'new_channel', 'best');
    expect(store.getState().slots[0].volume).toBe(1);
  });

  it('setChannel preserves volume when quality changes on same channel', () => {
    const store = createStreamsStore(4);
    store.getState().setChannel(0, 'xqc', 'best');
    store.getState().setVolume(0, 0.3);
    store.getState().setChannel(0, 'xqc', '720p60');
    expect(store.getState().slots[0].volume).toBe(0.3);
  });

  it('setSlotCount grows the array, preserving existing slots', () => {
    const store = createStreamsStore(2);
    store.getState().setChannel(0, 'xqc', 'best');
    store.getState().setSlotCount(4);
    expect(store.getState().slots).toHaveLength(4);
    expect(store.getState().slots[0].channel).toBe('xqc');
    expect(store.getState().slots[2].status).toBe('empty');
  });

  it('setSlotCount shrinks the array, keeping leading slots', () => {
    const store = createStreamsStore(4);
    store.getState().setChannel(0, 'xqc', 'best');
    store.getState().setChannel(1, 'pokimane', 'best');
    store.getState().setSlotCount(1);
    expect(store.getState().slots).toHaveLength(1);
    expect(store.getState().slots[0].channel).toBe('xqc');
  });

  it('setChannel at an out-of-range index does not throw and leaves store unchanged', () => {
    const store = createStreamsStore(4);
    expect(() => store.getState().setChannel(99, 'xqc', 'best')).not.toThrow();
    expect(store.getState().slots).toHaveLength(4);
    expect(store.getState().slots[0].channel).toBeNull();
  });

  it('per-slot setters ignore indices outside the slot array (late reports from removed slots)', () => {
    const store = createStreamsStore(2);
    const before = store.getState().slots;
    const s = store.getState();
    for (const idx of [2, 5, -1]) {
      s.setQuality(idx, '720p60');
      s.setAvailableQualities(idx, ['best']);
      s.clearAvailableQualities(idx);
      s.setStatus(idx, 'playing');
      s.setDelay(idx, 3);
      s.setVolume(idx, 0.5);
      s.removeSlot(idx);
    }
    expect(store.getState().slots).toBe(before);
    expect(store.getState().slots).toHaveLength(2);
  });

  it('per-slot setters still update slots in range', () => {
    const store = createStreamsStore(2);
    const s = store.getState();
    s.setChannel(1, 'xqc', 'best');
    s.setQuality(1, '720p60');
    s.setAvailableQualities(1, ['best', '720p60']);
    s.setStatus(1, 'playing');
    s.setVolume(1, 0.5);
    expect(store.getState().slots[1]).toMatchObject({
      channel: 'xqc', quality: '720p60', availableQualities: ['best', '720p60'], status: 'playing', volume: 0.5,
    });
    s.clearAvailableQualities(1);
    expect(store.getState().slots[1].availableQualities).toBeNull();
    s.removeSlot(1);
    expect(store.getState().slots[1].channel).toBeNull();
  });
});

describe('streamsStore.swapSlots', () => {
  it('swaps two slots whole and ignores a swap with itself or out of range', () => {
    const store = createStreamsStore(3);
    store.getState().setChannel(0, 'a', '720p60');
    store.getState().setVolume(0, 0.3);
    store.getState().swapSlots(0, 2);
    expect(store.getState().slots.map(s => s.channel)).toEqual([null, null, 'a']);
    expect(store.getState().slots[2]).toMatchObject({ quality: '720p60', volume: 0.3, status: 'loading' });
    const before = store.getState().slots;
    store.getState().swapSlots(1, 1);
    store.getState().swapSlots(-1, 0);
    store.getState().swapSlots(0, 3);
    expect(store.getState().slots).toBe(before);
  });
});
