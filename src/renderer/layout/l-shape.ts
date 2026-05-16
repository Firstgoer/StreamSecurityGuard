import { SlotBounds, LShapeResult } from './types';

// L-shape applies when slotCount >= 7 and mainSlot is set.
// k = floor(secondaries / 2)
// c = min(H*16/(9*k), W/(k+1))
// Main: (0, 0, W-c, H-cellH) — always exactly 16:9 on a 16:9 screen.
// Right column: k cells (c × cellH) stacked top-to-bottom at x = W-c.
// Bottom row: k cells (c × cellH) left-to-right at y = H-cellH.
// Corner (W-c, H-cellH): used as stream slot when secondaries is odd.
export function computeLShape(slotCount: number, W: number, H: number): LShapeResult {
  const secondaries = slotCount - 1;
  const k = Math.floor(secondaries / 2);
  const cornerIsStream = secondaries % 2 === 1;

  const c = Math.min(
    Math.round((H * 16) / (9 * k)),
    Math.round(W / (k + 1))
  );
  const cellH = Math.round((c * 9) / 16);

  const main: SlotBounds = {
    x: 0,
    y: 0,
    width: W - c,
    height: H - cellH,
  };

  const slots: SlotBounds[] = [];

  // Right column: k cells stacked vertically at x = W-c
  for (let i = 0; i < k; i++) {
    slots.push({ x: W - c, y: i * cellH, width: c, height: cellH });
  }

  // Bottom row: k cells left-to-right at y = H-cellH
  for (let i = 0; i < k; i++) {
    slots.push({ x: i * c, y: H - cellH, width: c, height: cellH });
  }

  // Corner cell — only included when it holds a stream (odd secondary count)
  if (cornerIsStream) {
    slots.push({ x: W - c, y: H - cellH, width: c, height: cellH });
  }

  return { c, main, secondaries: slots, cornerIsStream };
}
