import { SlotBounds, LShapeResult } from './types';

// L-shape applies when slotCount >= 7 and mainSlot is set.
// k = floor(secondaries / 2)
// Cell width c (whole pixels) satisfies both:
//   right column: k cells above the bottom row, GAP after each → (k+1)·cellH + k·GAP ≤ H
//                 →  c ≤ 16(H-k·GAP)/(9(k+1))
//   bottom row:   k cells + GAP after each, then the corner column → (k+1)·c + k·GAP ≤ W
//                 →  c ≤ (W-k·GAP)/(k+1)
// Main shrinks by GAP on its right and bottom edges to leave room for gutters.
export function computeLShape(slotCount: number, W: number, H: number): LShapeResult {
  const secondaries = slotCount - 1;
  const k = Math.floor(secondaries / 2);
  const GAP = slotCount >= 10 ? 4 : 8;
  const cornerIsStream = secondaries % 2 === 1;

  const maxCellH = (H - k * GAP) / (k + 1);
  const c = Math.max(0, Math.floor(Math.min((16 * maxCellH) / 9, (W - k * GAP) / (k + 1))));
  const cellH = Math.max(0, Math.min(Math.round((c * 9) / 16), Math.floor(maxCellH)));

  const main: SlotBounds = {
    x: 0,
    y: 0,
    width: W - c - GAP,
    height: H - cellH - GAP,
  };

  const slots: SlotBounds[] = [];

  // Right column: k cells stacked vertically at x = W-c, with GAP between cells
  for (let i = 0; i < k; i++) {
    slots.push({ x: W - c, y: i * (cellH + GAP), width: c, height: cellH });
  }

  // Bottom row: k cells left-to-right at y = H-cellH, with GAP between cells
  for (let i = 0; i < k; i++) {
    slots.push({ x: i * (c + GAP), y: H - cellH, width: c, height: cellH });
  }

  // Corner cell — only included when it holds a stream (odd secondary count)
  if (cornerIsStream) {
    slots.push({ x: W - c, y: H - cellH, width: c, height: cellH });
  }

  return { main, secondaries: slots };
}
