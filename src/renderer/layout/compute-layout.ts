import { LayoutInput, LayoutOutput, SlotBounds } from './types';
import { computeLShape } from './l-shape';
import { computeEqualGrid } from './equal-grid';
import { CHAT_PANEL_WIDTH } from '../../shared/types';

const GAP = 8;

/**
 * Whether the chat panel actually takes space. The chat view only exists while a
 * main slot with a channel is selected (see ChatManager.update), so the layout
 * must not reserve the chat column otherwise.
 */
export function isChatShown(chatOpen: boolean, mainChannel: string | null | undefined): boolean {
  return chatOpen && !!mainChannel;
}

/** Slot index → bounds, the shape `electronAPI.updateBounds` / `setSlotCount` expect. */
export function toBoundsMap(layout: LayoutOutput): Record<number, SlotBounds> {
  const boundsMap: Record<number, SlotBounds> = {};
  layout.slots.forEach((b, i) => { boundsMap[i] = b; });
  return boundsMap;
}

/** Where a magnified secondary stream is shown: 60 % of the window width, 16:9, centred. */
export function magnifierRect(windowWidth: number, windowHeight: number): SlotBounds {
  const width = Math.round(windowWidth * 0.6);
  const height = Math.round(width * 9 / 16);
  return {
    x: Math.round((windowWidth - width) / 2),
    y: Math.round((windowHeight - height) / 2),
    width,
    height,
  };
}

export function computeLayout(input: LayoutInput): LayoutOutput {
  const { slotCount, windowWidth, windowHeight, chatOpen } = input;
  const W = windowWidth - (chatOpen ? (input.chatWidth ?? CHAT_PANEL_WIDTH) : 0);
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
  // Main takes ~75% of the width and the rail the rest, each shrunk to the
  // largest 16:9 frame the window height allows (the pair is then centered).
  const mainW75 = Math.round(W * 0.75) - Math.round(GAP / 2);
  const mainW = Math.max(0, Math.min(mainW75, Math.floor((H * 16) / 9)));
  const mainH = Math.min(Math.round((mainW * 9) / 16), H);
  const secAvailH = (H - (secondaryCount - 1) * GAP) / secondaryCount;
  const secW = Math.max(0, Math.min(W - mainW75 - GAP, Math.floor((secAvailH * 16) / 9)));
  const secH = Math.max(0, Math.min(Math.round((secW * 9) / 16), Math.floor(secAvailH)));
  const totalSecH = secondaryCount * secH + (secondaryCount - 1) * GAP;
  const startX = Math.max(0, Math.floor((W - (mainW + GAP + secW)) / 2));

  const slots: SlotBounds[] = new Array(slotCount);
  slots[mainSlot] = { x: startX, y: Math.round((H - mainH) / 2), width: mainW, height: mainH };

  const secStartY = Math.round((H - totalSecH) / 2);
  let secIdx = 0;
  for (let i = 0; i < slotCount; i++) {
    if (i === mainSlot) continue;
    slots[i] = {
      x: startX + mainW + GAP,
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
  // Row cells span the width, but the row never takes more than half the height.
  const byWidth = (W - GAP * (secondaryCount - 1)) / secondaryCount;
  const maxRowH = (H - GAP) / 2;
  const cellW = Math.max(0, Math.floor(Math.min(byWidth, (maxRowH * 16) / 9)));
  const cellH = Math.max(0, Math.min(Math.round((cellW * 9) / 16), Math.floor(maxRowH)));
  const mainH = H - cellH - GAP;
  const rowW = secondaryCount * cellW + (secondaryCount - 1) * GAP;
  const startX = Math.max(0, Math.floor((W - rowW) / 2));

  const slots: SlotBounds[] = new Array(slotCount);
  slots[mainSlot] = { x: 0, y: 0, width: W, height: mainH };

  let secIdx = 0;
  for (let i = 0; i < slotCount; i++) {
    if (i === mainSlot) continue;
    slots[i] = {
      x: startX + secIdx * (cellW + GAP),
      y: mainH + GAP,
      width: cellW,
      height: cellH,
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
