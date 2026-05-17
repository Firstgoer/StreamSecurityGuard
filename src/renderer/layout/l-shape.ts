import { SlotBounds, LShapeResult } from './types';

// L-shape applies when slotCount >= 7 and mainSlot is set.
// k = floor(secondaries / 2)
// Cell size c satisfies both:
//   right column: k cells + (k-1) gaps fit in H - cellH  →  c ≤ 16(H-(k-1)·GAP)/(9(k+1))
//   bottom row:   k cells + (k-1) gaps fit in W - c - GAP →  c ≤ (W-k·GAP)/(k+1)
// Main shrinks by GAP on its right and bottom edges to leave room for gutters.
export function computeLShape(slotCount: number, W: number, H: number): LShapeResult {
  const secondaries = slotCount - 1;
  const k = Math.floor(secondaries / 2);
  const GAP = slotCount >= 10 ? 4 : 8;
  const cornerIsStream = secondaries % 2 === 1;

  const c = Math.min(
    Math.round(16 * (H - (k - 1) * GAP) / (9 * (k + 1))),
    Math.round((W - k * GAP) / (k + 1))
  );
  const cellH = Math.round((c * 9) / 16);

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

  return { c, main, secondaries: slots, cornerIsStream };
}
