/**
 * @jest-environment jsdom
 */
import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import ChatPanelChrome, { RESIZE_THROTTLE_MS } from '../../../src/renderer/components/ChatPanelChrome';
import TileHighlights from '../../../src/renderer/components/TileHighlights';
import { chatPanelRects, CHAT_WIDTH_STEP } from '../../../src/renderer/layout/chat-panel';
import { mockElectronAPI } from '../../__mocks__/window-electron-api';
import { uiStore } from '../../../src/renderer/store/ui-store';
import { CHAT_PANEL_WIDTH, CHAT_WIDTH_MAX, CHAT_WIDTH_MIN } from '../../../src/shared/types';

beforeEach(() => {
  (window as any).electronAPI = mockElectronAPI; // eslint-disable-line @typescript-eslint/no-explicit-any
  jest.clearAllMocks();
  uiStore.setState({ chatOpen: true, chatWidth: CHAT_PANEL_WIDTH, chatResizing: false, locale: 'en', highlightSlots: [] });
});

/** jsdom has no PointerEvent: a MouseEvent of the pointer type carries button / clientX to React. */
function pointer(el: HTMLElement, type: string, init: { button?: number; clientX?: number; pointerId?: number } = {}) {
  const e = new MouseEvent(type, { bubbles: true, cancelable: true, button: init.button ?? 0, clientX: init.clientX ?? 0 });
  Object.defineProperty(e, 'pointerId', { value: init.pointerId ?? 1 });
  act(() => { el.dispatchEvent(e); });
}

/** Renders with the store's width, like App does. */
function Chrome({ windowWidth = 1920 }: { windowWidth?: number }) {
  const width = uiStore(s => s.chatWidth);
  return <ChatPanelChrome rects={chatPanelRects(windowWidth, 1080, width)} channel="xqc" windowWidth={windowWidth} />;
}

describe('ChatPanelChrome', () => {
  it('draws the handle and the header in their own strips, with the channel name', () => {
    render(<Chrome />);
    const handle = screen.getByTestId('chat-resize-handle');
    expect(handle.style.left).toBe(`${1920 - CHAT_PANEL_WIDTH}px`);
    expect(handle.style.width).toBe('6px');
    const header = screen.getByTestId('chat-header');
    expect(header.style.top).toBe('0px');
    expect(header.style.height).toBe('48px');
    expect(header).toHaveTextContent('xqc');
    expect(handle).toHaveAttribute('role', 'separator');
    expect(handle).toHaveAttribute('aria-valuenow', String(CHAT_PANEL_WIDTH));
  });

  it('dragging the handle resizes live (throttled), lifts the UI shell meanwhile and saves at the end', () => {
    jest.useFakeTimers();
    render(<Chrome />);
    const handle = screen.getByTestId('chat-resize-handle');
    handle.setPointerCapture = jest.fn();
    pointer(handle, 'pointerdown', { button: 0, clientX: 1600, pointerId: 1 });
    expect(uiStore.getState().chatResizing).toBe(true);
    expect(handle.setPointerCapture).toHaveBeenCalledWith(1);
    pointer(handle, 'pointermove', { clientX: 1550 });
    pointer(handle, 'pointermove', { clientX: 1500 });
    // Not yet: moves are batched.
    expect(uiStore.getState().chatWidth).toBe(CHAT_PANEL_WIDTH);
    act(() => { jest.advanceTimersByTime(RESIZE_THROTTLE_MS); });
    expect(uiStore.getState().chatWidth).toBe(CHAT_PANEL_WIDTH + 100);
    pointer(handle, 'pointermove', { clientX: 1480 });
    pointer(handle, 'pointerup');
    expect(uiStore.getState().chatWidth).toBe(CHAT_PANEL_WIDTH + 120);
    expect(uiStore.getState().chatResizing).toBe(false);
    expect(mockElectronAPI.setChatPanelWidth).toHaveBeenCalledTimes(1);
    expect(mockElectronAPI.setChatPanelWidth).toHaveBeenCalledWith(CHAT_PANEL_WIDTH + 120);
    // A late lost-capture after the drag ended does nothing.
    fireEvent(handle, new Event('lostpointercapture', { bubbles: true }));
    expect(mockElectronAPI.setChatPanelWidth).toHaveBeenCalledTimes(1);
    jest.useRealTimers();
  });

  it('a drag stays within the limits; a click without moving saves nothing; other buttons and stray moves are ignored', () => {
    jest.useFakeTimers();
    render(<Chrome windowWidth={1000} />);
    const handle = screen.getByTestId('chat-resize-handle');
    pointer(handle, 'pointermove', { clientX: 10 });
    pointer(handle, 'pointerdown', { button: 2, clientX: 700 });
    expect(uiStore.getState().chatResizing).toBe(false);
    pointer(handle, 'pointerdown', { button: 0, clientX: 700 });
    pointer(handle, 'pointermove', { clientX: 0 });
    act(() => { jest.advanceTimersByTime(RESIZE_THROTTLE_MS); });
    // 1000 px window: the streams keep 480 px.
    expect(uiStore.getState().chatWidth).toBe(520);
    pointer(handle, 'pointercancel');
    expect(mockElectronAPI.setChatPanelWidth).toHaveBeenCalledWith(520);
    mockElectronAPI.setChatPanelWidth.mockClear();
    pointer(handle, 'pointerdown', { button: 0, clientX: 700 });
    pointer(handle, 'pointerup');
    expect(mockElectronAPI.setChatPanelWidth).not.toHaveBeenCalled();
    jest.useRealTimers();
  });

  it('unmounting mid-drag puts the chat back on top', () => {
    jest.useFakeTimers();
    const { unmount } = render(<Chrome />);
    const handle = screen.getByTestId('chat-resize-handle');
    pointer(handle, 'pointerdown', { button: 0, clientX: 1600 });
    pointer(handle, 'pointermove', { clientX: 1500 });
    unmount();
    expect(uiStore.getState().chatResizing).toBe(false);
    act(() => { jest.runOnlyPendingTimers(); });
    jest.useRealTimers();
  });

  it('unmounting without a drag leaves the flag alone', () => {
    const { unmount } = render(<Chrome />);
    uiStore.setState({ chatResizing: false });
    unmount();
    expect(uiStore.getState().chatResizing).toBe(false);
  });

  it('arrow keys, Home and End resize from the keyboard; other keys pass', () => {
    render(<Chrome />);
    const handle = screen.getByTestId('chat-resize-handle');
    fireEvent.keyDown(handle, { key: 'ArrowLeft' });
    expect(uiStore.getState().chatWidth).toBe(CHAT_PANEL_WIDTH + CHAT_WIDTH_STEP);
    fireEvent.keyDown(handle, { key: 'ArrowRight' });
    fireEvent.keyDown(handle, { key: 'ArrowRight' });
    expect(uiStore.getState().chatWidth).toBe(CHAT_PANEL_WIDTH - CHAT_WIDTH_STEP);
    fireEvent.keyDown(handle, { key: 'End' });
    expect(uiStore.getState().chatWidth).toBe(CHAT_WIDTH_MAX);
    fireEvent.keyDown(handle, { key: 'Home' });
    expect(uiStore.getState().chatWidth).toBe(CHAT_WIDTH_MIN);
    expect(mockElectronAPI.setChatPanelWidth).toHaveBeenLastCalledWith(CHAT_WIDTH_MIN);
    const calls = mockElectronAPI.setChatPanelWidth.mock.calls.length;
    fireEvent.keyDown(handle, { key: 'a' });
    expect(mockElectronAPI.setChatPanelWidth).toHaveBeenCalledTimes(calls);
  });

  it('reset width (button or double-click) goes back to the default; the button is off at the default', () => {
    uiStore.setState({ chatWidth: 500 });
    render(<Chrome />);
    const reset = screen.getByRole('button', { name: 'Reset chat width' });
    expect(reset).not.toBeDisabled();
    fireEvent.click(reset);
    expect(uiStore.getState().chatWidth).toBe(CHAT_PANEL_WIDTH);
    expect(mockElectronAPI.setChatPanelWidth).toHaveBeenCalledWith(CHAT_PANEL_WIDTH);
    expect(screen.getByRole('button', { name: 'Reset chat width' })).toBeDisabled();
    act(() => uiStore.setState({ chatWidth: 450 }));
    fireEvent.doubleClick(screen.getByTestId('chat-resize-handle'));
    expect(uiStore.getState().chatWidth).toBe(CHAT_PANEL_WIDTH);
  });

  it('hide closes the panel; pop out opens the chat window and closes the panel', () => {
    render(<Chrome />);
    fireEvent.click(screen.getByRole('button', { name: 'Open chat in its own window' }));
    expect(mockElectronAPI.popOutChat).toHaveBeenCalledWith('xqc');
    expect(uiStore.getState().chatOpen).toBe(false);
    act(() => uiStore.setState({ chatOpen: true }));
    fireEvent.click(screen.getByRole('button', { name: 'Hide chat (C)' }));
    expect(uiStore.getState().chatOpen).toBe(false);
  });
});

describe('TileHighlights', () => {
  const slots = [{ x: 0, y: 0, width: 100, height: 50 }, { x: 100, y: 0, width: 100, height: 50 }];
  it('outlines the highlighted tiles only, and nothing when none', () => {
    const { rerender } = render(<TileHighlights slots={slots} />);
    expect(screen.queryByTestId('tile-highlight-0')).toBeNull();
    act(() => uiStore.setState({ highlightSlots: [1, 5] }));
    rerender(<TileHighlights slots={slots} />);
    const el = screen.getByTestId('tile-highlight-1');
    expect(el.style.left).toBe('100px');
    expect(el.style.pointerEvents).toBe('none');
    expect(screen.queryByTestId('tile-highlight-0')).toBeNull();
    expect(screen.queryByTestId('tile-highlight-5')).toBeNull();
  });
});
