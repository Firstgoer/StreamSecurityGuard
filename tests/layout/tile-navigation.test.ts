import { neighbourTile } from '../../src/renderer/layout/tile-navigation';

const b = (x: number, y: number, width = 100, height = 100) => ({ x, y, width, height });

describe('neighbourTile', () => {
  // 0 1
  // 2 3
  const grid = [b(0, 0), b(100, 0), b(0, 100), b(100, 100)];

  it('moves in all four directions on a grid', () => {
    expect(neighbourTile(grid, 0, 'right')).toBe(1);
    expect(neighbourTile(grid, 1, 'left')).toBe(0);
    expect(neighbourTile(grid, 0, 'down')).toBe(2);
    expect(neighbourTile(grid, 3, 'up')).toBe(1);
  });

  it('stays put at the edge', () => {
    expect(neighbourTile(grid, 0, 'left')).toBe(0);
    expect(neighbourTile(grid, 0, 'up')).toBe(0);
    expect(neighbourTile(grid, 3, 'right')).toBe(3);
    expect(neighbourTile(grid, 3, 'down')).toBe(3);
  });

  it('prefers the tile on the same row over a closer diagonal one', () => {
    // Main tile on the left, a column of small tiles on the right.
    const tiles = [b(0, 0, 300, 300), b(300, 0), b(300, 100), b(300, 200)];
    expect(neighbourTile(tiles, 0, 'right')).toBe(2);
    expect(neighbourTile(tiles, 2, 'left')).toBe(0);
    expect(neighbourTile(tiles, 1, 'down')).toBe(2);
  });

  it('returns the start for a missing tile and skips missing neighbours', () => {
    expect(neighbourTile(grid, 9, 'right')).toBe(9);
    expect(neighbourTile([b(0, 0), undefined, b(200, 0)], 0, 'right')).toBe(2);
  });
});
