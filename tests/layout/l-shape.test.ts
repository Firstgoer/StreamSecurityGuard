import { computeLShape } from '../../src/renderer/layout/l-shape';

const W = 1920, H = 1080;

describe('computeLShape', () => {
  // GAP = 8 for slotCount < 10, GAP = 4 for slotCount >= 10
  // c = floor(min(16*(H-k*GAP)/(9*(k+1)), (W-k*GAP)/(k+1)))
  // cellH = min(round(c * 9 / 16), floor((H-k*GAP)/(k+1)))

  it('7 streams: k=3, c=469, no corner stream', () => {
    const r = computeLShape(7, W, H);
    expect(r.secondaries[0]).toEqual({ x: 1451, y: 0, width: 469, height: 264 });
    expect(r.main).toEqual({ x: 0, y: 0, width: 1443, height: 808 });
    expect(r.secondaries).toHaveLength(6);
  });

  it('8 streams: k=3, corner IS a stream', () => {
    const r = computeLShape(8, W, H);
    expect(r.secondaries).toHaveLength(7);
    expect(r.secondaries[6]).toEqual({ x: 1451, y: 816, width: 469, height: 264 });
  });

  it('9 streams: k=4, c=372', () => {
    const r = computeLShape(9, W, H);
    expect(r.secondaries[0].width).toBe(372);
    expect(r.secondaries).toHaveLength(8);
  });

  it('20 streams: k=9, c=185', () => {
    const r = computeLShape(20, W, H);
    expect(r.secondaries[0].width).toBe(185);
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
