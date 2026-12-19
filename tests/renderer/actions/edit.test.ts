/**
 * @jest-environment jsdom
 */
import { mockElectronAPI } from '../../__mocks__/window-electron-api';
import { streamsStore } from '../../../src/renderer/store/streams-store';
import { audioStore } from '../../../src/renderer/store/audio-store';
import { layoutStore } from '../../../src/renderer/store/layout-store';
import { statsStore } from '../../../src/renderer/store/stats-store';
import { uiStore } from '../../../src/renderer/store/ui-store';
import {
  emptyTileToRemove, moveTile, removeOneTile, replaceTileChannel, setTileCount, swapTiles,
} from '../../../src/renderer/actions/edit';
import type { StreamSlotState, StreamStats } from '../../../src/shared/types';

function slot(channel: string | null, extra: Partial<StreamSlotState> = {}): StreamSlotState {
  return { channel, quality: 'best', volume: 1, delay: null, status: channel ? 'playing' : 'empty', availableQualities: null, ...extra };
}
const channels = () => streamsStore.getState().slots.map(s => s.channel);
const stats = (fps: number) => ({ fps } as unknown as StreamStats);

beforeEach(() => {
  (window as any).electronAPI = mockElectronAPI;
  jest.clearAllMocks();
  mockElectronAPI.swapStreams.mockResolvedValue(undefined);
  mockElectronAPI.setSlotCount.mockResolvedValue(undefined);
  mockElectronAPI.addStream.mockResolvedValue(undefined);
  streamsStore.setState({ slots: [slot('a', { volume: 0.5 }), slot('b', { status: 'paused', retryAt: 99 }), slot(null), slot('d')] });
  audioStore.setState({ mode: 'multi', mainSlot: 0, audioSlot: 0, unmutedSlots: new Set([0]), singleMuted: false });
  layoutStore.setState({ slotCount: 4, mainSlot: 0, windowWidth: 1280, windowHeight: 720 });
  statsStore.setState({ stats: { 0: stats(60) } });
  uiStore.setState({ chatOpen: false, saveQualityState: true, streamQualities: { zed: '720p60' }, defaultQuality: 'best' });
});

describe('swapTiles', () => {
  it('asks main first, then moves every per-tile state with the stream', async () => {
    let storesAtIpc: (string | null)[] = [];
    mockElectronAPI.swapStreams.mockImplementation(async () => { storesAtIpc = channels(); });
    await swapTiles(0, 1);
    expect(mockElectronAPI.swapStreams).toHaveBeenCalledWith(0, 1);
    expect(storesAtIpc).toEqual(['a', 'b', null, 'd']);
    const s = streamsStore.getState().slots;
    expect(s[0]).toMatchObject({ channel: 'b', status: 'paused', retryAt: 99 });
    expect(s[1]).toMatchObject({ channel: 'a', volume: 0.5 });
    // The main tile is still stream a, and it is still the one you hear.
    expect(layoutStore.getState().mainSlot).toBe(1);
    expect(audioStore.getState()).toMatchObject({ mainSlot: 1, audioSlot: 1 });
    expect([...audioStore.getState().unmutedSlots]).toEqual([1]);
    expect(statsStore.getState().stats).toEqual({ 1: stats(60) });
  });

  it('starts, stops or refreshes no stream', async () => {
    await swapTiles(1, 3);
    expect(mockElectronAPI.addStream).not.toHaveBeenCalled();
    expect(mockElectronAPI.refreshStream).not.toHaveBeenCalled();
    expect(mockElectronAPI.removeStream).not.toHaveBeenCalled();
    expect(channels()).toEqual(['a', 'd', null, 'b']);
    expect(layoutStore.getState().mainSlot).toBe(0);
  });

  it('keeps no main tile as none', async () => {
    layoutStore.setState({ mainSlot: null });
    await swapTiles(0, 1);
    expect(layoutStore.getState().mainSlot).toBeNull();
  });

  it('ignores a swap with itself or outside the tiles', async () => {
    await swapTiles(1, 1);
    await swapTiles(-1, 0);
    await swapTiles(0, 4);
    expect(mockElectronAPI.swapStreams).not.toHaveBeenCalled();
  });
});

describe('moveTile', () => {
  it('moves a stream down, shifting the tiles between up', async () => {
    await moveTile(0, 3);
    expect(channels()).toEqual(['b', null, 'd', 'a']);
    expect(mockElectronAPI.swapStreams.mock.calls).toEqual([[0, 1], [1, 2], [2, 3]]);
  });

  it('moves a stream up', async () => {
    await moveTile(3, 1);
    expect(channels()).toEqual(['a', 'd', 'b', null]);
  });
});

describe('replaceTileChannel', () => {
  it('replaces only that tile, at the new channel\'s saved quality', async () => {
    expect(await replaceTileChannel(1, '  https://www.twitch.tv/Zed  ')).toBe(true);
    expect(mockElectronAPI.addStream).toHaveBeenCalledTimes(1);
    expect(mockElectronAPI.addStream).toHaveBeenCalledWith(1, 'zed', '720p60');
    expect(streamsStore.getState().slots[1]).toMatchObject({ channel: 'zed', quality: '720p60', status: 'loading' });
    expect(channels()).toEqual(['a', 'zed', null, 'd']);
  });

  it('starts the new channel at its remembered volume; mute is untouched', async () => {
    uiStore.setState({ channelVolumes: { zed: 0.35 } });
    const mutedBefore = audioStore.getState().isSlotMuted(1);
    await replaceTileChannel(1, 'zed');
    expect(streamsStore.getState().slots[1].volume).toBe(0.35);
    expect(audioStore.getState().isSlotMuted(1)).toBe(mutedBefore);
    uiStore.setState({ channelVolumes: {} });
    await replaceTileChannel(0, 'other');
    expect(streamsStore.getState().slots[0].volume).toBe(1);
  });

  it('does nothing for an unchanged or empty name', async () => {
    expect(await replaceTileChannel(0, ' A ')).toBe(false);
    expect(await replaceTileChannel(0, '   ')).toBe(false);
    expect(await replaceTileChannel(9, 'zed')).toBe(false);
    expect(mockElectronAPI.addStream).not.toHaveBeenCalled();
  });
});

describe('setTileCount', () => {
  it('clamps to 1..MAX_SLOTS and does nothing when unchanged', async () => {
    await setTileCount(4);
    expect(mockElectronAPI.setSlotCount).not.toHaveBeenCalled();
    layoutStore.setState({ slotCount: 1 });
    streamsStore.setState({ slots: [slot('a')] });
    await setTileCount(0);
    expect(mockElectronAPI.setSlotCount).not.toHaveBeenCalled();
  });
});

describe('removeOneTile', () => {
  it('removes the last empty tile; the streams after it move up without restarting', async () => {
    await removeOneTile();
    expect(channels()).toEqual(['a', 'b', 'd']);
    expect(mockElectronAPI.swapStreams.mock.calls).toEqual([[2, 3]]);
    expect(mockElectronAPI.setSlotCount).toHaveBeenCalledWith(expect.any(Object), [3]);
    expect(mockElectronAPI.addStream).not.toHaveBeenCalled();
    expect(layoutStore.getState().slotCount).toBe(3);
  });

  it('removes a last tile that is empty without swapping', async () => {
    streamsStore.setState({ slots: [slot(null), slot('b'), slot(null)] });
    layoutStore.setState({ slotCount: 3 });
    expect(emptyTileToRemove()).toBe(2);
    await removeOneTile();
    expect(mockElectronAPI.swapStreams).not.toHaveBeenCalled();
    expect(channels()).toEqual([null, 'b']);
  });

  it('leaves a full grid alone unless the user confirmed stopping the last stream', async () => {
    streamsStore.setState({ slots: [slot('a'), slot('b')] });
    layoutStore.setState({ slotCount: 2, mainSlot: 1 });
    expect(emptyTileToRemove()).toBeNull();
    await removeOneTile();
    expect(mockElectronAPI.setSlotCount).not.toHaveBeenCalled();
    await removeOneTile(true);
    expect(mockElectronAPI.setSlotCount).toHaveBeenCalledWith(expect.any(Object), [1]);
    expect(channels()).toEqual(['a']);
    expect(layoutStore.getState().mainSlot).toBeNull();
  });

  it('never goes below one tile', async () => {
    streamsStore.setState({ slots: [slot(null)] });
    layoutStore.setState({ slotCount: 1 });
    await removeOneTile(true);
    expect(mockElectronAPI.setSlotCount).not.toHaveBeenCalled();
  });
});
