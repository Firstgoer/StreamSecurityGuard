import type { SlotBounds } from '../../shared/types';

export type Direction = 'left' | 'right' | 'up' | 'down';

/**
 * The tile an arrow key moves focus to: the nearest tile whose centre lies in
 * that direction from the current tile's centre. Distance along the other axis
 * counts double, so moving right prefers the tile on the same row.
 * Returns `from` when there is no tile in that direction.
 */
export function neighbourTile(tiles: (SlotBounds | undefined)[], from: number, dir: Direction): number {
  const origin = tiles[from];
  if (!origin) return from;
  const cx = origin.x + origin.width / 2;
  const cy = origin.y + origin.height / 2;
  let best = from;
  let bestScore = Infinity;
  tiles.forEach((b, i) => {
    if (!b || i === from) return;
    const dx = b.x + b.width / 2 - cx;
    const dy = b.y + b.height / 2 - cy;
    const along = dir === 'left' ? -dx : dir === 'right' ? dx : dir === 'up' ? -dy : dy;
    const across = dir === 'left' || dir === 'right' ? Math.abs(dy) : Math.abs(dx);
    if (along <= 0) return;
    const score = along + across * 2;
    if (score < bestScore) { bestScore = score; best = i; }
  });
  return best;
}

export const ARROW_DIRECTIONS: Record<string, Direction> = {
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
};
