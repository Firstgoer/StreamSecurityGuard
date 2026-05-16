export interface SlotBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface LShapeResult {
  c: number;
  main: SlotBounds;
  // ordered: right column top-to-bottom, then bottom row left-to-right, then corner if used
  secondaries: SlotBounds[];
  cornerIsStream: boolean;
}

export interface LayoutInput {
  slotCount: number;
  mainSlot: number | null;
  windowWidth: number;
  windowHeight: number;
  chatOpen: boolean;
}

export interface LayoutOutput {
  slots: SlotBounds[]; // length === slotCount; index 0 = slot 0
}
