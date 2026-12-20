import type { SlotBounds } from '../../shared/types';

export type { SlotBounds };

export interface LShapeResult {
  main: SlotBounds;
  // ordered: right column top-to-bottom, then bottom row left-to-right, then corner if used
  secondaries: SlotBounds[];
}

export interface LayoutInput {
  slotCount: number;
  mainSlot: number | null;
  windowWidth: number;
  windowHeight: number;
  chatOpen: boolean; // panel actually shown: pass isChatShown(...), not the raw toggle
  /** The chat column's width when shown (clampChatWidth); absent: CHAT_PANEL_WIDTH. */
  chatWidth?: number;
}

export interface LayoutOutput {
  slots: SlotBounds[]; // length === slotCount; index 0 = slot 0
}
