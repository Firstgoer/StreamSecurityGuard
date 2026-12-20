import { FrozenDetector, FROZEN_AFTER_MS } from '../../src/stream-view/frozen';

describe('FrozenDetector', () => {
  it('reports frozen once the counter stood still for FROZEN_AFTER_MS while active, and clears at the next frame', () => {
    const d = new FrozenDetector();
    expect(d.sample(100, 0, true)).toBeNull();
    expect(d.sample(100, 2000, true)).toBeNull();
    expect(d.sample(100, FROZEN_AFTER_MS - 1, true)).toBeNull();
    expect(d.sample(100, FROZEN_AFTER_MS, true)).toBe(true);
    expect(d.sample(100, FROZEN_AFTER_MS + 2000, true)).toBeNull();
    expect(d.sample(101, FROZEN_AFTER_MS + 4000, true)).toBe(false);
  });

  it('a moving counter (a still BRB screen still renders frames) never counts', () => {
    const d = new FrozenDetector();
    for (let i = 0; i < 20; i++) expect(d.sample(i * 60, i * 2000, true)).toBeNull();
  });

  it('inactive (paused, hidden) or no counter starts over and clears', () => {
    const d = new FrozenDetector();
    d.sample(5, 0, true);
    expect(d.sample(5, FROZEN_AFTER_MS, true)).toBe(true);
    expect(d.sample(5, FROZEN_AFTER_MS + 1, false)).toBe(false);
    expect(d.sample(5, FROZEN_AFTER_MS + 2, true)).toBeNull();
    expect(d.sample(5, FROZEN_AFTER_MS * 2 + 2, true)).toBe(true);
    expect(d.sample(null, FROZEN_AFTER_MS * 3, true)).toBe(false);
  });

  it('reset clears and says so only when it was frozen', () => {
    const d = new FrozenDetector();
    expect(d.reset()).toBeNull();
    d.sample(1, 0, true);
    d.sample(1, FROZEN_AFTER_MS, true);
    expect(d.reset()).toBe(false);
    expect(d.sample(1, FROZEN_AFTER_MS + 1, true)).toBeNull();
  });
});
