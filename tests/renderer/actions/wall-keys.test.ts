/**
 * @jest-environment jsdom
 */
import { mockElectronAPI } from '../../__mocks__/window-electron-api';
import { streamsStore } from '../../../src/renderer/store/streams-store';
import { audioStore } from '../../../src/renderer/store/audio-store';
import { layoutStore } from '../../../src/renderer/store/layout-store';
import { uiStore } from '../../../src/renderer/store/ui-store';
import { gestureStore } from '../../../src/renderer/store/gesture-store';
import { flashTileNumbers, installWallKeys, soloTarget, tileKeysBlocked, TILE_NUMBERS_MS } from '../../../src/renderer/actions/wall-keys';
import type { StreamSlotState } from '../../../src/shared/types';

function slot(channel: string | null): StreamSlotState {
  return { channel, quality: 'best', volume: 1, delay: null, status: channel ? 'playing' : 'empty', availableQualities: null };
}

const key = (type: 'keydown' | 'keyup', init: KeyboardEventInit, target: EventTarget = window) => {
  const e = new KeyboardEvent(type, { bubbles: true, ...init });
  target.dispatchEvent(e);
};

let uninstall: () => void = () => undefined;

beforeEach(() => {
  (window as any).electronAPI = mockElectronAPI; // eslint-disable-line @typescript-eslint/no-explicit-any
  jest.clearAllMocks();
  jest.useFakeTimers();
  streamsStore.setState({ slots: [slot('a'), slot('b'), slot(null)] });
  audioStore.setState({ mode: 'multi', mainSlot: 0, audioSlot: 0, unmutedSlots: new Set([0]), singleMuted: false });
  layoutStore.setState({ slotCount: 3, mainSlot: 0 });
  uiStore.setState({ editMode: false, settingsOpen: false, helpOpen: false, addStreams: null, installingUpdate: null });
  gestureStore.setState({ soloSlot: null, hoveredSlot: null, numbersShown: false });
  document.body.innerHTML = '';
  uninstall = installWallKeys();
});

afterEach(() => {
  uninstall();
  jest.useRealTimers();
});

describe('tile numbers', () => {
  it('flash for TILE_NUMBERS_MS after the last key', () => {
    flashTileNumbers();
    jest.advanceTimersByTime(TILE_NUMBERS_MS - 100);
    flashTileNumbers();
    jest.advanceTimersByTime(TILE_NUMBERS_MS - 100);
    expect(gestureStore.getState().numbersShown).toBe(true);
    jest.advanceTimersByTime(200);
    expect(gestureStore.getState().numbersShown).toBe(false);
  });

  it('digits and arrows show them; other keys and blocked keys do not', () => {
    key('keydown', { key: 'x' });
    expect(gestureStore.getState().numbersShown).toBe(false);
    key('keydown', { key: '3', ctrlKey: true });
    expect(gestureStore.getState().numbersShown).toBe(false);
    key('keydown', { key: '3' });
    expect(gestureStore.getState().numbersShown).toBe(true);
    jest.advanceTimersByTime(TILE_NUMBERS_MS);
    key('keydown', { key: 'ArrowLeft' });
    expect(gestureStore.getState().numbersShown).toBe(true);
  });
});

describe('tileKeysBlocked', () => {
  it('blocks while typing, with a dialog open, or with Ctrl/Cmd/Alt', () => {
    const input = document.createElement('input');
    document.body.appendChild(input);
    expect(tileKeysBlocked({ target: input } as unknown as KeyboardEvent)).toBe(true);
    const area = document.createElement('textarea');
    expect(tileKeysBlocked({ target: area } as unknown as KeyboardEvent)).toBe(true);
    const editable = document.createElement('div');
    Object.defineProperty(editable, 'isContentEditable', { value: true });
    expect(tileKeysBlocked({ target: editable } as unknown as KeyboardEvent)).toBe(true);
    expect(tileKeysBlocked({ target: document.body, metaKey: true } as unknown as KeyboardEvent)).toBe(true);
    expect(tileKeysBlocked({ target: document.body, altKey: true } as unknown as KeyboardEvent)).toBe(true);
    expect(tileKeysBlocked({ target: null } as unknown as KeyboardEvent)).toBe(false);
    for (const state of [{ editMode: true }, { settingsOpen: true }, { helpOpen: true }, { addStreams: { slot: null, tab: 'channel' as const } }, { installingUpdate: '9.9.9' }]) {
      uiStore.setState(state);
      expect(tileKeysBlocked({ target: document.body } as unknown as KeyboardEvent)).toBe(true);
      uiStore.setState({ editMode: false, settingsOpen: false, helpOpen: false, addStreams: null, installingUpdate: null });
    }
  });
});

describe('hold S', () => {
  it('the focused tile, else the hovered one, else main', () => {
    expect(soloTarget()).toBe(0);
    gestureStore.setState({ hoveredSlot: 1 });
    expect(soloTarget()).toBe(1);
    const tile = document.createElement('div');
    tile.dataset.slotIndex = '2';
    tile.tabIndex = 0;
    document.body.appendChild(tile);
    tile.focus();
    expect(soloTarget()).toBe(2);
  });

  it('reads the physical key (any layout); key-up or blur restores', () => {
    gestureStore.setState({ hoveredSlot: 1 });
    key('keydown', { key: 'ы', code: 'KeyS' });
    expect(gestureStore.getState().soloSlot).toBe(1);
    expect(mockElectronAPI.setMute.mock.calls).toEqual([[0, true], [1, false], [2, true]]);
    // Auto-repeat does nothing more.
    key('keydown', { key: 'ы', code: 'KeyS', repeat: true });
    key('keyup', { key: 'ы', code: 'KeyS' });
    expect(gestureStore.getState().soloSlot).toBeNull();
    key('keydown', { key: 's', code: 'KeyS' });
    expect(gestureStore.getState().soloSlot).toBe(1);
    window.dispatchEvent(new Event('blur'));
    expect(gestureStore.getState().soloSlot).toBeNull();
    key('keyup', { key: 'x', code: 'KeyX' });
  });

  it('not with Shift, while blocked, or with no tile to play', () => {
    key('keydown', { key: 'S', code: 'KeyS', shiftKey: true });
    uiStore.setState({ helpOpen: true });
    key('keydown', { key: 's', code: 'KeyS' });
    uiStore.setState({ helpOpen: false });
    layoutStore.setState({ mainSlot: null });
    key('keydown', { key: 's', code: 'KeyS' });
    expect(gestureStore.getState().soloSlot).toBeNull();
  });

  it('uninstalling ends a solo still held', () => {
    key('keydown', { key: 's', code: 'KeyS' });
    uninstall();
    expect(gestureStore.getState().soloSlot).toBeNull();
    uninstall = () => undefined;
  });
});
