import { computeEqualGrid } from '../../src/renderer/layout/equal-grid';

const W = 1920, H = 1080;

describe('computeEqualGrid', () => {
  it('1 stream fills window', () => {
    const r = computeEqualGrid(1, W, H);
    expect(r.slots).toHaveLength(1);
    expect(r.slots[0]).toEqual({ x: 0, y: 0, width: W, height: H });
  });

  it('4 streams: 2×2 grid', () => {
    const r = computeEqualGrid(4, W, H);
    expect(r.cols).toBe(2);
    expect(r.slots).toHaveLength(4);
  });

  it('9 streams: 3×3 grid', () => {
    const r = computeEqualGrid(9, W, H);
    expect(r.cols).toBe(3);
    expect(r.slots).toHaveLength(9);
  });

  it('all slots are 16:9', () => {
    for (const n of [2, 3, 5, 7, 8, 11, 16, 20]) {
      const r = computeEqualGrid(n, W, H);
      for (const s of r.slots) {
        if (s.width > 1 && s.height > 1) {
          expect(s.width / s.height).toBeCloseTo(16 / 9, 3);
        }
      }
    }
  });

  it('non-rectangular counts: last row is centered (x offset > 0)', () => {
    const r = computeEqualGrid(5, W, H); // 3+2
    expect(r.cols).toBe(3);
    expect(r.slots[3].x).toBeGreaterThan(0);
    expect(r.slots[4].x).toBeGreaterThan(r.slots[3].x);
  });

  it('all slots fit within window bounds', () => {
    for (const n of [1, 5, 7, 11, 13, 17, 20]) {
      const r = computeEqualGrid(n, W, H);
      for (const s of r.slots) {
        expect(s.x).toBeGreaterThanOrEqual(0);
        expect(s.y).toBeGreaterThanOrEqual(0);
        expect(s.x + s.width).toBeLessThanOrEqual(W + 1);
        expect(s.y + s.height).toBeLessThanOrEqual(H + 1);
      }
    }
  });

  it('count > 20 falls back to bestCols heuristic', () => {
    const r = computeEqualGrid(21, W, H);
    expect(r.slots).toHaveLength(21);
    expect(r.cols).toBeGreaterThanOrEqual(1);
    for (const s of r.slots) {
      expect(s.width).toBeGreaterThan(0);
      expect(s.height).toBeGreaterThan(0);
    }
  });
});
