import { computeDelay } from '../../src/stream-view/delay';

const NOW = Date.UTC(2026, 11, 19, 12, 0, 0);

describe('computeDelay', () => {
  it('measures from the playing frame’s program date, not from the sync point', () => {
    // 14.5 s behind real time, even though hls.js says it sits on its sync point.
    expect(computeDelay(NOW, new Date(NOW - 14_500), 100, 100)).toBe(14.5);
  });

  it('rounds to two decimals', () => {
    expect(computeDelay(NOW, new Date(NOW - 3_333), null, 0)).toBe(3.33);
  });

  it('reads a date slightly in the future (clock ahead of Twitch) as live', () => {
    expect(computeDelay(NOW, new Date(NOW + 800), null, 0)).toBe(0);
  });

  it('falls back to the sync point distance without a program date', () => {
    expect(computeDelay(NOW, null, 52.4, 50)).toBe(2.4);
    expect(computeDelay(NOW, undefined, 52.4, 50)).toBe(2.4);
  });

  it('ignores an invalid date and uses the fallback', () => {
    expect(computeDelay(NOW, new Date(NaN), 12, 10)).toBe(2);
    expect(computeDelay(NOW, new Date(0), 12, 10)).toBe(2);
  });

  it('returns null when nothing usable is known', () => {
    expect(computeDelay(NOW, null, null, 10)).toBeNull();
    expect(computeDelay(NOW, null, Infinity, 10)).toBeNull();
    expect(computeDelay(NOW, null, 10, NaN)).toBeNull();
    // The fallback ahead of the sync point is not a delay.
    expect(computeDelay(NOW, null, 10, 12)).toBeNull();
  });
});
