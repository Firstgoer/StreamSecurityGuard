/**
 * @jest-environment jsdom
 */
import { mockElectronAPI } from '../../__mocks__/window-electron-api';
import { audioStore } from '../../../src/renderer/store/audio-store';
import { streamsStore } from '../../../src/renderer/store/streams-store';
import { syncAllMutes, toggleMute } from '../../../src/renderer/actions/audio';

function emptySlot() {
  return { channel: null, quality: 'best' as const, volume: 1, delay: null, status: 'empty' as const, availableQualities: null };
}

beforeEach(() => {
  (window as any).electronAPI = mockElectronAPI; // eslint-disable-line @typescript-eslint/no-explicit-any
  jest.clearAllMocks();
  streamsStore.setState({ slots: [emptySlot(), emptySlot(), emptySlot()] });
  audioStore.setState({ mode: 'multi', mainSlot: 0, audioSlot: 0, unmutedSlots: new Set([0]), singleMuted: false });
});

describe('syncAllMutes', () => {
  it('pushes every slot\'s mute state', () => {
    audioStore.setState({ unmutedSlots: new Set([0, 2]) });
    syncAllMutes();
    expect(mockElectronAPI.setMute.mock.calls).toEqual([[0, false], [1, true], [2, false]]);
  });
});

describe('toggleMute', () => {
  it('multi mode: flips only that slot', () => {
    toggleMute(1);
    expect(audioStore.getState().unmutedSlots.has(1)).toBe(true);
    expect(mockElectronAPI.setMute.mock.calls).toEqual([[1, false]]);

    toggleMute(1);
    expect(audioStore.getState().unmutedSlots.has(1)).toBe(false);
    expect(mockElectronAPI.setMute).toHaveBeenLastCalledWith(1, true);
  });

  it('single mode, audio source: toggles its mute', () => {
    audioStore.setState({ mode: 'single', audioSlot: 1 });
    toggleMute(1);
    expect(audioStore.getState().singleMuted).toBe(true);
    expect(mockElectronAPI.setMute.mock.calls).toEqual([[1, true]]);

    toggleMute(1);
    expect(audioStore.getState().singleMuted).toBe(false);
    expect(mockElectronAPI.setMute).toHaveBeenLastCalledWith(1, false);
  });

  it('single mode, other slot: becomes the audio source, all others muted', () => {
    audioStore.setState({ mode: 'single', audioSlot: 0, singleMuted: true });
    toggleMute(2);
    expect(audioStore.getState().audioSlot).toBe(2);
    expect(audioStore.getState().singleMuted).toBe(false);
    expect(mockElectronAPI.setMute.mock.calls).toEqual([[0, true], [1, true], [2, false]]);
  });
});
