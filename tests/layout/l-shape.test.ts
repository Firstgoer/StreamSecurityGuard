import { computeLShape } from '../../src/renderer/layout/l-shape';

const W = 1920, H = 1080;

describe('computeLShape', () => {
  // GAP = 8 for slotCount < 10, GAP = 4 for slotCount >= 10
  // c = min(round(16*(H-(k-1)*GAP)/(9*(k+1))), round((W-k*GAP)/(k+1)))
  // cellH = round(c * 9 / 16)

  it('7 streams: k=3, c=473, no corner stream', () => {
    const r = computeLShape(7, W, H);
    expect(r.c).toBe(473);
    expect(r.main).toEqual({ x: 0, y: 0, width: 1439, height: 806 });
    expect(r.secondaries).toHaveLength(6);
    expect(r.cornerIsStream).toBe(false);
  });

  it('8 streams: k=3, corner IS a stream', () => {
    const r = computeLShape(8, W, H);
    expect(r.c).toBe(473);
    expect(r.cornerIsStream).toBe(true);
    expect(r.secondaries).toHaveLength(7);
  });

  it('9 streams: k=4, c=375', () => {
    const r = computeLShape(9, W, H);
    expect(r.c).toBe(375);
    expect(r.cornerIsStream).toBe(false);
    expect(r.secondaries).toHaveLength(8);
  });

  it('20 streams: k=9, c=186', () => {
    const r = computeLShape(20, W, H);
    expect(r.c).toBe(186);
    expect(r.cornerIsStream).toBe(true);
    expect(r.secondaries).toHaveLength(19);
  });

  it('secondary cells are approximately 16:9 (within 0.5%)', () => {
    const r = computeLShape(15, W, H);
    for (const s of r.secondaries) {
      expect(s.width / s.height).toBeCloseTo(16 / 9, 2);
    }
  });

  it('main slot occupies most of the screen area', () => {
    for (const n of [7, 8, 9, 10, 11, 15, 19, 20]) {
      const r = computeLShape(n, W, H);
      const mainArea = r.main.width * r.main.height;
      const totalArea = W * H;
      expect(mainArea / totalArea).toBeGreaterThan(0.5);
    }
  });
});
