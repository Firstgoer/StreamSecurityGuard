/**
 * @jest-environment jsdom
 */
import { mockElectronAPI } from '../../__mocks__/window-electron-api';
import { audioStore } from '../../../src/renderer/store/audio-store';
import { streamsStore } from '../../../src/renderer/store/streams-store';
import { endSolo, playerMuted, startSolo, swapSolo, syncAllMutes, toggleMute } from '../../../src/renderer/actions/audio';
import { gestureStore } from '../../../src/renderer/store/gesture-store';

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
    // The old source fades out while the new one fades in.
    expect(mockElectronAPI.setMute.mock.calls).toEqual([[0, true, true], [1, true, true], [2, false, true]]);
  });
});

describe('hold S: solo', () => {
  const playing = (channel: string) => ({ ...emptySlot(), channel, status: 'playing' as const });

  beforeEach(() => {
    gestureStore.setState({ soloSlot: null });
    streamsStore.setState({ slots: [playing('a'), playing('b'), emptySlot()] });
  });

  it('plays only that tile, then puts back exactly what the audio store says (multi)', () => {
    audioStore.setState({ unmutedSlots: new Set([0, 2]) });
    expect(startSolo(1)).toBe(true);
    expect(mockElectronAPI.setMute.mock.calls).toEqual([[0, true], [1, false], [2, true]]);
    expect(playerMuted(1)).toBe(false);
    // Nothing temporary lands in the store (so nothing is saved).
    expect([...audioStore.getState().unmutedSlots]).toEqual([0, 2]);
    mockElectronAPI.setMute.mockClear();
    endSolo();
    expect(mockElectronAPI.setMute.mock.calls).toEqual([[0, false], [1, true], [2, false]]);
    expect(gestureStore.getState().soloSlot).toBeNull();
  });

  it('single mode: back to the audio source on release', () => {
    audioStore.setState({ mode: 'single', audioSlot: 0, singleMuted: false });
    startSolo(1);
    mockElectronAPI.setMute.mockClear();
    endSolo();
    expect(mockElectronAPI.setMute.mock.calls).toEqual([[0, false], [1, true], [2, true]]);
  });

  it('needs a stream, one solo at a time; release without one does nothing', () => {
    expect(startSolo(2)).toBe(false);
    expect(startSolo(0)).toBe(true);
    expect(startSolo(1)).toBe(false);
    endSolo();
    mockElectronAPI.setMute.mockClear();
    endSolo();
    expect(mockElectronAPI.setMute).not.toHaveBeenCalled();
  });

  it('mute changes while held are stored and heard on release only', () => {
    startSolo(0);
    mockElectronAPI.setMute.mockClear();
    toggleMute(1);
    expect(mockElectronAPI.setMute).not.toHaveBeenCalled();
    audioStore.setState({ mode: 'single', audioSlot: 0, singleMuted: false });
    toggleMute(0);
    toggleMute(1);
    expect(mockElectronAPI.setMute).not.toHaveBeenCalled();
    expect(audioStore.getState().audioSlot).toBe(1);
    endSolo();
    expect(mockElectronAPI.setMute.mock.calls).toEqual([[0, true], [1, false], [2, true]]);
  });

  it('the solo follows its stream through a swap', () => {
    swapSolo(0, 1);
    expect(gestureStore.getState().soloSlot).toBeNull();
    startSolo(0);
    swapSolo(0, 1);
    expect(gestureStore.getState().soloSlot).toBe(1);
    endSolo();
  });
});
