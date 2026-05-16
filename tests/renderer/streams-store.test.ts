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
});
