import { createStreamsStore } from '../../src/renderer/store/streams-store';

describe('streamsStore', () => {
  it('initialises 4 empty slots', () => {
    const store = createStreamsStore(4);
    expect(store.getState().slots).toHaveLength(4);
    expect(store.getState().slots[0].status).toBe('empty');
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

  it('setMuted updates the muted field for a slot', () => {
    const store = createStreamsStore(4);
    store.getState().setMuted(0, false);
    expect(store.getState().slots[0].muted).toBe(false);
    store.getState().setMuted(0, true);
    expect(store.getState().slots[0].muted).toBe(true);
  });
});
