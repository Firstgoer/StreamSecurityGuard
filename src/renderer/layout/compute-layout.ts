import { LayoutInput, LayoutOutput, SlotBounds } from './types';
import { computeLShape } from './l-shape';
import { computeEqualGrid } from './equal-grid';
import { CHAT_PANEL_WIDTH } from '../../shared/types';

const GAP = 8;

export function computeLayout(input: LayoutInput): LayoutOutput {
  const { slotCount, mainSlot, windowWidth, windowHeight, chatOpen } = input;
  const W = windowWidth - (chatOpen ? CHAT_PANEL_WIDTH : 0);
  const H = windowHeight;

  if (slotCount === 0) return { slots: [] };

  // No main selected → equal grid
  if (mainSlot === null) {
    const { slots } = computeEqualGrid(slotCount, W, H, GAP);
    return { slots };
  }

  // 1 stream with main → fullscreen
  if (slotCount === 1) {
    return { slots: [{ x: 0, y: 0, width: W, height: H }] };
  }

  // 2 streams: main left 75%, secondary right 25%
  if (slotCount === 2) {
    const mainW = Math.round(W * 0.75) - Math.round(GAP / 2);
    const secW = W - mainW - GAP;
    const mainH = Math.round((mainW * 9) / 16);
    const secH = Math.round((secW * 9) / 16);
    const slots: SlotBounds[] = new Array(2);
    slots[mainSlot] = { x: 0, y: Math.round((H - mainH) / 2), width: mainW, height: mainH };
    slots[1 - mainSlot] = { x: mainW + GAP, y: Math.round((H - secH) / 2), width: secW, height: secH };
    return { slots };
  }

  // 3–6 streams: main top, bottom row for secondaries
  if (slotCount <= 6) {
    return bottomRowLayout(slotCount, mainSlot, W, H);
  }

  // 7–20 streams: L-shape
  return lShapeLayout(slotCount, mainSlot, W, H);
}

function bottomRowLayout(slotCount: number, mainSlot: number, W: number, H: number): LayoutOutput {
  const secondaryCount = slotCount - 1;
  const cellW = (W - GAP * (secondaryCount - 1)) / secondaryCount;
  const cellH = (cellW * 9) / 16;
  const mainH = H - Math.round(cellH) - GAP;

  const slots: SlotBounds[] = new Array(slotCount);
  slots[mainSlot] = { x: 0, y: 0, width: W, height: mainH };

  let secIdx = 0;
  for (let i = 0; i < slotCount; i++) {
    if (i === mainSlot) continue;
    slots[i] = {
      x: Math.round(secIdx * (cellW + GAP)),
      y: mainH + GAP,
      width: Math.round(cellW),
      height: Math.round(cellH),
    };
    secIdx++;
  }
  return { slots };
}

function lShapeLayout(slotCount: number, mainSlot: number, W: number, H: number): LayoutOutput {
  const { main, secondaries } = computeLShape(slotCount, W, H);
  const slots: SlotBounds[] = new Array(slotCount);
  slots[mainSlot] = main;

  let secIdx = 0;
  for (let i = 0; i < slotCount; i++) {
    if (i === mainSlot) continue;
    slots[i] = secondaries[secIdx++];
  }
  return { slots };
}
