import { computeFps } from '../../src/stream-view/fps';

describe('computeFps', () => {
  it('reports nothing for the first sample', () => {
    expect(computeFps(null, { frames: 120, at: 1000 })).toBeUndefined();
  });

  it('divides rendered frames by elapsed seconds and rounds', () => {
    expect(computeFps({ frames: 0, at: 0 }, { frames: 120, at: 2000 })).toBe(60);
    expect(computeFps({ frames: 100, at: 1000 }, { frames: 159, at: 3010 })).toBe(29);
  });

  it('reports 0 while frames stop (paused)', () => {
    expect(computeFps({ frames: 50, at: 0 }, { frames: 50, at: 2000 })).toBe(0);
  });

  it('reports nothing when no time passed or the counter went backwards', () => {
    expect(computeFps({ frames: 10, at: 500 }, { frames: 20, at: 500 })).toBeUndefined();
    expect(computeFps({ frames: 500, at: 0 }, { frames: 10, at: 2000 })).toBeUndefined();
  });
});
