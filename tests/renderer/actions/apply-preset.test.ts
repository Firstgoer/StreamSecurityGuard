/**
 * @jest-environment jsdom
 */
import { mockElectronAPI } from '../../__mocks__/window-electron-api';
import { audioStore } from '../../../src/renderer/store/audio-store';
import { layoutStore } from '../../../src/renderer/store/layout-store';
import { streamsStore } from '../../../src/renderer/store/streams-store';
import { uiStore } from '../../../src/renderer/store/ui-store';
import { applySlotsAndStreams } from '../../../src/renderer/actions/apply-preset';
import { computeLayout, toBoundsMap } from '../../../src/renderer/layout/compute-layout';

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
  streamsStore.setState({ slots: [slot('a'), slot('b'), slot(null), slot('d')] });
  audioStore.setState({ mode: 'multi', mainSlot: 0, audioSlot: 0, unmutedSlots: new Set([0, 1]), singleMuted: false });
  uiStore.setState({ chatOpen: true, saveQualityState: true, streamQualities: { x: '720p60' }, defaultQuality: 'best' });
});

describe('applySlotsAndStreams', () => {
  it('sends the new bounds and removed slots first, then updates both stores and clears main', async () => {
    let storesAtIpc: [number, number] | null = null;
    mockElectronAPI.setSlotCount.mockImplementation(async () => {
      storesAtIpc = [layoutStore.getState().slotCount, streamsStore.getState().slots.length];
    });

    await applySlotsAndStreams(2, ['x', 'y']);

    // Chat is open but no main slot remains, so the layout must not reserve the chat width.
    const expected = toBoundsMap(computeLayout({ slotCount: 2, mainSlot: null, windowWidth: 1280, windowHeight: 720, chatOpen: false }));
    expect(mockElectronAPI.setSlotCount).toHaveBeenCalledWith(expected, [2, 3]);
    expect(storesAtIpc).toEqual([4, 4]);
    expect(layoutStore.getState().slotCount).toBe(2);
    expect(layoutStore.getState().mainSlot).toBeNull();
    expect(streamsStore.getState().slots.map(s => s.channel)).toEqual(['x', 'y']);
  });

  it('starts each stream with its saved quality and muted', async () => {
    await applySlotsAndStreams(2, ['x', 'y']);
    expect(mockElectronAPI.addStream).toHaveBeenCalledWith(0, 'x', '720p60');
    expect(mockElectronAPI.addStream).toHaveBeenCalledWith(1, 'y', 'best');
    expect(audioStore.getState().unmutedSlots.has(0)).toBe(false);
    expect(audioStore.getState().unmutedSlots.has(1)).toBe(false);
  });

  it('stops streams in slots the preset leaves empty, and leaves empty slots alone', async () => {
    await applySlotsAndStreams(4, ['x']);
    expect(streamsStore.getState().slots.map(s => s.channel)).toEqual(['x', null, null, null]);
    expect(mockElectronAPI.removeStream.mock.calls).toEqual([[1], [3]]);
    expect(mockElectronAPI.setSlotCount).toHaveBeenCalledWith(expect.any(Object), []);
  });

  it('starts each preset stream at its channel\'s remembered volume, muted', async () => {
    uiStore.setState({ channelVolumes: { x: 0.25 } });
    await applySlotsAndStreams(2, ['x', 'y']);
    const s = streamsStore.getState().slots;
    expect(s[0]).toMatchObject({ channel: 'x', volume: 0.25 });
    expect(s[1]).toMatchObject({ channel: 'y', volume: 1 });
    expect(audioStore.getState().isSlotMuted(0)).toBe(true);
    expect(audioStore.getState().isSlotMuted(1)).toBe(true);
  });
});
