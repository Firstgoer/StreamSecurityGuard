/**
 * @jest-environment jsdom
 */
import { mockElectronAPI } from '../../__mocks__/window-electron-api';
import { streamsStore } from '../../../src/renderer/store/streams-store';
import { uiStore } from '../../../src/renderer/store/ui-store';
import {
  CHANNEL_VOLUME_SAVE_DELAY, flushChannelVolumes, forgetChannelVolumes, rememberChannelVolume,
} from '../../../src/renderer/actions/channel-volume';
import { changeVolume, setTileVolume } from '../../../src/renderer/actions/tiles';
import type { StreamSlotState } from '../../../src/shared/types';

function slot(channel: string | null, volume = 1): StreamSlotState {
  return { channel, quality: 'best', volume, delay: null, status: channel ? 'playing' : 'empty', availableQualities: null };
}

beforeEach(() => {
  jest.useFakeTimers();
  (window as any).electronAPI = mockElectronAPI; // eslint-disable-line @typescript-eslint/no-explicit-any
  flushChannelVolumes();
  jest.clearAllMocks();
  mockElectronAPI.clearChannelVolumes.mockResolvedValue(undefined);
  uiStore.setState({ channelVolumes: {} });
  streamsStore.setState({ slots: [slot('Alpha', 0.5), slot(null), slot('beta')] });
});

afterEach(() => {
  jest.useRealTimers();
});

describe('saving a channel volume', () => {
  it('a slider drag writes once, after the value settles, with the last value', () => {
    for (const v of [0.6, 0.62, 0.65, 0.7]) {
      setTileVolume(0, v);
      jest.advanceTimersByTime(100);
    }
    expect(mockElectronAPI.setChannelVolume).not.toHaveBeenCalled();
    // uiStore has it at once, so the next start of the channel already uses it.
    expect(uiStore.getState().channelVolumes).toEqual({ alpha: 0.7 });
    jest.advanceTimersByTime(CHANNEL_VOLUME_SAVE_DELAY);
    expect(mockElectronAPI.setChannelVolume).toHaveBeenCalledTimes(1);
    expect(mockElectronAPI.setChannelVolume).toHaveBeenCalledWith('alpha', 0.7);
  });

  it('+ / − keys save the tile channel too; several channels are written together', () => {
    changeVolume(0, 0.1);
    changeVolume(2, -0.3);
    jest.advanceTimersByTime(CHANNEL_VOLUME_SAVE_DELAY);
    expect(mockElectronAPI.setChannelVolume.mock.calls).toEqual([['alpha', 0.6], ['beta', 0.7]]);
  });

  it('an empty tile saves nothing', () => {
    setTileVolume(1, 0.3);
    jest.advanceTimersByTime(CHANNEL_VOLUME_SAVE_DELAY);
    expect(mockElectronAPI.setChannelVolume).not.toHaveBeenCalled();
    expect(uiStore.getState().channelVolumes).toEqual({});
  });

  it('flushChannelVolumes writes pending volumes at once (window close), then nothing more', () => {
    rememberChannelVolume('Gamma', 0.2);
    flushChannelVolumes();
    expect(mockElectronAPI.setChannelVolume).toHaveBeenCalledWith('gamma', 0.2);
    jest.advanceTimersByTime(CHANNEL_VOLUME_SAVE_DELAY);
    expect(mockElectronAPI.setChannelVolume).toHaveBeenCalledTimes(1);
    flushChannelVolumes();
    expect(mockElectronAPI.setChannelVolume).toHaveBeenCalledTimes(1);
  });

  it('forgetChannelVolumes drops pending writes and clears main and uiStore', async () => {
    setTileVolume(0, 0.3);
    await forgetChannelVolumes();
    jest.advanceTimersByTime(CHANNEL_VOLUME_SAVE_DELAY);
    expect(mockElectronAPI.setChannelVolume).not.toHaveBeenCalled();
    expect(mockElectronAPI.clearChannelVolumes).toHaveBeenCalledTimes(1);
    expect(uiStore.getState().channelVolumes).toEqual({});
    // The playing stream keeps its volume.
    expect(streamsStore.getState().slots[0].volume).toBe(0.3);
  });

  it('forgetChannelVolumes with nothing pending still clears', async () => {
    uiStore.setState({ channelVolumes: { a: 0.1 } });
    await forgetChannelVolumes();
    expect(uiStore.getState().channelVolumes).toEqual({});
  });
});
