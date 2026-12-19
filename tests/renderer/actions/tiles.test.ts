/**
 * @jest-environment jsdom
 */
import { mockElectronAPI } from '../../__mocks__/window-electron-api';
import { streamsStore } from '../../../src/renderer/store/streams-store';
import { audioStore } from '../../../src/renderer/store/audio-store';
import { layoutStore } from '../../../src/renderer/store/layout-store';
import { uiStore } from '../../../src/renderer/store/ui-store';
import {
  addTarget, changeVolume, chatTarget, endQuickLook, quickLook, refreshTile, setTileVolume, togglePause,
} from '../../../src/renderer/actions/tiles';
import type { StreamSlotState } from '../../../src/shared/types';

function slot(channel: string | null, status: StreamSlotState['status'] = channel ? 'playing' : 'empty'): StreamSlotState {
  return { channel, quality: 'best', volume: 1, delay: null, status, availableQualities: null };
}

beforeEach(() => {
  (window as any).electronAPI = mockElectronAPI;
  jest.clearAllMocks();
  streamsStore.setState({ slots: [slot('a'), slot(null), slot('c', 'loading'), slot(null)] });
  audioStore.setState({ mode: 'multi', mainSlot: 0, audioSlot: 0, unmutedSlots: new Set(), singleMuted: false });
  layoutStore.setState({ slotCount: 4, mainSlot: null, windowWidth: 1280, windowHeight: 720 });
  uiStore.setState({ magnifiedSlot: null });
});

describe('tile actions', () => {
  it('togglePause leaves empty, loading and out-of-range tiles alone', () => {
    togglePause(1);
    togglePause(2);
    togglePause(9);
    expect(mockElectronAPI.setPaused).not.toHaveBeenCalled();
  });

  it('refreshTile and changeVolume skip empty tiles', () => {
    refreshTile(1);
    changeVolume(3, 0.1);
    expect(mockElectronAPI.refreshStream).not.toHaveBeenCalled();
    expect(mockElectronAPI.setVolume).not.toHaveBeenCalled();
  });

  it('setTileVolume clamps to 0–1', () => {
    setTileVolume(0, 1.4);
    expect(streamsStore.getState().slots[0].volume).toBe(1);
    setTileVolume(0, -0.2);
    expect(mockElectronAPI.setVolume).toHaveBeenLastCalledWith(0, 0);
  });

  it('quickLook needs a stream and no quick look already showing; endQuickLook without one does nothing', () => {
    quickLook(1);
    expect(mockElectronAPI.magnifySlot).not.toHaveBeenCalled();
    uiStore.setState({ magnifiedSlot: 2 });
    quickLook(0);
    expect(mockElectronAPI.magnifySlot).not.toHaveBeenCalled();
    uiStore.setState({ magnifiedSlot: null });
    endQuickLook();
    expect(mockElectronAPI.demagnifySlot).not.toHaveBeenCalled();
  });

  it('addTarget: the focused empty tile, else the first empty, else null', () => {
    expect(addTarget(3)).toBe(3);
    expect(addTarget(0)).toBe(1);
    expect(addTarget(null)).toBe(1);
    expect(addTarget(42)).toBe(1);
    streamsStore.setState({ slots: [slot('a')] });
    expect(addTarget(null)).toBeNull();
  });

  it('chatTarget: focused stream, audio source, first playing; skips empty choices', () => {
    expect(chatTarget(2)).toBe(2);
    // Focused tile is empty; nobody is heard in multi mode: first playing tile.
    expect(chatTarget(1)).toBe(0);
    audioStore.setState({ unmutedSlots: new Set([2]) });
    expect(chatTarget(null)).toBe(2);
    audioStore.setState({ mode: 'single', audioSlot: 1 });
    expect(chatTarget(null)).toBe(0); // audio source is an empty tile
    streamsStore.setState({ slots: [slot(null), slot('b', 'offline')] });
    audioStore.setState({ audioSlot: 0 });
    expect(chatTarget(null)).toBeNull();
  });
});
