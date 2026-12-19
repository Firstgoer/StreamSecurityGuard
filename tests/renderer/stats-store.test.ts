import { statsStore } from '../../src/renderer/store/stats-store';

test('setStats keeps the latest stats per slot', () => {
  const a = { width: 1920, height: 1080, bufferLength: 2, bandwidth: 6000 };
  const b = { width: 1280, height: 720, bufferLength: 1, bandwidth: 3000 };
  statsStore.getState().setStats(0, a);
  statsStore.getState().setStats(3, b);
  expect(statsStore.getState().stats).toEqual({ 0: a, 3: b });
  statsStore.getState().setStats(0, b);
  expect(statsStore.getState().stats[0]).toBe(b);
});

test('swapStats moves stats with the streams', () => {
  const a = { width: 1920, height: 1080, bufferLength: 2, bandwidth: 6000 };
  statsStore.setState({ stats: { 0: a } });
  statsStore.getState().swapStats(0, 1);
  expect(statsStore.getState().stats).toEqual({ 1: a });
  statsStore.getState().swapStats(2, 3);
  expect(statsStore.getState().stats).toEqual({ 1: a });
});
