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

  it('isSlotMuted returns true for unmuted-set non-member in multi mode', () => {
    const store = createAudioStore('multi', 0);
    expect(store.getState().isSlotMuted(0)).toBe(false);
    expect(store.getState().isSlotMuted(1)).toBe(true);
  });

  it('toggleMute adds then removes a slot from unmutedSlots', () => {
    const store = createAudioStore('multi', 0);
    store.getState().toggleMute(2);
    expect(store.getState().isSlotMuted(2)).toBe(false);
    store.getState().toggleMute(2);
    expect(store.getState().isSlotMuted(2)).toBe(true);
  });

  it('toggleMute is a no-op in single mode', () => {
    const store = createAudioStore('single', 0);
    store.getState().toggleMute(1);
    expect(store.getState().isSlotMuted(1)).toBe(true);
  });

  it('setMainSlot removes old main from unmutedSlots and adds new main', () => {
    const store = createAudioStore('multi', 0);
    store.getState().setMainSlot(2);
    expect(store.getState().mainSlot).toBe(2);
    expect(store.getState().isSlotMuted(0)).toBe(true);
    expect(store.getState().isSlotMuted(2)).toBe(false);
  });

  it('in single mode, isSlotMuted returns true for non-audioSlot', () => {
    const store = createAudioStore('single', 0);
    expect(store.getState().isSlotMuted(0)).toBe(false);
    expect(store.getState().isSlotMuted(1)).toBe(true);
  });

  it('setSingleMuted mutes the active single-mode audio slot', () => {
    const store = createAudioStore('single', 0);
    store.getState().setSingleMuted(true);
    expect(store.getState().isSlotMuted(0)).toBe(true);
  });

  it('setAudioSlot clears singleMuted', () => {
    const store = createAudioStore('single', 0);
    store.getState().setSingleMuted(true);
    store.getState().setAudioSlot(1);
    expect(store.getState().singleMuted).toBe(false);
    expect(store.getState().isSlotMuted(1)).toBe(false);
  });

  it('muteSlot removes slot from unmutedSlots in multi mode', () => {
    const store = createAudioStore('multi', 0);
    store.getState().initUnmuted([0, 1, 2]);
    store.getState().muteSlot(1);
    expect(store.getState().isSlotMuted(1)).toBe(true);
    expect(store.getState().isSlotMuted(0)).toBe(false);
  });

  it('muteSlot is a no-op in single mode', () => {
    const store = createAudioStore('single', 0);
    store.getState().initUnmuted([0]);
    store.getState().muteSlot(0);
    expect(store.getState().unmutedSlots.has(0)).toBe(true);
  });

  it('setMode updates the audio mode', () => {
    const store = createAudioStore('multi', 0);
    store.getState().setMode('single');
    expect(store.getState().mode).toBe('single');
  });

  it('restoreSlots sets main and audio slot without touching the unmuted set', () => {
    const store = createAudioStore('single', 0);
    store.getState().initUnmuted([2, 3]);
    store.getState().restoreSlots(2, 3);
    expect(store.getState().mainSlot).toBe(2);
    expect(store.getState().audioSlot).toBe(3);
    expect(Array.from(store.getState().unmutedSlots)).toEqual([2, 3]);
  });

  it('restoreSlots keeps current values for a null main slot or missing audio slot', () => {
    const store = createAudioStore('multi', 1);
    store.getState().restoreSlots(null, undefined);
    expect(store.getState().mainSlot).toBe(1);
    expect(store.getState().audioSlot).toBe(1);
  });

  it('after restore, picking a new main in multi mode mutes the restored main', () => {
    const store = createAudioStore('multi', 0);
    store.getState().initUnmuted([2]);
    store.getState().restoreSlots(2, 0);
    store.getState().setMainSlot(1);
    expect(Array.from(store.getState().unmutedSlots)).toEqual([1]);
  });
});

describe('audioStore.swapSlots', () => {
  it('moves mute state, audio source and main with the streams; other slots keep theirs', () => {
    const store = createAudioStore('single', 2);
    store.getState().initUnmuted([2, 3]);
    store.getState().setAudioSlot(3);
    store.getState().swapSlots(2, 3);
    expect(store.getState()).toMatchObject({ mainSlot: 3, audioSlot: 2 });
    expect([...store.getState().unmutedSlots].sort()).toEqual([2, 3]);
    store.getState().swapSlots(0, 3);
    expect(store.getState()).toMatchObject({ mainSlot: 0, audioSlot: 2 });
    expect([...store.getState().unmutedSlots].sort()).toEqual([0, 2]);
  });
});
