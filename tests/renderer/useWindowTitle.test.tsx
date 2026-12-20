/**
 * @jest-environment jsdom
 */
import { renderHook, act } from '@testing-library/react';
import { mockElectronAPI } from '../__mocks__/window-electron-api';
import { useWindowTitle, BACK_LIVE_TITLE_MS } from '../../src/renderer/hooks/useWindowTitle';
import { streamsStore } from '../../src/renderer/store/streams-store';
import { layoutStore } from '../../src/renderer/store/layout-store';
import { uiStore } from '../../src/renderer/store/ui-store';
import { latestBackLive } from '../../src/renderer/stream-counts';
import type { StreamSlotState } from '../../src/shared/types';

function slot(channel: string | null, extra: Partial<StreamSlotState> = {}): StreamSlotState {
  return { channel, quality: 'best', volume: 1, delay: null, status: channel ? 'playing' : 'empty', availableQualities: null, ...extra };
}

let focused = false;
beforeEach(() => {
  (window as any).electronAPI = mockElectronAPI; // eslint-disable-line @typescript-eslint/no-explicit-any
  jest.clearAllMocks();
  jest.useFakeTimers();
  focused = false;
  jest.spyOn(document, 'hasFocus').mockImplementation(() => focused);
  uiStore.setState({ locale: 'en' });
  layoutStore.setState({ mainSlot: null });
  streamsStore.setState({ slots: [slot('a'), slot('xqc', { status: 'offline' }), slot('b', { status: 'offline' })] });
});
afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks(); });

const setSlot = (i: number, s: Partial<StreamSlotState>) =>
  act(() => streamsStore.setState(st => ({ slots: st.slots.map((x, j) => (j === i ? { ...x, ...s } : x)) })));

describe('latestBackLive', () => {
  test('the newest stamp wins, with the display name; empty tiles and no stamp are skipped', () => {
    expect(latestBackLive([slot('a'), slot(null, { backLiveAt: 9 })])).toBeNull();
    expect(latestBackLive([
      slot('xqc', { backLiveAt: 5, meta: { title: '', category: '', author: 'xQc' } }),
      slot('b', { backLiveAt: 3 }),
    ])).toEqual({ at: 5, name: 'xQc' });
  });
});

describe('useWindowTitle back-live note', () => {
  test('unfocused: "● <name> is live" for 8 s, then the counts again', () => {
    renderHook(() => useWindowTitle());
    expect(document.title).toBe('1 live · 2 offline');
    setSlot(1, { status: 'playing', backLiveAt: 1000, meta: { title: '', category: '', author: 'xQc' } });
    expect(document.title).toBe('● xQc is live');
    expect(mockElectronAPI.setWindowTitle).toHaveBeenLastCalledWith('● xQc is live');
    act(() => { jest.advanceTimersByTime(BACK_LIVE_TITLE_MS); });
    expect(document.title).toBe('2 live · 1 offline');
  });

  test('several at once: the latest is shown, and its 8 s start over', () => {
    uiStore.setState({ locale: 'ru' });
    renderHook(() => useWindowTitle());
    setSlot(1, { status: 'playing', backLiveAt: 1000 });
    act(() => { jest.advanceTimersByTime(5000); });
    setSlot(2, { status: 'playing', backLiveAt: 2000 });
    expect(document.title).toBe('● b в эфире');
    act(() => { jest.advanceTimersByTime(BACK_LIVE_TITLE_MS - 1); });
    expect(document.title).toBe('● b в эфире');
    act(() => { jest.advanceTimersByTime(1); });
    expect(document.title).toBe('3 в эфире');
  });

  test('focused window, an old stamp at mount, a cleared or older stamp: no note', () => {
    streamsStore.setState({ slots: [slot('a', { backLiveAt: 500 }), slot('xqc', { status: 'offline' })] });
    const { unmount } = renderHook(() => useWindowTitle());
    expect(document.title).toBe('1 live · 1 offline');
    focused = true;
    setSlot(1, { status: 'playing', backLiveAt: 1000 });
    expect(document.title).toBe('2 live');
    focused = false;
    setSlot(1, { backLiveAt: null });
    setSlot(0, { backLiveAt: null });
    setSlot(0, { backLiveAt: 400 });
    expect(document.title).toBe('2 live');
    // A note pending at unmount is cleaned up.
    setSlot(1, { backLiveAt: 3000 });
    expect(document.title).toBe('● xqc is live');
    unmount();
    act(() => { jest.runOnlyPendingTimers(); });
  });
});
