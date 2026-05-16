import { computeLShape } from '../../src/renderer/layout/l-shape';

const W = 1920, H = 1080;

describe('computeLShape', () => {
  it('7 streams: k=3, c=480, main=(0,0,1440,810), no corner stream', () => {
    const r = computeLShape(7, W, H);
    expect(r.c).toBe(480);
    expect(r.main).toEqual({ x: 0, y: 0, width: 1440, height: 810 });
    expect(r.secondaries).toHaveLength(6);
    expect(r.cornerIsStream).toBe(false);
  });

  it('8 streams: k=3, c=480, corner IS a stream', () => {
    const r = computeLShape(8, W, H);
    expect(r.c).toBe(480);
    expect(r.cornerIsStream).toBe(true);
    expect(r.secondaries).toHaveLength(7);
  });

  it('9 streams: k=4, c=384', () => {
    const r = computeLShape(9, W, H);
    expect(r.c).toBe(384);
    expect(r.cornerIsStream).toBe(false);
    expect(r.secondaries).toHaveLength(8);
  });

  it('20 streams: k=9, c=192', () => {
    const r = computeLShape(20, W, H);
    expect(r.c).toBe(192);
    expect(r.cornerIsStream).toBe(true);
    expect(r.secondaries).toHaveLength(19);
  });

  it('main is always exactly 16:9', () => {
    for (const n of [7, 8, 9, 10, 11, 15, 19, 20]) {
      const r = computeLShape(n, W, H);
      const ratio = r.main.width / r.main.height;
      expect(ratio).toBeCloseTo(16 / 9, 5);
    }
  });

  it('all secondary cells are 16:9', () => {
    const r = computeLShape(15, W, H);
    for (const s of r.secondaries) {
      expect(s.width / s.height).toBeCloseTo(16 / 9, 5);
    }
  });
});
