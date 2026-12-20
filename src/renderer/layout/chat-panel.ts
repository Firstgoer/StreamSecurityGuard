import { CHAT_PANEL_WIDTH, CHAT_WIDTH_MAX, CHAT_WIDTH_MIN, SlotBounds } from '../../shared/types';

/**
 * The chat panel's column at the window's right edge, split so that nothing of the UI shell is
 * drawn over the native chat view (it would be hidden under it) or over the streams:
 *
 *   handle │ header (channel, reset width, pop out, hide)
 *   handle │ chat view (native WebContentsView)
 *
 * The handle and header are UI-shell strips the layout reserves; the chat view gets the rest.
 */
export const CHAT_HANDLE_WIDTH = 6;
/** Same height as the top bar's row, so the two line up. */
export const CHAT_HEADER_HEIGHT = 48;
/** The streams always keep at least this much width, whatever the chat width. */
export const MIN_STREAMS_WIDTH = 480;
/** Arrow keys on the focused handle move it by this much. */
export const CHAT_WIDTH_STEP = 16;

/**
 * The width the chat column really gets in a window `windowWidth` wide: `width` (a saved or
 * dragged value; not a number: the default) kept within CHAT_WIDTH_MIN–CHAT_WIDTH_MAX and never
 * leaving the streams less than MIN_STREAMS_WIDTH (but never under CHAT_WIDTH_MIN either).
 */
export function clampChatWidth(width: number, windowWidth: number): number {
  const w = Number.isFinite(width) ? width : CHAT_PANEL_WIDTH;
  const max = Math.max(CHAT_WIDTH_MIN, Math.min(CHAT_WIDTH_MAX, windowWidth - MIN_STREAMS_WIDTH));
  return Math.round(Math.min(max, Math.max(CHAT_WIDTH_MIN, w)));
}

export interface ChatPanelRects {
  /** The whole column the streams give up. */
  column: SlotBounds;
  handle: SlotBounds;
  header: SlotBounds;
  /** Where the native chat view goes (ChatManager.update). */
  view: SlotBounds;
}

/** The chat column's parts for a column `width` wide (already clamped) in a window of this size. */
export function chatPanelRects(windowWidth: number, windowHeight: number, width: number): ChatPanelRects {
  const x = windowWidth - width;
  const inner = Math.max(0, width - CHAT_HANDLE_WIDTH);
  return {
    column: { x, y: 0, width, height: windowHeight },
    handle: { x, y: 0, width: CHAT_HANDLE_WIDTH, height: windowHeight },
    header: { x: x + CHAT_HANDLE_WIDTH, y: 0, width: inner, height: CHAT_HEADER_HEIGHT },
    view: {
      x: x + CHAT_HANDLE_WIDTH,
      y: CHAT_HEADER_HEIGHT,
      width: inner,
      height: Math.max(0, windowHeight - CHAT_HEADER_HEIGHT),
    },
  };
}
