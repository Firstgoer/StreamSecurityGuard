import { createAudioStore } from '../../src/renderer/store/audio-store';

describe('audioStore — multi mode', () => {
  it('defaults: mode=multi, main unmuted, secondaries muted', () => {
    const store = createAudioStore('multi', 0);
    const s = store.getState();
    expect(s.mode).toBe('multi');
    expect(s.isSlotMuted(0)).toBe(false);  // main
    expect(s.isSlotMuted(1)).toBe(true);   // secondary
  });

  it('toggleMute flips a secondary slot', () => {
    const store = createAudioStore('multi', 0);
    store.getState().toggleMute(1);
    expect(store.getState().isSlotMuted(1)).toBe(false);
    store.getState().toggleMute(1);
    expect(store.getState().isSlotMuted(1)).toBe(true);
  });
});
