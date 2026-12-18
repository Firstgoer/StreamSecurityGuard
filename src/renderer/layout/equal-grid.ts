import { SlotBounds } from './types';

// Preferred column count for 1-20 streams. The cell size is then the largest
// 16:9 cell that fits the window both horizontally and vertically.
const COLS_FOR_COUNT: Record<number, number> = {
  1: 1, 2: 2, 3: 3, 4: 2, 5: 3, 6: 3, 7: 4, 8: 4,
  9: 3, 10: 4, 11: 4, 12: 4, 13: 4, 14: 4, 15: 5,
  16: 4, 17: 5, 18: 5, 19: 5, 20: 5,
};

export interface EqualGridResult {
  slots: SlotBounds[];
}

// Largest whole-pixel 16:9 cell for a cols x rows grid inside W x H.
function fitCell(cols: number, rows: number, W: number, H: number, gap: number): { cellW: number; cellH: number } {
  const byWidth = (W - gap * (cols - 1)) / cols;
  const availH = (H - gap * (rows - 1)) / rows;
  const cellW = Math.max(0, Math.floor(Math.min(byWidth, (availH * 16) / 9)));
  const cellH = Math.max(0, Math.min(Math.round((cellW * 9) / 16), Math.floor(availH)));
  return { cellW, cellH };
}

export function computeEqualGrid(count: number, W: number, H: number, gap = 0): EqualGridResult {
  if (count === 1) {
    return { slots: [{ x: 0, y: 0, width: W, height: H }] };
  }

  const cols = COLS_FOR_COUNT[count] ?? bestCols(count, W, H, gap);
  const rows = Math.ceil(count / cols);
  const { cellW, cellH } = fitCell(cols, rows, W, H, gap);

  const totalH = cellH * rows + gap * (rows - 1);
  const startY = Math.max(0, Math.floor((H - totalH) / 2));
  const lastRowCount = count - (rows - 1) * cols;

  const slots: SlotBounds[] = [];
  for (let i = 0; i < count; i++) {
    const row = Math.floor(i / cols);
    const col = i % cols;
    const inRow = row === rows - 1 ? lastRowCount : cols;
    const rowW = inRow * cellW + (inRow - 1) * gap;
    const startX = Math.max(0, Math.floor((W - rowW) / 2));

    slots.push({
      x: startX + col * (cellW + gap),
      y: startY + row * (cellH + gap),
      width: cellW,
      height: cellH,
    });
  }

  return { slots };
}

// Fallback for counts outside the table: the column count giving the largest cell.
function bestCols(count: number, W: number, H: number, gap: number): number {
  let best = 1;
  let bestW = -1;
  for (let c = 1; c <= count; c++) {
    const { cellW } = fitCell(c, Math.ceil(count / c), W, H, gap);
    if (cellW > bestW) { bestW = cellW; best = c; }
  }
  return best;
}
