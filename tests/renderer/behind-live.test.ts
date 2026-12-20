import { nextBehindLive, BEHIND_LIVE_SHOW_S, BEHIND_LIVE_HIDE_S } from '../../src/renderer/behind-live';
import { createStreamsStore } from '../../src/renderer/store/streams-store';

test('shows above 30 s, hides only below 25 s', () => {
  expect(BEHIND_LIVE_HIDE_S).toBeLessThan(BEHIND_LIVE_SHOW_S);
  expect(nextBehindLive(30, false)).toBe(false);
  expect(nextBehindLive(30.1, false)).toBe(true);
  expect(nextBehindLive(27, true)).toBe(true);
  expect(nextBehindLive(25, true)).toBe(true);
  expect(nextBehindLive(24.9, true)).toBe(false);
  expect(nextBehindLive(27, false)).toBe(false);
  expect(nextBehindLive(null, true)).toBe(false);
  expect(nextBehindLive(NaN, true)).toBe(false);
});

test('the streams store tracks it from delay reports; a new channel resets it', () => {
  const store = createStreamsStore(2);
  store.getState().setChannel(0, 'a', 'best');
  store.getState().setDelay(0, 31);
  expect(store.getState().slots[0].behindLive).toBe(true);
  store.getState().setDelay(0, 26);
  expect(store.getState().slots[0].behindLive).toBe(true);
  store.getState().setDelay(0, 20);
  expect(store.getState().slots[0].behindLive).toBe(false);
  store.getState().setDelay(0, 40);
  store.getState().setChannel(0, 'b', 'best');
  expect(store.getState().slots[0].behindLive).toBe(false);
});

test('meta is kept for the same channel and dropped for a new one', () => {
  const store = createStreamsStore(1);
  store.getState().setChannel(0, 'a', 'best');
  store.getState().setMeta(0, { title: 'T', category: 'C' });
  store.getState().setChannel(0, 'a', '720p60');
  expect(store.getState().slots[0].meta).toEqual({ title: 'T', category: 'C' });
  store.getState().setChannel(0, 'b', 'best');
  expect(store.getState().slots[0].meta).toBeNull();
});
