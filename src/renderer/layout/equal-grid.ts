import { SlotBounds } from './types';

// Cols lookup for 1-20 (maximises cell size while fitting the window).
const COLS_FOR_COUNT: Record<number, number> = {
  1: 1, 2: 2, 3: 3, 4: 2, 5: 3, 6: 3, 7: 4, 8: 4,
  9: 3, 10: 4, 11: 4, 12: 4, 13: 4, 14: 4, 15: 5,
  16: 4, 17: 5, 18: 5, 19: 5, 20: 5,
};

export interface EqualGridResult {
  cols: number;
  slots: SlotBounds[];
}

export function computeEqualGrid(count: number, W: number, H: number, gap = 0): EqualGridResult {
  if (count === 1) {
    return { cols: 1, slots: [{ x: 0, y: 0, width: W, height: H }] };
  }

  const cols = COLS_FOR_COUNT[count] ?? bestCols(count, W, H, gap);
  const rows = Math.ceil(count / cols);
  const cellW = (W - gap * (cols - 1)) / cols;
  const cellH = (cellW * 9) / 16;
  const totalH = cellH * rows + gap * (rows - 1);
  const startY = (H - totalH) / 2;

  const slots: SlotBounds[] = [];
  for (let i = 0; i < count; i++) {
    const row = Math.floor(i / cols);
    const col = i % cols;
    const isLastRow = row === rows - 1;
    const lastRowCount = count - (rows - 1) * cols;
    const rowOffsetX = isLastRow
      ? (W - (lastRowCount * cellW + (lastRowCount - 1) * gap)) / 2
      : 0;

    slots.push({
      x: Math.round(rowOffsetX + col * (cellW + gap)),
      y: Math.round(startY + row * (cellH + gap)),
      width: Math.round(cellW),
      height: Math.round(cellH),
    });
  }

  return { cols, slots };
}

function bestCols(count: number, W: number, H: number, gap: number): number {
  let best = 1;
  let bestArea = 0;
  for (let c = 1; c <= count; c++) {
    const rows = Math.ceil(count / c);
    const cellW = (W - gap * (c - 1)) / c;
    const cellH = (cellW * 9) / 16;
    if (cellH * rows + gap * (rows - 1) > H + 0.5) continue;
    const area = cellW * cellH;
    if (area > bestArea) { bestArea = area; best = c; }
  }
  return best;
}
