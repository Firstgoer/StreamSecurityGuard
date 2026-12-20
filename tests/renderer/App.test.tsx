/**
 * @jest-environment jsdom
 */
import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { mockElectronAPI } from '../__mocks__/window-electron-api';
import { uiStore } from '../../src/renderer/store/ui-store';
import { layoutStore } from '../../src/renderer/store/layout-store';
import { streamsStore } from '../../src/renderer/store/streams-store';
import { gestureStore } from '../../src/renderer/store/gesture-store';
import { audioStore } from '../../src/renderer/store/audio-store';
import { CHAT_PANEL_WIDTH, StreamErrorReason, StreamStats } from '../../src/shared/types';
import { statsStore } from '../../src/renderer/store/stats-store';
import { setTileVolume, tileElement } from '../../src/renderer/actions/tiles';

// Mock heavy child components so App renders without needing their full dependencies.
// Tests that need the real tile overlays (magnify) set mockUseRealStreamSlot = true.
let mockUseRealStreamSlot = false;
jest.mock('../../src/renderer/components/StreamSlot', () => {
  const RealStreamSlot = jest.requireActual('../../src/renderer/components/StreamSlot').default;
  return {
    __esModule: true,
    default: (props: { slotIndex: number }) => (mockUseRealStreamSlot
      ? <RealStreamSlot {...props} />
      : <div data-testid={`stream-slot-${props.slotIndex}`} />),
  };
});
jest.mock('../../src/renderer/components/TopBar', () => ({
  __esModule: true,
  default: () => <div data-testid="top-bar" />,
}));
jest.mock('../../src/renderer/components/EditMode', () => ({
  __esModule: true,
  default: () => <div data-testid="edit-mode" />,
}));
jest.mock('../../src/renderer/components/SettingsPanel', () => ({
  __esModule: true,
  default: () => <div data-testid="settings-panel" />,
}));
jest.mock('../../src/renderer/components/HelpOverlay', () => ({
  __esModule: true,
  default: () => <div data-testid="help-overlay" />,
}));

import App from '../../src/renderer/App';

function emptySlot(_index: number) {
  return {
    channel: null,
    quality: 'best' as const,
    volume: 1,
    delay: null,
    status: 'empty' as const,
    availableQualities: null,
  };
}

beforeEach(() => {
  (window as any).electronAPI = mockElectronAPI;
  jest.clearAllMocks();
  mockUseRealStreamSlot = false;

  // Default resolved values so effects don't throw
  mockElectronAPI.getAuth.mockResolvedValue(null);
  mockElectronAPI.getAppInfo.mockResolvedValue({ appVersion: '', streamlinkStatus: null, updatedTo: null });
  // Return a session with one stream so the first-run Add streams panel does NOT open;
  // keyboard shortcut tests rely on it being closed after render.
  mockElectronAPI.loadSession.mockResolvedValue({
    slotCount: 4,
    streams: ['__test__', null, null, null],
    mainSlot: null,
    audioSlot: 0,
    mutedSlots: [],
    volumes: [1, 1, 1, 1],
    pausedSlots: [],
  });
  mockElectronAPI.addStream.mockResolvedValue(undefined);
  mockElectronAPI.updateBounds.mockResolvedValue(undefined);
  mockElectronAPI.chatUpdate.mockResolvedValue(undefined);
  mockElectronAPI.setModalOpen.mockResolvedValue(undefined);
  mockElectronAPI.setStatsEnabled.mockResolvedValue(undefined);
  mockElectronAPI.setChatPanelOpen.mockResolvedValue(undefined);
  mockElectronAPI.saveSession.mockResolvedValue(undefined);

  // Stub all listener registrations
  mockElectronAPI.onStreamStatus.mockImplementation(() => jest.fn());
  mockElectronAPI.onStreamDelay.mockImplementation(() => jest.fn());
  mockElectronAPI.onStreamStats.mockImplementation(() => jest.fn());
  mockElectronAPI.onAuthChanged.mockImplementation(() => jest.fn());
  mockElectronAPI.onStreamlinkStatus.mockImplementation(() => jest.fn());
  mockElectronAPI.onUpdateAvailable.mockImplementation(() => jest.fn());
  mockElectronAPI.onUpdateReady.mockImplementation(() => jest.fn());
  mockElectronAPI.onUpdateProgress.mockImplementation(() => jest.fn());
  mockElectronAPI.onUpdateFailed.mockImplementation(() => jest.fn());
  mockElectronAPI.onPrefsInit.mockImplementation(() => jest.fn());

  // Reset stores
  uiStore.setState({
    chatOpen: false,
    chatWidth: CHAT_PANEL_WIDTH,
    chatResizing: false,
    highlightSlots: [],
    editMode: false,
    settingsOpen: false,
    helpOpen: false,
    statsOpen: false,
    magnifiedSlot: null,
    addStreams: null,
    qualityPickerSlot: null,
    auth: null,
    presets: [],
    lowLatency: false,
    savePauseState: true,
    saveQualityState: true,
    streamQualities: {},
    channelVolumes: {},
    defaultQuality: 'best',
    locale: 'en',
    streamlinkStatus: null,
    updateInfo: null,
    updateReady: false,
    dismissedUpdates: {},
    installingUpdate: null,
    updatedTo: null,
    appVersion: null,
    hardwareAcceleration: true,
    appliedHardwareAcceleration: true,
  });
  layoutStore.setState({ slotCount: 4, mainSlot: null, windowWidth: 1280, windowHeight: 720 });
  streamsStore.setState({ slots: Array.from({ length: 4 }, (_, i) => emptySlot(i)) });
  audioStore.setState({ mode: 'multi', mainSlot: 0, audioSlot: 0, unmutedSlots: new Set([0]), singleMuted: false });
});

describe('App', () => {
  it('renders without crashing and shows TopBar', async () => {
    await act(async () => { render(<App />); });
    expect(screen.getByTestId('top-bar')).toBeInTheDocument();
  });

  it('renders stream slots for each slot in the store', async () => {
    await act(async () => { render(<App />); });
    expect(screen.getByTestId('stream-slot-0')).toBeInTheDocument();
    expect(screen.getByTestId('stream-slot-3')).toBeInTheDocument();
  });

  it('renders EditMode when editMode is true', async () => {
    uiStore.setState({ editMode: true });
    await act(async () => { render(<App />); });
    expect(screen.getByTestId('edit-mode')).toBeInTheDocument();
  });

  it('does not render EditMode when editMode is false', async () => {
    uiStore.setState({ editMode: false });
    await act(async () => { render(<App />); });
    expect(screen.queryByTestId('edit-mode')).toBeNull();
  });

  it('renders SettingsPanel when settingsOpen is true', async () => {
    uiStore.setState({ settingsOpen: true });
    await act(async () => { render(<App />); });
    expect(screen.getByTestId('settings-panel')).toBeInTheDocument();
  });

  it('renders HelpOverlay when helpOpen is true', async () => {
    uiStore.setState({ helpOpen: true });
    await act(async () => { render(<App />); });
    expect(screen.getByTestId('help-overlay')).toBeInTheDocument();
  });

  it('renders the Add streams panel when it is open', async () => {
    uiStore.setState({ addStreams: { slot: null, tab: 'paste' } });
    await act(async () => { render(<App />); });
    expect(screen.getByRole('dialog', { name: 'Add streams' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Paste list' })).toHaveAttribute('aria-selected', 'true');
  });

  it('does not render HelpOverlay when helpOpen is false', async () => {
    uiStore.setState({ helpOpen: false });
    await act(async () => { render(<App />); });
    expect(screen.queryByTestId('help-overlay')).toBeNull();
  });

  it('shows magnified slot overlay when magnifiedSlot is set and channel exists', async () => {
    await act(async () => { render(<App />); });
    // Set AFTER loadSession resolves to avoid being clobbered by session restore
    act(() => {
      streamsStore.setState({
        slots: [
          { channel: 'xqc', quality: 'best', volume: 1, delay: null, status: 'playing', availableQualities: null, meta: { title: '', category: '', author: 'xQc' } },
          emptySlot(1), emptySlot(2), emptySlot(3),
        ],
      });
      uiStore.setState({ magnifiedSlot: 0 });
    });
    // The display name, like the tile's pill.
    expect(screen.getByText('xQc')).toBeInTheDocument();
  });

  it('hides tile overlays while a slot is magnified and restores them after release', async () => {
    mockUseRealStreamSlot = true;
    await act(async () => { render(<App />); });
    act(() => {
      layoutStore.setState({ slotCount: 4, mainSlot: 0 });
      streamsStore.setState({
        slots: [
          { channel: 'mainch', quality: 'best', volume: 1, delay: null, status: 'playing', availableQualities: null },
          { channel: 'tile1', quality: 'best', volume: 1, delay: null, status: 'playing', availableQualities: null },
          { channel: 'tile2', quality: 'best', volume: 1, delay: null, status: 'playing', availableQualities: null },
          emptySlot(3),
        ],
      });
    });
    expect(screen.getByText('mainch')).toBeInTheDocument();
    expect(screen.getByText('tile2')).toBeInTheDocument();

    act(() => { uiStore.setState({ magnifiedSlot: 1 }); });
    expect(screen.queryByText('mainch')).toBeNull();
    expect(screen.queryByText('tile2')).toBeNull();
    // Only App's label above the magnified view names the magnified channel.
    expect(screen.getAllByText('tile1')).toHaveLength(1);

    act(() => { fireEvent.mouseUp(window, { button: 2 }); });
    expect(uiStore.getState().magnifiedSlot).toBeNull();
    expect(screen.getByText('mainch')).toBeInTheDocument();
    expect(screen.getByText('tile1')).toBeInTheDocument();
    expect(screen.getByText('tile2')).toBeInTheDocument();
  });

  // ---- Keyboard shortcuts ----

  it('pressing "?" key toggles helpOpen', async () => {
    await act(async () => { render(<App />); });
    expect(uiStore.getState().helpOpen).toBe(false);

    act(() => { fireEvent.keyDown(window, { key: '?' }); });
    expect(uiStore.getState().helpOpen).toBe(true);

    act(() => { fireEvent.keyDown(window, { key: '?' }); });
    expect(uiStore.getState().helpOpen).toBe(false);
  });

  it('pressing "E" key enters edit mode when not in edit mode', async () => {
    await act(async () => { render(<App />); });

    act(() => { fireEvent.keyDown(window, { key: 'E' }); });

    expect(mockElectronAPI.enterEditMode).toHaveBeenCalled();
    expect(uiStore.getState().editMode).toBe(true);
  });

  it('pressing "E" key exits edit mode when already in edit mode', async () => {
    uiStore.setState({ editMode: true });
    await act(async () => { render(<App />); });

    act(() => { fireEvent.keyDown(window, { key: 'e' }); });
    expect(mockElectronAPI.exitEditMode).toHaveBeenCalled();
    expect(uiStore.getState().editMode).toBe(false);
  });

  it('pressing Escape exits edit mode', async () => {
    uiStore.setState({ editMode: true });
    await act(async () => { render(<App />); });

    act(() => { fireEvent.keyDown(window, { key: 'Escape' }); });
    expect(mockElectronAPI.exitEditMode).toHaveBeenCalled();
    expect(uiStore.getState().editMode).toBe(false);
  });

  it('other keys stay blocked in edit mode, and E does nothing while help is open over it', async () => {
    uiStore.setState({ editMode: true, helpOpen: true });
    await act(async () => { render(<App />); });

    act(() => { fireEvent.keyDown(window, { key: 'E' }); });
    act(() => { fireEvent.keyDown(window, { key: 'C' }); });
    expect(uiStore.getState().editMode).toBe(true);
    expect(uiStore.getState().chatOpen).toBe(false);
    expect(mockElectronAPI.exitEditMode).not.toHaveBeenCalled();

    // Escape closes help first, edit mode stays.
    act(() => { fireEvent.keyDown(window, { key: 'Escape' }); });
    expect(uiStore.getState().helpOpen).toBe(false);
    expect(uiStore.getState().editMode).toBe(true);

    act(() => { fireEvent.keyDown(window, { key: 'C' }); });
    expect(uiStore.getState().chatOpen).toBe(false);
  });

  it('pressing "C" key toggles chatOpen', async () => {
    await act(async () => { render(<App />); });

    expect(uiStore.getState().chatOpen).toBe(false);
    act(() => { fireEvent.keyDown(window, { key: 'C' }); });
    expect(uiStore.getState().chatOpen).toBe(true);

    act(() => { fireEvent.keyDown(window, { key: 'C' }); });
    expect(uiStore.getState().chatOpen).toBe(false);
  });

  it('pressing "D" key clears main slot', async () => {
    await act(async () => { render(<App />); });
    layoutStore.setState({ mainSlot: 2 }); // set AFTER loadSession resolves

    act(() => { fireEvent.keyDown(window, { key: 'D' }); });
    expect(layoutStore.getState().mainSlot).toBeNull();
  });

  it('pressing "Escape" key closes helpOpen when open', async () => {
    uiStore.setState({ helpOpen: true });
    await act(async () => { render(<App />); });

    act(() => { fireEvent.keyDown(window, { key: 'Escape' }); });
    expect(uiStore.getState().helpOpen).toBe(false);
  });

  it('pressing "Escape" key closes settingsOpen when open (and helpOpen is false)', async () => {
    uiStore.setState({ settingsOpen: true, helpOpen: false });
    await act(async () => { render(<App />); });

    act(() => { fireEvent.keyDown(window, { key: 'Escape' }); });
    expect(uiStore.getState().settingsOpen).toBe(false);
  });

  it('Escape closes only the Add streams panel, not edit mode under it', async () => {
    uiStore.setState({ editMode: true, addStreams: { slot: 1, tab: 'channel' } });
    await act(async () => { render(<App />); });

    act(() => { fireEvent.keyDown(window, { key: 'Escape' }); });
    expect(uiStore.getState().addStreams).toBeNull();
    expect(uiStore.getState().editMode).toBe(true);
    expect(mockElectronAPI.exitEditMode).not.toHaveBeenCalled();
  });

  it('keyboard shortcuts are ignored when target is an INPUT element', async () => {
    await act(async () => { render(<App />); });

    const input = document.createElement('input');
    document.body.appendChild(input);

    act(() => { fireEvent.keyDown(input, { key: '?' }); });
    expect(uiStore.getState().helpOpen).toBe(false);

    document.body.removeChild(input);
  });

  // ---- Window resize ----

  it('window resize event updates layoutStore windowWidth and windowHeight', async () => {
    await act(async () => { render(<App />); });

    act(() => {
      Object.defineProperty(window, 'innerWidth', { value: 1920, configurable: true });
      Object.defineProperty(window, 'innerHeight', { value: 1080, configurable: true });
      fireEvent(window, new Event('resize'));
    });

    await waitFor(() => {
      expect(layoutStore.getState().windowWidth).toBe(1920);
      expect(layoutStore.getState().windowHeight).toBe(1080);
    });
  });

  // ---- IPC listeners wired up ----

  it('registers onStreamStatus listener during mount', async () => {
    await act(async () => { render(<App />); });
    expect(mockElectronAPI.onStreamStatus).toHaveBeenCalled();
  });

  it('pulls the app version and streamlink status on mount (Settings > About)', async () => {
    mockElectronAPI.getAppInfo.mockResolvedValue({ appVersion: '1.2.1', streamlinkStatus: { available: true, version: '7.1.0' }, updatedTo: null });
    await act(async () => { render(<App />); });
    expect(mockElectronAPI.getAppInfo).toHaveBeenCalledTimes(1);
    expect(uiStore.getState().appVersion).toBe('1.2.1');
    expect(uiStore.getState().streamlinkStatus).toEqual({ available: true, version: '7.1.0' });
  });

  it('pulls the version the app was just updated to (Settings > About, top bar)', async () => {
    mockElectronAPI.getAppInfo.mockResolvedValue({ appVersion: '1.2.3', streamlinkStatus: null, updatedTo: '1.2.3' });
    await act(async () => { render(<App />); });
    expect(uiStore.getState().updatedTo).toBe('1.2.3');
  });

  it('"Restart to update" shows the installing card over everything, chat below it, no shortcuts', async () => {
    await act(async () => { render(<App />); });
    expect(screen.queryByTestId('installing-update')).not.toBeInTheDocument();
    act(() => { uiStore.setState({ installingUpdate: '1.3.0' }); });
    expect(screen.getByTestId('installing-update')).toBeInTheDocument();
    expect(screen.getByText('Installing update v1.3.0…')).toBeInTheDocument();
    expect(mockElectronAPI.setModalOpen).toHaveBeenLastCalledWith(true);
    act(() => { fireEvent.keyDown(window, { key: '?' }); });
    expect(uiStore.getState().helpOpen).toBe(false);
  });

  it('an empty pull keeps what the pushes already set', async () => {
    uiStore.setState({ streamlinkStatus: { available: false, checking: true }, appVersion: '1.0.0' });
    await act(async () => { render(<App />); });
    expect(uiStore.getState().streamlinkStatus).toEqual({ available: false, checking: true });
    expect(uiStore.getState().appVersion).toBe('1.0.0');
  });

  it('logs a failed app info pull', async () => {
    const err = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    mockElectronAPI.getAppInfo.mockRejectedValue(new Error('boom'));
    await act(async () => { render(<App />); });
    expect(err).toHaveBeenCalledWith('[app-info] fetch failed:', expect.any(Error));
    err.mockRestore();
  });

  it('registers onPrefsInit listener during mount', async () => {
    await act(async () => { render(<App />); });
    expect(mockElectronAPI.onPrefsInit).toHaveBeenCalled();
  });

  it('registers onStreamlinkStatus listener during mount', async () => {
    await act(async () => { render(<App />); });
    expect(mockElectronAPI.onStreamlinkStatus).toHaveBeenCalled();
  });

  it('unmounting removes every push-event listener and window listener it added', async () => {
    const pushEvents = [
      'onStreamStatus', 'onStreamDelay', 'onStreamStats', 'onStreamRetry', 'onAuthChanged', 'onLoginFailed',
      'onStreamlinkStatus', 'onUpdateAvailable', 'onUpdateReady', 'onUpdateProgress', 'onUpdateFailed', 'onPrefsInit',
    ] as const;
    const unsubscribers = pushEvents.map(name => {
      const unsubscribe = jest.fn();
      mockElectronAPI[name].mockImplementation(() => unsubscribe);
      return unsubscribe;
    });
    const removeSpy = jest.spyOn(window, 'removeEventListener');

    let unmount: () => void = () => {};
    await act(async () => { ({ unmount } = render(<App />)); });
    pushEvents.forEach(name => expect(mockElectronAPI[name]).toHaveBeenCalledTimes(1));
    unsubscribers.forEach(u => expect(u).not.toHaveBeenCalled());

    unmount();
    unsubscribers.forEach(u => expect(u).toHaveBeenCalledTimes(1));
    const removed = removeSpy.mock.calls.map(([type]) => type);
    expect(removed).toEqual(expect.arrayContaining(['mouseup', 'keydown', 'beforeunload', 'resize']));
    removeSpy.mockRestore();
  });

  it('onLoginFailed drops the device code and flags the failure', async () => {
    let failedCb: (() => void) | null = null;
    mockElectronAPI.onLoginFailed.mockImplementation((cb) => { failedCb = cb; return jest.fn(); });
    uiStore.setState({ deviceLogin: { userCode: 'ABCD', verificationUri: 'https://x', expiresIn: 60 }, loginFailed: false });
    await act(async () => { render(<App />); });

    act(() => { failedCb!(); });
    expect(uiStore.getState().deviceLogin).toBeNull();
    expect(uiStore.getState().loginFailed).toBe(true);
  });

  it('onStreamStats stores each slot\'s stats for its tile', async () => {
    let statsCb: ((idx: number, stats: StreamStats) => void) | null = null;
    mockElectronAPI.onStreamStats.mockImplementation((cb) => { statsCb = cb; return jest.fn(); });
    await act(async () => { render(<App />); });

    const stats = { width: 1920, height: 1080, bufferLength: 2, bandwidth: 6000 };
    act(() => { statsCb!(2, stats); });
    expect(statsStore.getState().stats[2]).toEqual(stats);
  });

  it('onStreamStatus "playing" fires setMute and setVolume IPC', async () => {
    let statusCb: ((idx: number, status: string) => void) | null = null;
    mockElectronAPI.onStreamStatus.mockImplementation((cb) => { statusCb = cb; return jest.fn(); });

    await act(async () => { render(<App />); });

    // Set AFTER loadSession resolves to avoid volume being overridden by session restore
    streamsStore.setState({
      slots: [
        { channel: 'xqc', quality: 'best', volume: 0.8, delay: null, status: 'empty', availableQualities: null },
        emptySlot(1), emptySlot(2), emptySlot(3),
      ],
    });

    act(() => { statusCb!(0, 'playing'); });

    await waitFor(() => {
      expect(mockElectronAPI.setMute).toHaveBeenCalledWith(0, expect.any(Boolean));
      expect(mockElectronAPI.setVolume).toHaveBeenCalledWith(0, 0.8);
    });
  });

  it('first run (no session) opens Add streams on the Paste list tab', async () => {
    mockElectronAPI.loadSession.mockResolvedValue(null);

    await act(async () => { render(<App />); });
    await waitFor(() => {
      expect(uiStore.getState().addStreams).toEqual({ slot: null, tab: 'paste' });
    });
  });

  it('loadSession with streams does NOT open Add streams', async () => {
    mockElectronAPI.loadSession.mockResolvedValue({
      slotCount: 2,
      streams: ['streamer1', null],
      mainSlot: 0,
      audioSlot: 0,
      mutedSlots: [],
      volumes: [1, 1],
      pausedSlots: [],
    });
    mockElectronAPI.addStream.mockResolvedValue(undefined);

    await act(async () => { render(<App />); });
    await waitFor(() => {
      expect(uiStore.getState().addStreams).toBeNull();
    });
  });

  it('getAuth returns auth info and populates uiStore', async () => {
    const authInfo = { username: 'user1', avatar: '' };
    mockElectronAPI.getAuth.mockResolvedValue(authInfo);

    await act(async () => { render(<App />); });
    await waitFor(() => {
      expect(uiStore.getState().auth).toEqual(authInfo);
    });
  });

  it('updateBounds is called on initial render with a boundsMap', async () => {
    await act(async () => { render(<App />); });
    await waitFor(() => {
      expect(mockElectronAPI.updateBounds).toHaveBeenCalledWith(expect.any(Object));
    });
  });

  it('chat open without a main channel does not reserve the chat strip; with one it does', async () => {
    const rightEdge = () => {
      const calls = mockElectronAPI.updateBounds.mock.calls;
      const map = calls[calls.length - 1][0] as Record<number, { x: number; width: number }>;
      return Math.max(...Object.values(map).map(b => b.x + b.width));
    };
    await act(async () => { render(<App />); });
    act(() => { uiStore.setState({ chatOpen: true }); });
    // No main slot: the chat view stays closed, so the grid may use the full 1280 px
    await waitFor(() => expect(rightEdge()).toBeGreaterThan(1280 - CHAT_PANEL_WIDTH));

    act(() => {
      layoutStore.setState({ mainSlot: 0 });
      streamsStore.getState().setChannel(0, 'xqc', 'best');
    });
    await waitFor(() => expect(rightEdge()).toBeLessThanOrEqual(1280 - CHAT_PANEL_WIDTH));
  });

  it('chatUpdate is called on initial render', async () => {
    await act(async () => { render(<App />); });
    await waitFor(() => {
      expect(mockElectronAPI.chatUpdate).toHaveBeenCalledWith(expect.objectContaining({ open: false }));
    });
  });

  it('pressing "M" key calls setMute on main slot in multi mode', async () => {
    await act(async () => { render(<App />); });
    layoutStore.setState({ mainSlot: 0 }); // set AFTER loadSession resolves
    audioStore.setState({ mode: 'multi', mainSlot: 0, audioSlot: 0, unmutedSlots: new Set([0]), singleMuted: false });

    act(() => { fireEvent.keyDown(window, { key: 'M' }); });

    await waitFor(() => {
      expect(mockElectronAPI.setMute).toHaveBeenCalled();
    });
  });

  it('pressing "R" key calls refreshStream when main slot has a channel', async () => {
    await act(async () => { render(<App />); });
    // Set AFTER loadSession resolves (loadSession would otherwise clobber these)
    layoutStore.setState({ mainSlot: 0 });
    streamsStore.setState({
      slots: [
        { channel: 'xqc', quality: 'best', volume: 1, delay: null, status: 'playing', availableQualities: null },
        emptySlot(1), emptySlot(2), emptySlot(3),
      ],
    });

    act(() => { fireEvent.keyDown(window, { key: 'R' }); });

    await waitFor(() => {
      expect(mockElectronAPI.refreshStream).toHaveBeenCalledWith(0, 'xqc', 'best');
    });
  });

  // ---- IPC listener callbacks ----

  it('onStreamDelay fires and updates streamsStore delay', async () => {
    let delayCb: ((idx: number, delay: number) => void) | null = null;
    mockElectronAPI.onStreamDelay.mockImplementation((cb) => { delayCb = cb; return jest.fn(); });

    await act(async () => { render(<App />); });

    act(() => { delayCb!(0, 5.5); });

    await waitFor(() => {
      expect(streamsStore.getState().slots[0].delay).toBe(5.5);
    });
  });

  it('onStreamRetry stores the next retry time on the slot', async () => {
    let retryCb: ((idx: number, at: number | null) => void) | null = null;
    mockElectronAPI.onStreamRetry.mockImplementation((cb) => { retryCb = cb; return jest.fn(); });

    await act(async () => { render(<App />); });

    act(() => { retryCb!(0, 123_456); });
    expect(streamsStore.getState().slots[0].retryAt).toBe(123_456);
    act(() => { retryCb!(0, null); });
    expect(streamsStore.getState().slots[0].retryAt).toBeNull();
  });

  it('onAuthChanged fires and updates uiStore auth', async () => {
    let authCb: ((auth: any) => void) | null = null;
    mockElectronAPI.onAuthChanged.mockImplementation((cb) => { authCb = cb; return jest.fn(); });

    await act(async () => { render(<App />); });

    act(() => { authCb!({ username: 'user1', avatar: '' }); });

    await waitFor(() => {
      expect(uiStore.getState().auth?.username).toBe('user1');
    });
  });

  it('onStreamlinkStatus fires and updates uiStore streamlinkStatus', async () => {
    let statusCb: ((s: any) => void) | null = null;
    mockElectronAPI.onStreamlinkStatus.mockImplementation((cb) => { statusCb = cb; return jest.fn(); });

    await act(async () => { render(<App />); });

    act(() => { statusCb!({ available: true, version: '7.0.0' }); });

    await waitFor(() => {
      expect(uiStore.getState().streamlinkStatus?.version).toBe('7.0.0');
    });
  });

  it('onUpdateAvailable fires and updates uiStore updateInfo', async () => {
    let updateCb: ((info: any) => void) | null = null;
    mockElectronAPI.onUpdateAvailable.mockImplementation((cb) => { updateCb = cb; return jest.fn(); });

    await act(async () => { render(<App />); });

    act(() => { updateCb!({ streamlink: { latestVersion: '7.0.0', releaseUrl: 'https://github.com' } }); });

    await waitFor(() => {
      expect(uiStore.getState().updateInfo?.streamlink?.latestVersion).toBe('7.0.0');
    });
  });

  it('onUpdateReady fires and sets uiStore updateReady to true', async () => {
    let readyCb: (() => void) | null = null;
    mockElectronAPI.onUpdateReady.mockImplementation((cb) => { readyCb = cb; return jest.fn(); });

    await act(async () => { render(<App />); });

    act(() => { readyCb!(); });

    await waitFor(() => {
      expect(uiStore.getState().updateReady).toBe(true);
    });
  });

  it('onUpdateProgress and onUpdateFailed update the app update state', async () => {
    let progressCb: ((p: number) => void) | null = null;
    let failedCb: (() => void) | null = null;
    mockElectronAPI.onUpdateProgress.mockImplementation((cb) => { progressCb = cb; return jest.fn(); });
    mockElectronAPI.onUpdateFailed.mockImplementation((cb) => { failedCb = cb; return jest.fn(); });

    await act(async () => { render(<App />); });

    act(() => { progressCb!(42); });
    expect(uiStore.getState().updateProgress).toBe(42);
    act(() => { failedCb!(); });
    expect(uiStore.getState()).toMatchObject({ updateFailed: true, updateProgress: null });
  });

  it('onPrefsInit fires and populates stores from prefs', async () => {
    let prefsCb: ((...args: any[]) => void) | null = null;
    mockElectronAPI.onPrefsInit.mockImplementation((cb) => { prefsCb = cb; return jest.fn(); });

    await act(async () => { render(<App />); });

    act(() => {
      prefsCb!(
        { audioMode: 'single', chatPanelOpen: true, lowLatency: true, catchUp: false, minAutoQuality: '480p', savePauseState: false, saveQualityState: false, locale: 'ru', hardwareAcceleration: false, alwaysOnTop: true },
        [{ name: 'Test', streams: [], slotCount: 4 }],
        { xqc: '720p60' },
        '1.0.25',
        true,
        { xqc: 0.4 },
      );
    });

    await waitFor(() => {
      expect(uiStore.getState().appVersion).toBe('1.0.25');
      expect(uiStore.getState().lowLatency).toBe(true);
      expect(uiStore.getState().catchUp).toBe(false);
      expect(uiStore.getState().minAutoQuality).toBe('480p');
      expect(uiStore.getState().locale).toBe('ru');
      expect(uiStore.getState().alwaysOnTop).toBe(true);
      expect(uiStore.getState().channelVolumes).toEqual({ xqc: 0.4 });
      // No saved chat width: the default.
      expect(uiStore.getState().chatWidth).toBe(CHAT_PANEL_WIDTH);
    });
  });

  it('onPrefsInit restores the saved chat width', async () => {
    let prefsCb: ((...args: any[]) => void) | null = null;
    mockElectronAPI.onPrefsInit.mockImplementation((cb) => { prefsCb = cb; return jest.fn(); });
    await act(async () => { render(<App />); });
    act(() => { prefsCb!({ audioMode: 'multi', chatPanelOpen: false, chatPanelWidth: 444 }, [], {}, '1', true, {}); });
    expect(uiStore.getState().chatWidth).toBe(444);
  });

  it('onStreamStatus "playing" with slot in pausedOnRestore list sets status to paused', async () => {
    let statusCb: ((idx: number, status: string) => void) | null = null;
    mockElectronAPI.onStreamStatus.mockImplementation((cb) => { statusCb = cb; return jest.fn(); });
    // Return a session with slot 0 paused so pausedOnRestoreRef gets slot 0
    mockElectronAPI.loadSession.mockResolvedValueOnce({
      slotCount: 4,
      streams: ['xqc', null, null, null],
      mainSlot: null, audioSlot: 0,
      mutedSlots: [], volumes: [1, 1, 1, 1],
      pausedSlots: [0],
    });
    uiStore.setState({ savePauseState: true });

    await act(async () => { render(<App />); });

    act(() => { statusCb!(0, 'playing'); });

    await waitFor(() => {
      expect(mockElectronAPI.setPaused).toHaveBeenCalledWith(0, true);
    });
  });

  it('onStreamQualities fills the slot\'s renditions; an empty list changes nothing', async () => {
    let qualitiesCb: ((idx: number, q: string[]) => void) | null = null;
    mockElectronAPI.onStreamQualities.mockImplementation((cb) => { qualitiesCb = cb as never; return jest.fn(); });
    await act(async () => { render(<App />); });
    act(() => { qualitiesCb!(0, []); });
    expect(streamsStore.getState().slots[0].availableQualities).toBeNull();
    act(() => { qualitiesCb!(0, ['1080p60', '720p60']); });
    expect(streamsStore.getState().slots[0].availableQualities).toEqual(['1080p60', '720p60']);
  });

  it('onStreamMeta stores the title and category for the slot', async () => {
    let metaCb: ((idx: number, m: { title: string; category: string }) => void) | null = null;
    mockElectronAPI.onStreamMeta.mockImplementation((cb) => { metaCb = cb; return jest.fn(); });
    await act(async () => { render(<App />); });
    act(() => { metaCb!(1, { title: 'Hello', category: 'Chess' }); });
    expect(streamsStore.getState().slots[1].meta).toEqual({ title: 'Hello', category: 'Chess' });
  });

  it('onStreamLevel and onStreamFrozen store the rendition on screen and the frozen state', async () => {
    let levelCb: ((idx: number, l: string | null) => void) | null = null;
    let frozenCb: ((idx: number, f: boolean) => void) | null = null;
    mockElectronAPI.onStreamLevel.mockImplementation((cb) => { levelCb = cb; return jest.fn(); });
    mockElectronAPI.onStreamFrozen.mockImplementation((cb) => { frozenCb = cb; return jest.fn(); });
    await act(async () => { render(<App />); });
    act(() => {
      streamsStore.getState().setChannel(1, 'xqc', 'auto');
      streamsStore.getState().setStatus(1, 'playing');
      levelCb!(1, '720p60');
      frozenCb!(1, true);
    });
    expect(streamsStore.getState().slots[1]).toMatchObject({ playingLevel: '720p60', frozen: true });
  });

  it('a stream that starts while S is held stays quiet unless it is the solo tile', async () => {
    let statusCb: ((idx: number, s: string) => void) | null = null;
    mockElectronAPI.onStreamStatus.mockImplementation((cb) => { statusCb = cb; return jest.fn(); });
    await act(async () => { render(<App />); });
    act(() => {
      streamsStore.getState().setChannel(0, 'a', 'best');
      streamsStore.getState().setChannel(1, 'b', 'best');
    });
    audioStore.setState({ mode: 'multi', unmutedSlots: new Set([0, 1]) });
    gestureStore.setState({ soloSlot: 1 });
    mockElectronAPI.setMute.mockClear();
    act(() => { statusCb!(0, 'playing'); });
    expect(mockElectronAPI.setMute).toHaveBeenCalledWith(0, true);
    gestureStore.setState({ soloSlot: null });
  });

  it('pressing "M" key in single mode on audioSlot toggles singleMuted', async () => {
    await act(async () => { render(<App />); });
    layoutStore.setState({ mainSlot: 0 });
    audioStore.setState({ mode: 'single', audioSlot: 0, singleMuted: false, mainSlot: 0, unmutedSlots: new Set([0]) });

    act(() => { fireEvent.keyDown(window, { key: 'M' }); });

    await waitFor(() => {
      expect(mockElectronAPI.setMute).toHaveBeenCalledWith(0, true);
    });
  });

  it('pressing "M" key in single mode on non-audioSlot switches audioSlot', async () => {
    await act(async () => { render(<App />); });
    layoutStore.setState({ mainSlot: 1 });
    audioStore.setState({ mode: 'single', audioSlot: 0, singleMuted: false, mainSlot: 1, unmutedSlots: new Set([0]) });

    act(() => { fireEvent.keyDown(window, { key: 'M' }); });

    await waitFor(() => {
      // setMute called for all slots (muting all except mainSlot=1)
      expect(mockElectronAPI.setMute).toHaveBeenCalled();
    });
    expect(audioStore.getState().audioSlot).toBe(1);
  });

  it('pressing Space key prevents default', async () => {
    await act(async () => { render(<App />); });
    const event = new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true });
    const preventDefaultSpy = jest.spyOn(event, 'preventDefault');
    act(() => { window.dispatchEvent(event); });
    expect(preventDefaultSpy).toHaveBeenCalled();
  });

  it('Space is left alone on a button reached with the keyboard', async () => {
    await act(async () => { render(<App />); });
    const button = document.createElement('button');
    document.body.appendChild(button);
    button.focus(); // jsdom treats every focus as :focus-visible
    const event = new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true });
    act(() => { button.dispatchEvent(event); });
    expect(event.defaultPrevented).toBe(false);
    document.body.removeChild(button);
  });

  it('mouseup with button=2 and magnifiedSlot set calls demagnifySlot', async () => {
    await act(async () => { render(<App />); });
    act(() => { uiStore.setState({ magnifiedSlot: 1 }); });

    act(() => { fireEvent(window, new MouseEvent('mouseup', { button: 2, bubbles: true })); });

    await waitFor(() => {
      expect(mockElectronAPI.demagnifySlot).toHaveBeenCalledWith(1);
    });
    expect(uiStore.getState().magnifiedSlot).toBeNull();
  });

  it('mouseup with button=2 and no magnifiedSlot does not call demagnifySlot', async () => {
    await act(async () => { render(<App />); });
    act(() => { uiStore.setState({ magnifiedSlot: null }); });

    act(() => { fireEvent(window, new MouseEvent('mouseup', { button: 2, bubbles: true })); });

    expect(mockElectronAPI.demagnifySlot).not.toHaveBeenCalled();
  });

  it('mouseup with non-2 button does nothing', async () => {
    await act(async () => { render(<App />); });
    act(() => { uiStore.setState({ magnifiedSlot: 1 }); });

    act(() => { fireEvent(window, new MouseEvent('mouseup', { button: 0, bubbles: true })); });

    expect(mockElectronAPI.demagnifySlot).not.toHaveBeenCalled();
  });

  it('session restore: the channel\'s remembered volume wins, the session volume is the fallback', async () => {
    uiStore.setState({ channelVolumes: { alpha: 0.3 } });
    mockElectronAPI.loadSession.mockResolvedValue({
      slotCount: 4,
      streams: ['Alpha', 'beta', 'gamma', null],
      mainSlot: 0, audioSlot: 0, mutedSlots: [],
      volumes: [0.9, 0.6, 'loud', 0.2],
      pausedSlots: [],
    });
    mockElectronAPI.addStream.mockResolvedValue(undefined);

    await act(async () => { render(<App />); });
    await waitFor(() => expect(mockElectronAPI.addStream).toHaveBeenCalledTimes(3));
    const v = streamsStore.getState().slots.map(sl => sl.volume);
    expect(v).toEqual([0.3, 0.6, 1, 1]); // saved / session / bad session value → 1 / empty tile
  });

  it('session restore without per-tile volumes (older data) starts unsaved channels at 1', async () => {
    mockElectronAPI.loadSession.mockResolvedValue({
      slotCount: 1, streams: ['solo'], mainSlot: 0, audioSlot: 0, mutedSlots: [], pausedSlots: [],
    });
    mockElectronAPI.addStream.mockResolvedValue(undefined);
    await act(async () => { render(<App />); });
    await waitFor(() => expect(mockElectronAPI.addStream).toHaveBeenCalledWith(0, 'solo', 'best'));
    expect(streamsStore.getState().slots[0].volume).toBe(1);
  });

  it('beforeunload writes pending channel volumes at once', async () => {
    await act(async () => { render(<App />); });
    act(() => { streamsStore.getState().setChannel(0, 'xqc', 'best'); });
    act(() => { setTileVolume(0, 0.45); });
    expect(mockElectronAPI.setChannelVolume).not.toHaveBeenCalled();
    act(() => { fireEvent(window, new Event('beforeunload')); });
    expect(mockElectronAPI.setChannelVolume).toHaveBeenCalledWith('xqc', 0.45);
  });

  it('beforeunload triggers saveSession', async () => {
    await act(async () => { render(<App />); });

    act(() => { fireEvent(window, new Event('beforeunload')); });

    expect(mockElectronAPI.saveSession).toHaveBeenCalled();
  });

  it('setStatsEnabled called when mainSlot changes', async () => {
    await act(async () => { render(<App />); });
    act(() => { layoutStore.setState({ mainSlot: 0 }); });
    // Trigger by changing mainSlot again
    act(() => { layoutStore.setState({ mainSlot: 1 }); });

    await waitFor(() => {
      expect(mockElectronAPI.setStatsEnabled).toHaveBeenCalled();
    });
  });

  it('onStreamStatus "playing" for out-of-bounds idx uses volume fallback and skips qualities (lines 75, 84)', async () => {
    let statusCb: ((idx: number, status: string) => void) | null = null;
    mockElectronAPI.onStreamStatus.mockImplementation((cb) => { statusCb = cb; return jest.fn(); });
    await act(async () => { render(<App />); });
    // slots has 4 elements (0-3); fire status for idx=99 (out of bounds)
    act(() => { statusCb!(99, 'playing'); });

    await waitFor(() => {
      // slots[99]?.volume is undefined → ?? 1 fallback used
      expect(mockElectronAPI.setVolume).toHaveBeenCalledWith(99, 1);
    });
  });

  it('onPrefsInit with partial prefs (missing fields) uses ?? defaults (lines 131-137)', async () => {
    let prefsCb: ((...args: any[]) => void) | null = null;
    mockElectronAPI.onPrefsInit.mockImplementation((cb) => { prefsCb = cb; return jest.fn(); });

    await act(async () => { render(<App />); });
    act(() => {
      // Pass prefs with only audioMode/chatPanelOpen — all other fields are undefined → ?? fallbacks fire
      prefsCb!({ audioMode: 'multi', chatPanelOpen: false }, undefined, undefined, '', false);
    });

    await waitFor(() => {
      expect(uiStore.getState().lowLatency).toBe(false);           // ?? false
      expect(uiStore.getState().catchUp).toBe(true);               // ?? true
      expect(uiStore.getState().minAutoQuality).toBe('any');       // ?? 'any'
      expect(uiStore.getState().savePauseState).toBe(true);        // ?? true
      expect(uiStore.getState().saveQualityState).toBe(true);      // ?? true
      expect(uiStore.getState().presets).toEqual([]);              // ?? []
      expect(uiStore.getState().streamQualities).toEqual({});      // ?? {}
      expect(uiStore.getState().channelVolumes).toEqual({});       // ?? {}
      expect(uiStore.getState().locale).toBe('en');                // ?? 'en'
      expect(uiStore.getState().hardwareAcceleration).toBe(true);  // ?? true
      expect(uiStore.getState().alwaysOnTop).toBe(false);          // ?? false
    });
  });

  it('pressing a non-escape key when settingsOpen=true returns early at line 172', async () => {
    uiStore.setState({ settingsOpen: true });
    await act(async () => { render(<App />); });

    // Press 'C' (chat toggle) — should be blocked by the helpOpen||editMode||settingsOpen guard
    act(() => { fireEvent.keyDown(window, { key: 'C' }); });

    // chatOpen was NOT toggled (action was blocked)
    expect(uiStore.getState().chatOpen).toBe(false);
  });

  it('keydown handler with out-of-bounds mainSlot covers slots[mainSlot]?.channel null branch (line 161)', async () => {
    await act(async () => { render(<App />); });
    layoutStore.setState({ mainSlot: 99 }); // slots only has 4 elements
    act(() => { fireEvent.keyDown(window, { key: 'D' }); });
    // 'D' clears mainSlot — confirms keydown ran without error
    expect(layoutStore.getState().mainSlot).toBeNull();
  });

  it('beforeunload with savePauseState=false passes empty pausedSlots (line 219)', async () => {
    uiStore.setState({ savePauseState: false });
    await act(async () => { render(<App />); });

    act(() => { fireEvent(window, new Event('beforeunload')); });

    const calls = mockElectronAPI.saveSession.mock.calls;
    const lastArg = calls[calls.length - 1][0];
    expect(lastArg.pausedSlots).toEqual([]);
  });

  it('beforeunload with a paused slot includes its index in pausedSlots (line 220)', async () => {
    uiStore.setState({ savePauseState: true });
    await act(async () => { render(<App />); });
    // Paused slot is set in the store directly (beforeunload reads store)
    streamsStore.setState({
      slots: [
        { channel: 'xqc', quality: 'best', volume: 1, delay: null, status: 'paused', availableQualities: null },
        emptySlot(1), emptySlot(2), emptySlot(3),
      ],
    });

    act(() => { fireEvent(window, new Event('beforeunload')); });

    const calls = mockElectronAPI.saveSession.mock.calls;
    const lastArg = calls[calls.length - 1][0];
    expect(lastArg.pausedSlots).toContain(0);
  });

  it('auto-save effect with savePauseState=false produces empty pausedSlots (line 247)', async () => {
    uiStore.setState({ savePauseState: false });
    await act(async () => { render(<App />); });

    // Changing slots triggers the auto-save effect
    act(() => {
      streamsStore.setState({
        slots: [
          { channel: 'xqc', quality: 'best', volume: 1, delay: null, status: 'playing', availableQualities: null },
          emptySlot(1), emptySlot(2), emptySlot(3),
        ],
      });
    });

    await waitFor(() => {
      const calls = mockElectronAPI.saveSession.mock.calls;
      const lastArg = calls[calls.length - 1][0];
      expect(lastArg.pausedSlots).toEqual([]);
    });
  });

  it('chatUpdate effect with out-of-bounds mainSlot covers slots[mainSlot]?.channel null (line 265)', async () => {
    await act(async () => { render(<App />); });
    act(() => { layoutStore.setState({ mainSlot: 99 }); });

    await waitFor(() => {
      const calls = mockElectronAPI.chatUpdate.mock.calls;
      const lastArg = calls[calls.length - 1][0];
      expect(lastArg.channel).toBeNull(); // slots[99]?.channel = undefined → ?? null = null
    });
  });

  it('magnifiedSlot out of bounds covers slots[magnifiedSlot]?.channel null path (line 308)', async () => {
    await act(async () => { render(<App />); });
    act(() => { uiStore.setState({ magnifiedSlot: 99 }); }); // no slot at index 99
    // No crash; channel label div not rendered since slot is undefined
    // The border overlay IS rendered (magnifiedSlot !== null)
  });

  // B1
  it('onPrefsInit loads the default quality, used for channels without a saved one', async () => {
    let prefsCb: ((...args: any[]) => void) | null = null;
    mockElectronAPI.onPrefsInit.mockImplementation((cb) => { prefsCb = cb; return jest.fn(); });
    await act(async () => { render(<App />); });

    act(() => {
      prefsCb!({ audioMode: 'multi', chatPanelOpen: false, defaultQuality: '480p' }, [], { xqc: '720p60' }, '1.0.0', true);
    });

    expect(uiStore.getState().defaultQuality).toBe('480p');
    expect(uiStore.getState().getSavedQuality('shroud')).toBe('480p');
    expect(uiStore.getState().getSavedQuality('xqc')).toBe('720p60');
  });

  it('onPrefsInit without a default quality falls back to best', async () => {
    let prefsCb: ((...args: any[]) => void) | null = null;
    mockElectronAPI.onPrefsInit.mockImplementation((cb) => { prefsCb = cb; return jest.fn(); });
    uiStore.setState({ defaultQuality: '360p' });
    await act(async () => { render(<App />); });

    act(() => { prefsCb!({ audioMode: 'multi', chatPanelOpen: false }, [], {}, '1.0.0', true); });

    expect(uiStore.getState().defaultQuality).toBe('best');
  });

  // B4
  it('delay and status reports do not save the session or re-send the chat update', async () => {
    let delayCb: ((idx: number, delay: number) => void) | null = null;
    mockElectronAPI.onStreamDelay.mockImplementation((cb) => { delayCb = cb; return jest.fn(); });
    await act(async () => { render(<App />); });
    await waitFor(() => expect(mockElectronAPI.saveSession).toHaveBeenCalled());
    const saves = mockElectronAPI.saveSession.mock.calls.length;
    const chats = mockElectronAPI.chatUpdate.mock.calls.length;

    act(() => { delayCb!(0, 2.5); });
    act(() => { delayCb!(0, 3.1); });
    act(() => { streamsStore.getState().setStatus(0, 'playing'); });

    expect(streamsStore.getState().slots[0].delay).toBe(3.1);
    expect(mockElectronAPI.saveSession).toHaveBeenCalledTimes(saves);
    expect(mockElectronAPI.chatUpdate).toHaveBeenCalledTimes(chats);
  });

  it('saves the session when a persisted field changes (volume, pause, main slot, audio)', async () => {
    await act(async () => { render(<App />); });
    await waitFor(() => expect(mockElectronAPI.saveSession).toHaveBeenCalled());
    const last = () => mockElectronAPI.saveSession.mock.calls.at(-1)![0];

    let n = mockElectronAPI.saveSession.mock.calls.length;
    act(() => { streamsStore.getState().setVolume(0, 0.4); });
    expect(mockElectronAPI.saveSession).toHaveBeenCalledTimes(++n);
    expect(last().volumes![0]).toBe(0.4);

    act(() => { streamsStore.getState().setStatus(0, 'paused'); });
    expect(mockElectronAPI.saveSession).toHaveBeenCalledTimes(++n);
    expect(last().pausedSlots).toEqual([0]);

    act(() => { layoutStore.getState().setMainSlot(0); });
    expect(mockElectronAPI.saveSession).toHaveBeenCalledTimes(++n);
    expect(last().mainSlot).toBe(0);

    act(() => { audioStore.getState().setAudioSlot(2); });
    expect(mockElectronAPI.saveSession).toHaveBeenCalledTimes(++n);
    expect(last().audioSlot).toBe(2);

    act(() => { audioStore.getState().toggleMute(3); });
    expect(mockElectronAPI.saveSession).toHaveBeenCalledTimes(++n);
    expect(last().mutedSlots).toContain(3);

    act(() => { audioStore.getState().toggleMute(1); });
    expect(mockElectronAPI.saveSession).toHaveBeenCalledTimes(++n);
    expect(last().mutedSlots).toEqual([3, 1]);

    // Same unmuted set in another insertion order is not a change.
    act(() => { audioStore.getState().initUnmuted([1, 3]); });
    expect(mockElectronAPI.saveSession).toHaveBeenCalledTimes(n);
  });

  it('chat update follows the main channel', async () => {
    await act(async () => { render(<App />); });
    act(() => { layoutStore.getState().setMainSlot(0); });
    await waitFor(() => {
      expect(mockElectronAPI.chatUpdate.mock.calls.at(-1)![0].channel).toBe('__test__');
    });
  });

  // B5
  it('loadSession restores the audio slot and the audio main slot', async () => {
    mockElectronAPI.loadSession.mockResolvedValueOnce({
      slotCount: 4,
      streams: ['a', 'b', 'c', null],
      mainSlot: 2,
      audioSlot: 1,
      mutedSlots: [2],
      volumes: [1, 1, 1, 1],
      pausedSlots: [],
    });
    await act(async () => { render(<App />); });

    await waitFor(() => expect(layoutStore.getState().mainSlot).toBe(2));
    const audio = audioStore.getState();
    expect(audio.mainSlot).toBe(2);
    expect(audio.audioSlot).toBe(1);
    expect(Array.from(audio.unmutedSlots)).toEqual([2]);

    // Multi mode: choosing a new main mutes the restored one instead of leaving two audible.
    act(() => { audioStore.getState().setMainSlot(0); });
    expect(Array.from(audioStore.getState().unmutedSlots)).toEqual([0]);
  });

  it('loadSession with no main slot keeps the audio main slot', async () => {
    audioStore.setState({ mainSlot: 0, audioSlot: 0 });
    mockElectronAPI.loadSession.mockResolvedValueOnce({
      slotCount: 4, streams: ['a', null, null, null], mainSlot: null, audioSlot: 3,
      mutedSlots: [], volumes: [1, 1, 1, 1], pausedSlots: [],
    });
    await act(async () => { render(<App />); });
    await waitFor(() => expect(audioStore.getState().audioSlot).toBe(3));
    expect(audioStore.getState().mainSlot).toBe(0);
  });

  // B12
  it('a late status report for a removed slot does not grow the slot array', async () => {
    let statusCb: ((idx: number, status: string) => void) | null = null;
    mockElectronAPI.onStreamStatus.mockImplementation((cb) => { statusCb = cb; return jest.fn(); });
    await act(async () => { render(<App />); });

    act(() => { statusCb!(7, 'offline'); });
    expect(streamsStore.getState().slots).toHaveLength(4);
  });
});

describe('App keyboard tile selection', () => {
  function playing(channel: string) {
    return { channel, quality: 'best' as const, volume: 1, delay: null, status: 'playing' as const, availableQualities: null };
  }
  const press = (key: string, init: Partial<KeyboardEventInit> = {}, target: Element | Window = document.activeElement ?? window) =>
    act(() => { fireEvent.keyDown(target, { key, ...init }); });
  const focusedIndex = () => (document.activeElement as HTMLElement | null)?.closest<HTMLElement>('[data-slot-index]')?.dataset.slotIndex;

  async function renderWithTiles(count = 4) {
    mockUseRealStreamSlot = true;
    mockElectronAPI.getStreamInfo.mockReturnValue(new Promise(() => undefined));
    await act(async () => { render(<App />); });
    act(() => {
      layoutStore.setState({ slotCount: count, mainSlot: null });
      streamsStore.setState({ slots: Array.from({ length: count }, (_, i) => playing(`ch${i}`)) });
      audioStore.setState({ mode: 'multi', mainSlot: 0, audioSlot: 0, unmutedSlots: new Set([0]), singleMuted: false });
    });
    mockElectronAPI.setMute.mockClear();
  }

  afterEach(() => { act(() => { (document.activeElement as HTMLElement | null)?.blur?.(); }); });

  it('number keys make that tile main and sync audio; 0 is tile 10', async () => {
    await renderWithTiles(10);
    press('3', {}, window);
    expect(layoutStore.getState().mainSlot).toBe(2);
    expect(audioStore.getState().mainSlot).toBe(2);
    expect(mockElectronAPI.setMute).toHaveBeenCalled();
    press('0', {}, window);
    expect(layoutStore.getState().mainSlot).toBe(9);
    // Pressing the current main again changes nothing.
    mockElectronAPI.setMute.mockClear();
    press('0', {}, window);
    expect(mockElectronAPI.setMute).not.toHaveBeenCalled();
  });

  it('ignores numbers past the last tile and with modifier keys', async () => {
    await renderWithTiles(4);
    press('7', {}, window);
    press('0', {}, window);
    press('2', { metaKey: true }, window);
    press('2', { ctrlKey: true }, window);
    press('2', { altKey: true }, window);
    expect(layoutStore.getState().mainSlot).toBeNull();
  });

  it('ignores tile keys while typing in a text field', async () => {
    await renderWithTiles(4);
    const input = document.createElement('input');
    document.body.appendChild(input);
    press('2', {}, input);
    press('ArrowRight', {}, input);
    press('M', {}, input);
    expect(layoutStore.getState().mainSlot).toBeNull();
    expect(focusedIndex()).toBeUndefined();
    expect(mockElectronAPI.setMute).not.toHaveBeenCalled();
    document.body.removeChild(input);
  });

  it('ignores tile keys while a modal is open', async () => {
    await renderWithTiles(4);
    act(() => { uiStore.setState({ settingsOpen: true }); });
    press('2', {}, window);
    press('ArrowRight', {}, window);
    expect(layoutStore.getState().mainSlot).toBeNull();
    expect(focusedIndex()).toBeUndefined();
  });

  it('arrow keys move focus between tiles by position and Enter makes the focused tile main', async () => {
    await renderWithTiles(4); // equal 2x2 grid: 0 1 / 2 3
    press('ArrowRight', {}, window);
    expect(focusedIndex()).toBe('0'); // first arrow focuses a tile (main, else tile 1)
    press('ArrowRight');
    expect(focusedIndex()).toBe('1');
    press('ArrowDown');
    expect(focusedIndex()).toBe('3');
    press('ArrowLeft');
    expect(focusedIndex()).toBe('2');
    press('ArrowLeft'); // nothing further left: stays
    expect(focusedIndex()).toBe('2');
    press('ArrowUp');
    expect(focusedIndex()).toBe('0');
    press('ArrowDown');
    press('Enter');
    expect(layoutStore.getState().mainSlot).toBe(2);
  });

  it('first arrow press focuses the main tile when there is one', async () => {
    await renderWithTiles(4);
    press('2', {}, window);
    press('ArrowUp', {}, window);
    expect(focusedIndex()).toBe('1');
  });

  it('number keys move an existing focus ring to the chosen tile', async () => {
    await renderWithTiles(4);
    press('ArrowRight', {}, window);
    press('4');
    expect(layoutStore.getState().mainSlot).toBe(3);
    expect(focusedIndex()).toBe('3');
  });

  it('M mutes the focused tile (keyboard / trackpad path), else the main tile', async () => {
    await renderWithTiles(4);
    act(() => { layoutStore.setState({ mainSlot: 0 }); });
    press('ArrowRight', {}, window); // focus main (0)
    press('ArrowRight'); // to the right of main
    const target = Number(focusedIndex());
    expect(target).not.toBe(0);
    press('m');
    expect(audioStore.getState().isSlotMuted(target)).toBe(false);
    expect(mockElectronAPI.setMute).toHaveBeenLastCalledWith(target, false);
    press('Escape'); // drops the focus ring
    expect(focusedIndex()).toBeUndefined();
    press('M', {}, window);
    expect(mockElectronAPI.setMute).toHaveBeenLastCalledWith(0, true);
  });

  it('M does nothing with no focused tile and no main', async () => {
    await renderWithTiles(4);
    press('M', {}, window);
    expect(mockElectronAPI.setMute).not.toHaveBeenCalled();
  });
  it('R refreshes the focused tile, else main, and clears its quality list', async () => {
    await renderWithTiles(4);
    act(() => { layoutStore.setState({ mainSlot: 0 }); });
    press('R', {}, window);
    expect(mockElectronAPI.refreshStream).toHaveBeenLastCalledWith(0, 'ch0', 'best');
    act(() => { tileElement(2)?.focus(); });
    press('r');
    expect(mockElectronAPI.refreshStream).toHaveBeenLastCalledWith(2, 'ch2', 'best');
  });

  it('P pauses and resumes the focused tile, else main; not a tile that is not playing', async () => {
    await renderWithTiles(4);
    act(() => { layoutStore.setState({ mainSlot: 1 }); });
    press('P', {}, window);
    expect(mockElectronAPI.setPaused).toHaveBeenLastCalledWith(1, true);
    expect(streamsStore.getState().slots[1].status).toBe('paused');
    press('p', {}, window);
    expect(mockElectronAPI.setPaused).toHaveBeenLastCalledWith(1, false);
    expect(streamsStore.getState().slots[1].status).toBe('playing');
    act(() => { streamsStore.getState().setStatus(3, 'offline'); tileElement(3)?.focus(); });
    mockElectronAPI.setPaused.mockClear();
    press('P');
    expect(mockElectronAPI.setPaused).not.toHaveBeenCalled();
  });

  it('+ and − change the volume of the focused tile, else main, within 0–1', async () => {
    await renderWithTiles(4);
    act(() => { layoutStore.setState({ mainSlot: 0 }); });
    press('-', {}, window);
    expect(streamsStore.getState().slots[0].volume).toBe(0.9);
    expect(mockElectronAPI.setVolume).toHaveBeenLastCalledWith(0, 0.9);
    press('+', {}, window);
    press('=', {}, window);
    expect(streamsStore.getState().slots[0].volume).toBe(1);
    act(() => { tileElement(1)?.focus(); });
    for (let i = 0; i < 12; i++) press('_');
    expect(streamsStore.getState().slots[1].volume).toBe(0);
  });

  it('tile keys do nothing with no focused tile and no main', async () => {
    await renderWithTiles(4);
    for (const key of ['R', 'P', 'Q', '+', '-', 'Z']) press(key, {}, window);
    expect(mockElectronAPI.refreshStream).not.toHaveBeenCalled();
    expect(mockElectronAPI.setPaused).not.toHaveBeenCalled();
    expect(mockElectronAPI.setVolume).not.toHaveBeenCalled();
    expect(mockElectronAPI.magnifySlot).not.toHaveBeenCalled();
    expect(uiStore.getState().qualityPickerSlot).toBeNull();
  });

  it('Q focuses the tile and opens its quality picker', async () => {
    await renderWithTiles(4);
    act(() => { layoutStore.setState({ mainSlot: 0 }); });
    press('q', {}, window);
    expect(screen.getByRole('group', { name: 'Quality' })).toBeInTheDocument();
    expect(focusedIndex()).toBe('0');
  });

  it('Q ignores an empty tile', async () => {
    await renderWithTiles(4);
    act(() => { streamsStore.getState().removeSlot(2); tileElement(2)?.focus(); });
    press('Q');
    expect(screen.queryByRole('group', { name: 'Quality' })).toBeNull();
  });

  it('A opens Add streams for the focused empty tile, else the first empty one; Esc closes it', async () => {
    await renderWithTiles(4);
    act(() => { layoutStore.setState({ mainSlot: 0 }); });
    press('A', {}, window);
    // No empty tile: it opens anyway, for no tile (it offers to add tiles).
    expect(uiStore.getState().addStreams).toEqual({ slot: null, tab: 'channel' });
    press('Escape', {}, window);
    expect(uiStore.getState().addStreams).toBeNull();
    act(() => { streamsStore.getState().removeSlot(1); streamsStore.getState().removeSlot(3); });
    press('a', {}, window);
    expect(uiStore.getState().addStreams?.slot).toBe(1);
    expect(screen.getByRole('dialog', { name: /add streams/i })).toBeInTheDocument();
    expect(mockElectronAPI.setModalOpen).toHaveBeenLastCalledWith(true);
    // Other keys are ignored while it is open, even outside its input.
    press('D', {}, window);
    expect(layoutStore.getState().mainSlot).toBe(0);
    press('Escape', {}, window);
    expect(uiStore.getState().addStreams).toBeNull();
    expect(focusedIndex()).toBe('1');
    press('A');
    expect(uiStore.getState().addStreams?.slot).toBe(1);
    act(() => { uiStore.setState({ addStreams: null }); });
    act(() => { tileElement(3)?.focus(); });
    press('A');
    expect(uiStore.getState().addStreams?.slot).toBe(3);
  });

  it('A prevents its default, so its "a" never lands in the panel\'s focused Channel field', async () => {
    await renderWithTiles(4);
    act(() => { streamsStore.getState().removeSlot(2); });
    let event!: KeyboardEvent;
    act(() => {
      event = new KeyboardEvent('keydown', { key: 'a', bubbles: true, cancelable: true });
      window.dispatchEvent(event);
    });
    expect(event.defaultPrevented).toBe(true);
    const input = screen.getByRole('textbox', { name: 'Channel name or Twitch link' });
    expect(input).toHaveFocus();
    expect(input).toHaveValue('');
  });

  it('clicking an empty tile opens Add stream; adding keeps the main tile and closing the backdrop works', async () => {
    mockElectronAPI.getFollowing.mockResolvedValue({ live: [], offline: [] });
    await renderWithTiles(4);
    act(() => { layoutStore.setState({ mainSlot: 0 }); streamsStore.getState().removeSlot(2); });
    fireEvent.click(tileElement(2)!);
    expect(layoutStore.getState().mainSlot).toBe(0);
    const input = screen.getByRole('textbox', { name: 'Channel name or Twitch link' });
    fireEvent.change(input, { target: { value: 'newch' } });
    await act(async () => { fireEvent.keyDown(input, { key: 'Enter' }); });
    expect(mockElectronAPI.addStream).toHaveBeenLastCalledWith(2, 'newch', 'best');
    expect(uiStore.getState().addStreams).toBeNull();
    expect(layoutStore.getState().mainSlot).toBe(0);
    act(() => { streamsStore.getState().removeSlot(3); });
    fireEvent.click(tileElement(3)!);
    fireEvent.click(screen.getByRole('dialog'));
    expect(uiStore.getState().addStreams?.slot).toBe(3); // a click inside keeps it open
    fireEvent.click(screen.getByRole('dialog').parentElement!);
    expect(uiStore.getState().addStreams).toBeNull();
  });

  it('hold Z shows a quick look of the focused tile, else main; releasing ends it and restores focus', async () => {
    await renderWithTiles(4);
    act(() => { layoutStore.setState({ mainSlot: 0 }); });
    press('z', {}, window);
    expect(mockElectronAPI.magnifySlot).toHaveBeenLastCalledWith(0, expect.any(Object));
    expect(uiStore.getState().magnifiedSlot).toBe(0);
    press('z', { repeat: true }, window);
    expect(mockElectronAPI.magnifySlot).toHaveBeenCalledTimes(1);
    act(() => { fireEvent.keyUp(window, { key: 'z' }); });
    expect(mockElectronAPI.demagnifySlot).toHaveBeenLastCalledWith(0);
    expect(uiStore.getState().magnifiedSlot).toBeNull();

    act(() => { tileElement(2)?.focus(); });
    press('Z');
    expect(mockElectronAPI.magnifySlot).toHaveBeenLastCalledWith(2, expect.any(Object));
    await act(async () => {
      fireEvent.keyUp(window, { key: 'Z' });
      await new Promise(r => requestAnimationFrame(() => r(undefined)));
    });
    expect(focusedIndex()).toBe('2');
    // Other key-ups and a window blur with nothing held do nothing.
    mockElectronAPI.demagnifySlot.mockClear();
    act(() => { fireEvent.keyUp(window, { key: 'x' }); fireEvent.blur(window); });
    expect(mockElectronAPI.demagnifySlot).not.toHaveBeenCalled();
  });

  it('Z quick look also ends when the window loses focus', async () => {
    await renderWithTiles(4);
    act(() => { layoutStore.setState({ mainSlot: 1 }); });
    press('Z', {}, window);
    act(() => { fireEvent.blur(window); });
    expect(mockElectronAPI.demagnifySlot).toHaveBeenLastCalledWith(1);
  });

  it('C in the equal grid makes the focused tile main and opens its chat', async () => {
    await renderWithTiles(4);
    act(() => { tileElement(2)?.focus(); });
    press('c');
    expect(layoutStore.getState().mainSlot).toBe(2);
    expect(uiStore.getState().chatOpen).toBe(true);
    press('c');
    expect(uiStore.getState().chatOpen).toBe(false);
    expect(layoutStore.getState().mainSlot).toBe(2);
  });

  it('C in the equal grid falls back to the audio source, then the first playing tile', async () => {
    await renderWithTiles(4);
    act(() => { audioStore.setState({ mode: 'single', audioSlot: 3 }); });
    press('C', {}, window);
    expect(layoutStore.getState().mainSlot).toBe(3);
    act(() => {
      layoutStore.setState({ mainSlot: null });
      uiStore.setState({ chatOpen: false });
      audioStore.setState({ mode: 'multi', unmutedSlots: new Set() });
      streamsStore.getState().setStatus(0, 'offline');
    });
    press('C', {}, window);
    expect(layoutStore.getState().mainSlot).toBe(1);
    expect(uiStore.getState().chatOpen).toBe(true);
  });

  it('C in the equal grid with no stream just toggles the chat', async () => {
    await renderWithTiles(2);
    act(() => { streamsStore.setState({ slots: [emptySlot(0), emptySlot(1)] }); });
    press('C', {}, window);
    expect(layoutStore.getState().mainSlot).toBeNull();
    expect(uiStore.getState().chatOpen).toBe(true);
  });

  it('a status push carries the error reason to the tile', async () => {
    let onStatus: (idx: number, status: string, reason?: StreamErrorReason) => void = () => undefined;
    mockElectronAPI.onStreamStatus.mockImplementation((cb: typeof onStatus) => { onStatus = cb; return jest.fn(); });
    await renderWithTiles(4);
    act(() => { onStatus(1, 'error', 'not_found'); });
    expect(streamsStore.getState().slots[1].errorReason).toBe('not_found');
    act(() => { onStatus(1, 'error'); });
    expect(streamsStore.getState().slots[1].errorReason).toBe('unknown');
    act(() => { onStatus(1, 'offline'); });
    expect(streamsStore.getState().slots[1].errorReason).toBeNull();
  });
});

describe('App — chat panel, window title, highlights', () => {
  const lastChat = () => mockElectronAPI.chatUpdate.mock.calls.at(-1)![0];

  it('the chat view sits under the header strip and right of the handle; streams end where the column starts', async () => {
    await act(async () => { render(<App />); });
    act(() => {
      uiStore.setState({ chatOpen: true, chatWidth: 400 });
      layoutStore.setState({ mainSlot: 0 });
      streamsStore.getState().setChannel(0, 'xqc', 'best');
    });
    expect(lastChat()).toMatchObject({ open: true, channel: 'xqc', x: 1280 - 400 + 6, y: 48, width: 394, height: 720 - 48 });
    const map = mockElectronAPI.updateBounds.mock.calls.at(-1)![0] as Record<number, { x: number; width: number }>;
    expect(Math.max(...Object.values(map).map(b => b.x + b.width))).toBeLessThanOrEqual(1280 - 400);
    expect(screen.getByTestId('chat-header')).toHaveTextContent('xqc');
    expect(screen.getByTestId('chat-resize-handle')).toBeInTheDocument();
  });

  it('the saved width is clamped to the window: the streams keep their minimum', async () => {
    await act(async () => { render(<App />); });
    act(() => {
      uiStore.setState({ chatOpen: true, chatWidth: 600 });
      layoutStore.setState({ mainSlot: 0, windowWidth: 900 });
      streamsStore.getState().setChannel(0, 'xqc', 'best');
    });
    expect(lastChat()).toMatchObject({ x: 480 + 6, width: 420 - 6 });
  });

  it('no chrome without a shown chat', async () => {
    uiStore.setState({ chatOpen: true });
    await act(async () => { render(<App />); });
    expect(screen.queryByTestId('chat-header')).toBeNull();
  });

  it('dragging the chat edge lifts the UI shell over the chat (as for a modal)', async () => {
    await act(async () => { render(<App />); });
    expect(mockElectronAPI.setModalOpen).toHaveBeenLastCalledWith(false);
    act(() => { uiStore.setState({ chatResizing: true }); });
    expect(mockElectronAPI.setModalOpen).toHaveBeenLastCalledWith(true);
    act(() => { uiStore.setState({ chatResizing: false }); });
    expect(mockElectronAPI.setModalOpen).toHaveBeenLastCalledWith(false);
  });

  it('the window title follows what is on, sent only when it changes', async () => {
    await act(async () => { render(<App />); });
    act(() => { layoutStore.setState({ mainSlot: 0 }); });
    expect(mockElectronAPI.setWindowTitle).toHaveBeenLastCalledWith('__test__');
    act(() => {
      streamsStore.getState().setStatus(0, 'playing');
      streamsStore.getState().setChannel(1, 'b', 'best');
      streamsStore.getState().setStatus(1, 'offline');
    });
    expect(mockElectronAPI.setWindowTitle).toHaveBeenLastCalledWith('__test__ — 1 live · 1 offline');
    expect(document.title).toBe('__test__ — 1 live · 1 offline');
    const sent = mockElectronAPI.setWindowTitle.mock.calls.length;
    act(() => { streamsStore.getState().setDelay(0, 3); });
    expect(mockElectronAPI.setWindowTitle).toHaveBeenCalledTimes(sent);
  });

  it('highlighted tiles get an outline at their bounds', async () => {
    await act(async () => { render(<App />); });
    act(() => { uiStore.setState({ highlightSlots: [2] }); });
    expect(screen.getByTestId('tile-highlight-2')).toBeInTheDocument();
  });
});
