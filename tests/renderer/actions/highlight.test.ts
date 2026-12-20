/**
 * @jest-environment jsdom
 */
import { highlightTiles, HIGHLIGHT_MS } from '../../../src/renderer/actions/highlight';
import { uiStore } from '../../../src/renderer/store/ui-store';
import { streamsStore } from '../../../src/renderer/store/streams-store';

describe('highlightTiles', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    streamsStore.getState().setSlotCount(4);
    streamsStore.getState().setChannel(0, 'a', 'best');
    streamsStore.getState().setChannel(1, 'b', 'best');
    streamsStore.getState().setChannel(2, 'c', 'best');
    streamsStore.getState().setStatus(0, 'playing');
    streamsStore.getState().setStatus(1, 'offline');
    streamsStore.getState().setStatus(2, 'offline');
    uiStore.setState({ highlightSlots: [] });
    document.body.innerHTML = [0, 1, 2, 3].map(i => `<div tabindex="0" data-slot-index="${i}"></div>`).join('');
  });
  afterEach(() => jest.useRealTimers());

  test('focuses the first matching tile and outlines all of them for a moment', () => {
    highlightTiles(['offline']);
    expect(document.activeElement).toBe(document.querySelector('[data-slot-index="1"]'));
    expect(uiStore.getState().highlightSlots).toEqual([1, 2]);
    jest.advanceTimersByTime(HIGHLIGHT_MS - 1);
    expect(uiStore.getState().highlightSlots).toEqual([1, 2]);
    jest.advanceTimersByTime(1);
    expect(uiStore.getState().highlightSlots).toEqual([]);
  });

  test('a second click restarts the timer', () => {
    highlightTiles(['offline']);
    jest.advanceTimersByTime(HIGHLIGHT_MS - 500);
    highlightTiles(['offline']);
    jest.advanceTimersByTime(HIGHLIGHT_MS - 1);
    expect(uiStore.getState().highlightSlots).toEqual([1, 2]);
    jest.advanceTimersByTime(1);
    expect(uiStore.getState().highlightSlots).toEqual([]);
  });

  test('nothing happens without a matching tile, or without its element', () => {
    highlightTiles(['error']);
    expect(uiStore.getState().highlightSlots).toEqual([]);
    document.body.innerHTML = '';
    highlightTiles(['offline']);
    expect(uiStore.getState().highlightSlots).toEqual([1, 2]);
  });
});
