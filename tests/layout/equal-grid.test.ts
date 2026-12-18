import { computeEqualGrid } from '../../src/renderer/layout/equal-grid';
import { SlotBounds } from '../../src/renderer/layout/types';

const colsOf = (slots: SlotBounds[]) => new Set(slots.map(s => s.x)).size;
const rowsOf = (slots: SlotBounds[]) => new Set(slots.map(s => s.y)).size;

const W = 1920, H = 1080;

describe('computeEqualGrid', () => {
  it('1 stream fills window', () => {
    const r = computeEqualGrid(1, W, H);
    expect(r.slots).toHaveLength(1);
    expect(r.slots[0]).toEqual({ x: 0, y: 0, width: W, height: H });
  });

  it('4 streams: 2×2 grid', () => {
    const r = computeEqualGrid(4, W, H);
    expect(colsOf(r.slots)).toBe(2);
    expect(rowsOf(r.slots)).toBe(2);
    expect(r.slots).toHaveLength(4);
  });

  it('9 streams: 3×3 grid', () => {
    const r = computeEqualGrid(9, W, H);
    expect(colsOf(r.slots)).toBe(3);
    expect(rowsOf(r.slots)).toBe(3);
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
    expect(rowsOf(r.slots)).toBe(2);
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
    for (const s of r.slots) {
      expect(s.width).toBeGreaterThan(0);
      expect(s.height).toBeGreaterThan(0);
    }
  });

  it('4 streams on a maximized 1920x1080 Windows window (1920x1009) fit vertically, grid centered', () => {
    const r = computeEqualGrid(4, 1920, 1009, 8);
    // height-bound: (1009 - 8) / 2 = 500.5 → 889 x 500
    expect(r.slots[0]).toEqual({ x: 67, y: 0, width: 889, height: 500 });
    expect(r.slots[3]).toEqual({ x: 964, y: 508, width: 889, height: 500 });
  });

  it('width-bound grids are centered vertically', () => {
    const r = computeEqualGrid(4, 1000, 1000, 0);
    expect(r.slots[0]).toEqual({ x: 0, y: 219, width: 500, height: 281 });
  });

  it('count > 20 picks the column count with the largest cell that fits', () => {
    const r = computeEqualGrid(24, 1920, 1080, 8);
    expect(r.slots.filter(s => s.y === r.slots[0].y)).toHaveLength(5); // 5x5 beats 6x4 and 4x6
    for (const s of r.slots) {
      expect(s.y + s.height).toBeLessThanOrEqual(1080);
      expect(s.x + s.width).toBeLessThanOrEqual(1920);
    }
  });
});
