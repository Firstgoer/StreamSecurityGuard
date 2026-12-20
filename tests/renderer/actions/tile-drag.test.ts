/**
 * @jest-environment jsdom
 */
import { mockElectronAPI } from '../../__mocks__/window-electron-api';
import { streamsStore } from '../../../src/renderer/store/streams-store';
import { audioStore } from '../../../src/renderer/store/audio-store';
import { layoutStore } from '../../../src/renderer/store/layout-store';
import { uiStore } from '../../../src/renderer/store/ui-store';
import { statsStore } from '../../../src/renderer/store/stats-store';
import { gestureStore } from '../../../src/renderer/store/gesture-store';
import {
  beginTileDrag, cancelTileDrag, canDragTiles, DRAG_TOLERANCE, dragStartsOn, dropTarget, dropTile,
} from '../../../src/renderer/actions/tile-drag';
import type { StreamSlotState } from '../../../src/shared/types';

function slot(channel: string | null): StreamSlotState {
  return { channel, quality: 'best', volume: 1, delay: null, status: channel ? 'playing' : 'empty', availableQualities: null };
}
const channels = () => streamsStore.getState().slots.map(s => s.channel);
const move = (x: number, y: number, buttons = 1) => window.dispatchEvent(new MouseEvent('mousemove', { clientX: x, clientY: y, buttons }));
const up = (button = 0) => window.dispatchEvent(new MouseEvent('mouseup', { button }));
const flush = () => new Promise(r => setTimeout(r, 0));

beforeEach(() => {
  (window as any).electronAPI = mockElectronAPI; // eslint-disable-line @typescript-eslint/no-explicit-any
  jest.clearAllMocks();
  mockElectronAPI.swapStreams.mockResolvedValue(undefined);
  streamsStore.setState({ slots: [slot('a'), slot('b'), slot('c'), slot(null)] });
  audioStore.setState({ mode: 'multi', mainSlot: 0, audioSlot: 0, unmutedSlots: new Set([0]), singleMuted: false });
  layoutStore.setState({ slotCount: 4, mainSlot: 0, windowWidth: 1280, windowHeight: 720 });
  uiStore.setState({ magnifiedSlot: null, editMode: false, settingsOpen: false, helpOpen: false, addStreams: null, installingUpdate: null });
  statsStore.setState({ stats: {} });
  gestureStore.setState({ hoveredSlot: null, dragFrom: null, dragOver: null, dragPos: null, soloSlot: null });
  cancelTileDrag();
});

describe('tile drag', () => {
  it('a press that moves less than the tolerance stays a click', () => {
    beginTileDrag(1, 100, 100);
    move(100 + DRAG_TOLERANCE - 1, 100);
    expect(gestureStore.getState().dragFrom).toBeNull();
    up();
    expect(mockElectronAPI.swapStreams).not.toHaveBeenCalled();
  });

  it('past the tolerance it drags: ghost position, target outline, drop swaps without restart', async () => {
    beginTileDrag(1, 100, 100);
    gestureStore.setState({ hoveredSlot: 1 });
    move(120, 100);
    expect(gestureStore.getState()).toMatchObject({ dragFrom: 1, dragOver: null, dragPos: { x: 120, y: 100 } });
    expect(document.body.style.cursor).toBe('grabbing');
    gestureStore.setState({ hoveredSlot: 2 });
    move(300, 200);
    expect(gestureStore.getState().dragOver).toBe(2);
    up();
    expect(gestureStore.getState().dragFrom).toBeNull();
    expect(document.body.style.cursor).toBe('');
    await flush();
    expect(mockElectronAPI.swapStreams).toHaveBeenCalledWith(1, 2);
    expect(channels()).toEqual(['a', 'c', 'b', null]);
    expect(mockElectronAPI.refreshStream).not.toHaveBeenCalled();
    expect(layoutStore.getState().mainSlot).toBe(0);
  });

  it('the click after a drag is swallowed', async () => {
    const onClick = jest.fn();
    document.body.addEventListener('click', onClick);
    beginTileDrag(1, 0, 0);
    move(50, 0);
    up();
    document.body.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(onClick).not.toHaveBeenCalled();
    await flush();
    document.body.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(onClick).toHaveBeenCalledTimes(1);
    document.body.removeEventListener('click', onClick);
  });

  it('dropping on the same tile or outside any tile cancels', async () => {
    beginTileDrag(1, 0, 0);
    gestureStore.setState({ hoveredSlot: 1 });
    move(50, 0);
    up();
    beginTileDrag(1, 0, 0);
    move(50, 0);
    gestureStore.setState({ hoveredSlot: null });
    up();
    await flush();
    expect(mockElectronAPI.swapStreams).not.toHaveBeenCalled();
  });

  it('Esc and window blur cancel; Esc before a drag started is left alone', async () => {
    beginTileDrag(1, 0, 0);
    const before = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true });
    window.dispatchEvent(before);
    expect(before.defaultPrevented).toBe(false);
    move(50, 0);
    gestureStore.setState({ hoveredSlot: 2 });
    const esc = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true });
    window.dispatchEvent(esc);
    expect(esc.defaultPrevented).toBe(true);
    expect(gestureStore.getState().dragFrom).toBeNull();
    up();
    beginTileDrag(1, 0, 0);
    move(50, 0);
    window.dispatchEvent(new Event('blur'));
    up();
    await flush();
    expect(mockElectronAPI.swapStreams).not.toHaveBeenCalled();
  });

  it('the button let go outside the window, other buttons and a quick look starting midway', async () => {
    beginTileDrag(1, 0, 0);
    move(50, 0, 0);
    expect(gestureStore.getState().dragFrom).toBeNull();
    beginTileDrag(1, 0, 0);
    up(2);
    move(50, 0);
    expect(gestureStore.getState().dragFrom).toBe(1);
    cancelTileDrag();
    beginTileDrag(1, 0, 0);
    uiStore.setState({ magnifiedSlot: 2 });
    move(50, 0);
    expect(gestureStore.getState().dragFrom).toBeNull();
    move(80, 0);
    up();
  });

  it('no drag of an empty tile, nor with quick look, edit mode or a dialog open', () => {
    beginTileDrag(3, 0, 0);
    move(50, 0);
    expect(gestureStore.getState().dragFrom).toBeNull();
    for (const state of [{ magnifiedSlot: 1 }, { editMode: true }, { settingsOpen: true }, { helpOpen: true }, { addStreams: { slot: null, tab: 'channel' as const } }, { installingUpdate: '9.9.9' }]) {
      uiStore.setState(state);
      expect(canDragTiles()).toBe(false);
      beginTileDrag(1, 0, 0);
      move(50, 0);
      expect(gestureStore.getState().dragFrom).toBeNull();
      uiStore.setState({ magnifiedSlot: null, editMode: false, settingsOpen: false, helpOpen: false, addStreams: null, installingUpdate: null });
    }
  });

  it('a second press while one is held is ignored', () => {
    beginTileDrag(1, 0, 0);
    beginTileDrag(2, 0, 0);
    move(50, 0);
    expect(gestureStore.getState().dragFrom).toBe(1);
  });

  it('dragStartsOn: not on buttons, inputs or the tile controls', () => {
    const tile = document.createElement('div');
    tile.innerHTML = '<button><svg></svg></button><input><div data-tile-controls><span></span></div><span class="name"></span>';
    expect(dragStartsOn(tile.querySelector('svg'))).toBe(false);
    expect(dragStartsOn(tile.querySelector('input'))).toBe(false);
    expect(dragStartsOn(tile.querySelector('[data-tile-controls] span'))).toBe(false);
    expect(dragStartsOn(tile.querySelector('.name'))).toBe(true);
    expect(dragStartsOn(tile)).toBe(true);
    expect(dragStartsOn(null)).toBe(true);
  });

  it('dropTarget is null without a drag', () => {
    gestureStore.setState({ hoveredSlot: 2 });
    expect(dropTarget()).toBeNull();
  });
});

describe('dropTile', () => {
  it('onto the main tile: the dragged stream becomes main, the old main takes its place', async () => {
    await dropTile(2, 0);
    expect(channels()).toEqual(['c', 'b', 'a', null]);
    expect(layoutStore.getState().mainSlot).toBe(0);
    // Multi mode: like a click, the new main is heard and the old one is muted.
    expect([...audioStore.getState().unmutedSlots]).toEqual([0]);
  });

  it('the main tile dragged onto another: that stream becomes main', async () => {
    await dropTile(0, 1);
    expect(channels()).toEqual(['b', 'a', 'c', null]);
    expect(layoutStore.getState().mainSlot).toBe(0);
  });

  it('in the equal grid it only swaps', async () => {
    layoutStore.setState({ mainSlot: null });
    await dropTile(0, 2);
    expect(channels()).toEqual(['c', 'b', 'a', null]);
    expect(layoutStore.getState().mainSlot).toBeNull();
  });
});
