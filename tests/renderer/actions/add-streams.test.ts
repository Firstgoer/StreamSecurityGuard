/**
 * @jest-environment jsdom
 */
import { mockElectronAPI } from '../../__mocks__/window-electron-api';
import { audioStore } from '../../../src/renderer/store/audio-store';
import { layoutStore } from '../../../src/renderer/store/layout-store';
import { streamsStore } from '../../../src/renderer/store/streams-store';
import { uiStore } from '../../../src/renderer/store/ui-store';
import { addChannels, addTiles, channelsOnScreen, freeTiles, tilesLeft } from '../../../src/renderer/actions/add-streams';
import { computeLayout, toBoundsMap } from '../../../src/renderer/layout/compute-layout';
import { MAX_SLOTS } from '../../../src/shared/types';

function slot(channel: string | null) {
  return {
    channel, quality: 'best' as const, volume: 1, delay: null,
    status: channel ? 'playing' as const : 'empty' as const, availableQualities: null,
  };
}

beforeEach(() => {
  (window as any).electronAPI = mockElectronAPI; // eslint-disable-line @typescript-eslint/no-explicit-any
  jest.clearAllMocks();
  mockElectronAPI.setSlotCount.mockResolvedValue(undefined);
  layoutStore.setState({ slotCount: 4, mainSlot: 1, windowWidth: 1280, windowHeight: 720 });
  streamsStore.setState({ slots: [slot(null), slot('b'), slot(null), slot(null)] });
  audioStore.setState({ mode: 'multi', mainSlot: 1, audioSlot: 1, unmutedSlots: new Set([1]), singleMuted: false });
  uiStore.setState({ chatOpen: true, saveQualityState: true, streamQualities: { y: '720p60' }, defaultQuality: 'best' });
});

describe('freeTiles / channelsOnScreen', () => {
  it('lists empty tiles, the preferred one first when it is empty', () => {
    expect(freeTiles(null)).toEqual([0, 2, 3]);
    expect(freeTiles(2)).toEqual([2, 0, 3]);
    expect(freeTiles(1)).toEqual([0, 2, 3]); // not empty: ignored
    expect(channelsOnScreen()).toEqual(new Set(['b']));
  });
});

describe('addChannels', () => {
  it('fills the preferred tile first, muted, with remembered quality, and skips what does not fit', () => {
    const added = addChannels(['x', 'y', 'z', 'w'], 3);
    expect(added).toBe(3);
    expect(mockElectronAPI.addStream.mock.calls).toEqual([[3, 'x', 'best'], [0, 'y', '720p60'], [2, 'z', 'best']]);
    expect(streamsStore.getState().slots.map(s => s.channel)).toEqual(['y', 'b', 'z', 'x']);
    expect(audioStore.getState().unmutedSlots).toEqual(new Set([1]));
    expect(layoutStore.getState().mainSlot).toBe(1);
  });
});

describe('addChannels volume', () => {
  it('starts each channel at its remembered volume (1 without one), still muted', () => {
    uiStore.setState({ channelVolumes: { x: 0.3 } });
    addChannels(['X', 'y'], 0);
    const s = streamsStore.getState().slots;
    expect(s[0]).toMatchObject({ channel: 'X', volume: 0.3 });
    expect(s[2]).toMatchObject({ channel: 'y', volume: 1 });
    expect(audioStore.getState().unmutedSlots).toEqual(new Set([1]));
  });
});

describe('addTiles', () => {
  it('grows the tile count in the documented order and keeps main and streams', async () => {
    let storesAtIpc: [number, number] | null = null;
    mockElectronAPI.setSlotCount.mockImplementation(async () => {
      storesAtIpc = [layoutStore.getState().slotCount, streamsStore.getState().slots.length];
    });

    await addTiles(2);

    const expected = toBoundsMap(computeLayout({ slotCount: 6, mainSlot: 1, windowWidth: 1280, windowHeight: 720, chatOpen: true }));
    expect(mockElectronAPI.setSlotCount).toHaveBeenCalledWith(expected, []);
    expect(storesAtIpc).toEqual([4, 4]);
    expect(layoutStore.getState().slotCount).toBe(6);
    expect(layoutStore.getState().mainSlot).toBe(1);
    expect(streamsStore.getState().slots.map(s => s.channel)).toEqual([null, 'b', null, null, null, null]);
  });

  it('never goes past MAX_SLOTS and does nothing when already there', async () => {
    layoutStore.setState({ slotCount: MAX_SLOTS - 1, mainSlot: null });
    expect(tilesLeft()).toBe(1);
    await addTiles(5);
    expect(layoutStore.getState().slotCount).toBe(MAX_SLOTS);
    mockElectronAPI.setSlotCount.mockClear();
    await addTiles(1);
    expect(mockElectronAPI.setSlotCount).not.toHaveBeenCalled();
  });

  it('lays out without the chat column when the main tile has no stream', async () => {
    layoutStore.setState({ mainSlot: 0 });
    await addTiles(1);
    const expected = toBoundsMap(computeLayout({ slotCount: 5, mainSlot: 0, windowWidth: 1280, windowHeight: 720, chatOpen: false }));
    expect(mockElectronAPI.setSlotCount).toHaveBeenCalledWith(expected, []);
  });
});
