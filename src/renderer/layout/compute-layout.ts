import { LayoutInput, LayoutOutput, SlotBounds } from './types';
import { computeLShape } from './l-shape';
import { computeEqualGrid } from './equal-grid';
import { CHAT_PANEL_WIDTH } from '../../shared/types';

const GAP = 8;

export function computeLayout(input: LayoutInput): LayoutOutput {
  const { slotCount, windowWidth, windowHeight, chatOpen } = input;
  const W = windowWidth - (chatOpen ? CHAT_PANEL_WIDTH : 0);
  const H = windowHeight;

  if (slotCount === 0) return { slots: [] };

  // Clamp out-of-range mainSlot to null so strategies never write past the array end
  const mainSlot = (input.mainSlot !== null && input.mainSlot < slotCount) ? input.mainSlot : null;

  // No main selected → equal grid
  if (mainSlot === null) {
    const { slots } = computeEqualGrid(slotCount, W, H, GAP);
    return { slots };
  }

  // 1 stream with main → fullscreen
  if (slotCount === 1) {
    return { slots: [{ x: 0, y: 0, width: W, height: H }] };
  }

  // 2–3 streams: main left 75%, secondaries stacked vertically on the right
  if (slotCount <= 3) {
    return rightRailLayout(slotCount, mainSlot, W, H);
  }

  // 4–6 streams: main top, bottom row for secondaries
  if (slotCount <= 6) {
    return bottomRowLayout(slotCount, mainSlot, W, H);
  }

  // 7–20 streams: L-shape
  return lShapeLayout(slotCount, mainSlot, W, H);
}

function rightRailLayout(slotCount: number, mainSlot: number, W: number, H: number): LayoutOutput {
  const secondaryCount = slotCount - 1;
  const mainW = Math.round(W * 0.75) - Math.round(GAP / 2);
  const secW = W - mainW - GAP;
  const secH = Math.round((secW * 9) / 16);
  const mainH = Math.round((mainW * 9) / 16);
  const totalSecH = secondaryCount * secH + (secondaryCount - 1) * GAP;

  const slots: SlotBounds[] = new Array(slotCount);
  slots[mainSlot] = { x: 0, y: Math.round((H - mainH) / 2), width: mainW, height: mainH };

  const secStartY = Math.round((H - totalSecH) / 2);
  let secIdx = 0;
  for (let i = 0; i < slotCount; i++) {
    if (i === mainSlot) continue;
    slots[i] = {
      x: mainW + GAP,
      y: secStartY + secIdx * (secH + GAP),
      width: secW,
      height: secH,
    };
    secIdx++;
  }
  return { slots };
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
