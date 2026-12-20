import { chatPanelRects, clampChatWidth, CHAT_HANDLE_WIDTH, CHAT_HEADER_HEIGHT, MIN_STREAMS_WIDTH } from '../../src/renderer/layout/chat-panel';
import { computeLayout } from '../../src/renderer/layout/compute-layout';
import { CHAT_PANEL_WIDTH, CHAT_WIDTH_MAX, CHAT_WIDTH_MIN } from '../../src/shared/types';

describe('clampChatWidth', () => {
  test('keeps a width within the limits', () => {
    expect(clampChatWidth(400, 1920)).toBe(400);
    expect(clampChatWidth(100, 1920)).toBe(CHAT_WIDTH_MIN);
    expect(clampChatWidth(2000, 1920)).toBe(CHAT_WIDTH_MAX);
    expect(clampChatWidth(400.4, 1920)).toBe(400);
  });

  test('never leaves the streams less than MIN_STREAMS_WIDTH, but never goes under the minimum', () => {
    expect(clampChatWidth(600, 1000)).toBe(1000 - MIN_STREAMS_WIDTH);
    expect(clampChatWidth(600, 600)).toBe(CHAT_WIDTH_MIN);
  });

  test('a non-number is the default width', () => {
    expect(clampChatWidth(NaN, 1920)).toBe(CHAT_PANEL_WIDTH);
  });
});

describe('chatPanelRects', () => {
  test('handle on the left edge, header above the chat view; nothing overlaps the view', () => {
    const r = chatPanelRects(1920, 1080, 400);
    expect(r.column).toEqual({ x: 1520, y: 0, width: 400, height: 1080 });
    expect(r.handle).toEqual({ x: 1520, y: 0, width: CHAT_HANDLE_WIDTH, height: 1080 });
    expect(r.header).toEqual({ x: 1520 + CHAT_HANDLE_WIDTH, y: 0, width: 400 - CHAT_HANDLE_WIDTH, height: CHAT_HEADER_HEIGHT });
    expect(r.view).toEqual({ x: 1520 + CHAT_HANDLE_WIDTH, y: CHAT_HEADER_HEIGHT, width: 400 - CHAT_HANDLE_WIDTH, height: 1080 - CHAT_HEADER_HEIGHT });
  });

  test('a tiny window never gives negative sizes', () => {
    const r = chatPanelRects(4, 10, 4);
    expect(r.view.width).toBe(0);
    expect(r.view.height).toBe(0);
  });

  test('the streams end where the chat column starts', () => {
    const layout = computeLayout({ slotCount: 1, mainSlot: 0, windowWidth: 1920, windowHeight: 1080, chatOpen: true, chatWidth: 500 });
    expect(layout.slots[0].x + layout.slots[0].width).toBe(chatPanelRects(1920, 1080, 500).column.x);
  });
});
