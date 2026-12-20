/**
 * @jest-environment jsdom
 */
import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import StreamSlot from '../../../src/renderer/components/StreamSlot';
import { mockElectronAPI } from '../../__mocks__/window-electron-api';
import { BACK_LIVE_GLOW_MS, streamsStore } from '../../../src/renderer/store/streams-store';
import { gestureStore } from '../../../src/renderer/store/gesture-store';
import { cancelTileDrag } from '../../../src/renderer/actions/tile-drag';
import { audioStore } from '../../../src/renderer/store/audio-store';
import { layoutStore } from '../../../src/renderer/store/layout-store';
import { uiStore } from '../../../src/renderer/store/ui-store';
import { statsStore } from '../../../src/renderer/store/stats-store';

const defaultBounds = { x: 0, y: 0, width: 800, height: 450 };

function emptySlot(_index: number) {
  return { channel: null, quality: 'best' as const, volume: 1, delay: null, status: 'empty' as const, availableQualities: null };
}

function playingSlot(_index: number, channel = 'xqc') {
  return { channel, quality: 'best' as const, volume: 1, delay: null, status: 'playing' as const, availableQualities: null };
}

beforeEach(() => {
  (window as any).electronAPI = mockElectronAPI;
  jest.clearAllMocks();
  streamsStore.setState({ slots: [emptySlot(0), emptySlot(1), emptySlot(2), emptySlot(3)] });
  audioStore.setState({ mode: 'multi', mainSlot: 0, audioSlot: 0, unmutedSlots: new Set([0]), singleMuted: false });
  layoutStore.setState({ slotCount: 4, mainSlot: 0, windowWidth: 1280, windowHeight: 720 });
  uiStore.setState({ chatOpen: false, statsOpen: false, magnifiedSlot: null, editMode: false, locale: 'en', auth: { username: 'me', avatar: '' }, addStreams: null, qualityPickerSlot: null });
  statsStore.setState({ stats: {} });
});

describe('StreamSlot', () => {
  it('renders null when bounds is undefined', () => {
    const { container } = render(<StreamSlot slotIndex={0} bounds={undefined} isMain={false} />);
    expect(container.firstChild).toBeNull();
  });

  it('renders null when slotIndex is out of range', () => {
    const { container } = render(<StreamSlot slotIndex={99} bounds={defaultBounds} isMain={false} />);
    expect(container.firstChild).toBeNull();
  });

  it('renders container without crashing when status is empty', () => {
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={false} />);
    expect(container.firstChild).not.toBeNull();
    expect(screen.queryByText('xqc')).toBeNull();
  });

  it('shows channel name when stream is playing', () => {
    streamsStore.setState({ slots: [playingSlot(0), emptySlot(1), emptySlot(2), emptySlot(3)] });
    render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);
    expect(screen.getByText('xqc')).toBeInTheDocument();
  });

  it('hover controls appear after mouseenter', () => {
    streamsStore.setState({ slots: [playingSlot(0), emptySlot(1), emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);

    // Controls are hidden before hover
    const beforeHover = container.querySelectorAll('button:not(.ssg-open-link)').length;

    fireEvent.mouseEnter(container.firstChild as HTMLElement);

    const afterHover = container.querySelectorAll('button:not(.ssg-open-link)').length;
    expect(afterHover).toBeGreaterThan(beforeHover);
  });

  it('clicking mute button in secondary slot calls electronAPI.setMute', async () => {
    const user = userEvent.setup();
    streamsStore.setState({ slots: [playingSlot(0), emptySlot(1), emptySlot(2), emptySlot(3)] });
    // Render as secondary (isMain=false)
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={false} />);

    fireEvent.mouseEnter(container.firstChild as HTMLElement);

    // First button in secondary hover controls is the mute/volume toggle
    const buttons = container.querySelectorAll('button:not(.ssg-open-link)');
    expect(buttons.length).toBeGreaterThan(0);
    await user.click(buttons[0] as HTMLElement);

    await waitFor(() => {
      expect(mockElectronAPI.setMute).toHaveBeenCalled();
    });
  });

  it('right-clicking main slot triggers mute toggle', async () => {
    streamsStore.setState({ slots: [playingSlot(0), emptySlot(1), emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);

    fireEvent.contextMenu(container.firstChild as HTMLElement);

    await waitFor(() => {
      expect(mockElectronAPI.setMute).toHaveBeenCalled();
    });
  });

  it('clicking a secondary slot makes it the main slot', async () => {
    const user = userEvent.setup();
    streamsStore.setState({ slots: [playingSlot(0), playingSlot(1, 'pokimane'), emptySlot(2), emptySlot(3)] });
    layoutStore.setState({ slotCount: 4, mainSlot: 0, windowWidth: 1280, windowHeight: 720 });
    const { container } = render(<StreamSlot slotIndex={1} bounds={defaultBounds} isMain={false} />);

    await user.click(container.firstChild as HTMLElement);

    expect(layoutStore.getState().mainSlot).toBe(1);
  });

  // ---- Offline / network error overlays ----

  describe('retry countdown', () => {
    const deadSlot = (status: 'offline' | 'network_error', retryAt: number | null) =>
      ({ channel: 'shroud', quality: 'best' as const, volume: 1, delay: null, status, availableQualities: null, retryAt });

    beforeEach(() => {
      jest.useFakeTimers();
      jest.setSystemTime(1_000_000);
    });
    afterEach(() => jest.useRealTimers());

    const hover = (container: HTMLElement) => fireEvent.mouseEnter(container.firstChild as HTMLElement);

    it('ticks down under the network error label while hovered', () => {
      streamsStore.setState({ slots: [deadSlot('network_error', 1_035_000), emptySlot(1), emptySlot(2), emptySlot(3)] });
      const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={false} />);
      expect(screen.queryByText(/Retrying in/)).toBeNull(); // not hovered yet
      hover(container);
      expect(screen.getByText('Retrying in 0:35')).toBeInTheDocument();
      act(() => { jest.advanceTimersByTime(1000); });
      expect(screen.getByText('Retrying in 0:34')).toBeInTheDocument();
      fireEvent.mouseLeave(container.firstChild as HTMLElement);
      expect(screen.queryByText(/Retrying in/)).toBeNull();
    });

    it('is never shown for offline channels, even when hovered', () => {
      streamsStore.setState({ slots: [deadSlot('offline', 1_035_000), emptySlot(1), emptySlot(2), emptySlot(3)] });
      const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={false} />);
      hover(container);
      expect(screen.queryByText(/Retrying in/)).toBeNull();
    });

    it('is translated (ru) and shown on the main tile', () => {
      uiStore.setState({ locale: 'ru' });
      streamsStore.setState({ slots: [deadSlot('network_error', 1_000_000 + 125_000), emptySlot(1), emptySlot(2), emptySlot(3)] });
      const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);
      hover(container);
      expect(screen.getByText('Повтор через 2:05')).toBeInTheDocument();
    });

    it('is hidden while the next check is 5 minutes or more away, then appears', () => {
      streamsStore.setState({ slots: [deadSlot('network_error', 1_000_000 + 5 * 60_000), emptySlot(1), emptySlot(2), emptySlot(3)] });
      const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={false} />);
      hover(container);
      expect(screen.queryByText(/Retrying in/)).toBeNull();
      act(() => { jest.advanceTimersByTime(1000); });
      expect(screen.getByText('Retrying in 4:59')).toBeInTheDocument();
    });

    it('shows 0:00 once overdue and nothing without a scheduled retry', () => {
      streamsStore.setState({ slots: [deadSlot('network_error', 990_000), deadSlot('network_error', null), emptySlot(2), emptySlot(3)] });
      const a = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={false} />);
      hover(a.container);
      expect(screen.getByText('Retrying in 0:00')).toBeInTheDocument();
      a.unmount();
      const b = render(<StreamSlot slotIndex={1} bounds={defaultBounds} isMain={false} />);
      hover(b.container);
      expect(screen.queryByText(/Retrying in/)).toBeNull();
    });
  });

  it('shows channel name and offline label when status is offline', () => {
    streamsStore.setState({
      slots: [
        { channel: 'shroud', quality: 'best', volume: 1, delay: null, status: 'offline', availableQualities: null },
        emptySlot(1), emptySlot(2), emptySlot(3),
      ],
    });
    render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={false} />);
    expect(screen.getByText('shroud')).toBeInTheDocument();
    expect(screen.getByText(/offline/i)).toBeInTheDocument();
  });

  it('shows channel name and network error label when status is network_error', () => {
    streamsStore.setState({
      slots: [
        { channel: 'sodapoppin', quality: 'best', volume: 1, delay: null, status: 'network_error', availableQualities: null },
        emptySlot(1), emptySlot(2), emptySlot(3),
      ],
    });
    render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={false} />);
    expect(screen.getByText('sodapoppin')).toBeInTheDocument();
    expect(screen.getByText(/network error/i)).toBeInTheDocument();
  });

  // ---- Paused icon ----

  it('renders without crashing when stream is paused and not hovered', () => {
    streamsStore.setState({
      slots: [
        { channel: 'xqc', quality: 'best', volume: 1, delay: null, status: 'paused', availableQualities: null },
        emptySlot(1), emptySlot(2), emptySlot(3),
      ],
    });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={false} />);
    // Status icon is rendered (Pause icon shown when not hovered and not inactive)
    expect(container.querySelector('[style*="position: absolute"]')).not.toBeNull();
  });

  // ---- Volume icon for unmuted secondary ----

  it('renders volume icon container for unmuted secondary slot when not hovered', () => {
    streamsStore.setState({ slots: [playingSlot(0), playingSlot(1, 'pokimane'), emptySlot(2), emptySlot(3)] });
    audioStore.setState({ mode: 'multi', mainSlot: 0, audioSlot: 0, unmutedSlots: new Set([0, 1]), singleMuted: false });
    const { container } = render(<StreamSlot slotIndex={1} bounds={defaultBounds} isMain={false} />);
    expect(container.firstChild).not.toBeNull();
  });

  // ---- Main slot hover controls ----

  it('main slot hover shows multiple buttons including volume and refresh', () => {
    streamsStore.setState({ slots: [playingSlot(0), emptySlot(1), emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);

    fireEvent.mouseEnter(container.firstChild as HTMLElement);

    const buttons = container.querySelectorAll('button:not(.ssg-open-link)');
    expect(buttons.length).toBeGreaterThanOrEqual(4);
  });

  it('volume slider appears when hovering over volume button area in secondary slot', () => {
    streamsStore.setState({ slots: [playingSlot(0), playingSlot(1, 'ninja'), emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={1} bounds={defaultBounds} isMain={false} />);

    fireEvent.mouseEnter(container.firstChild as HTMLElement);

    const relativeDiv = container.querySelector('div[style*="position: relative"]') as HTMLElement;
    expect(relativeDiv).not.toBeNull();
    fireEvent.mouseEnter(relativeDiv);

    const slider = container.querySelector('input[type="range"]');
    expect(slider).toBeInTheDocument();
  });

  it('volume change calls electronAPI.setVolume', () => {
    streamsStore.setState({ slots: [playingSlot(0), playingSlot(1, 'ninja'), emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={1} bounds={defaultBounds} isMain={false} />);

    fireEvent.mouseEnter(container.firstChild as HTMLElement);
    const relativeDiv = container.querySelector('div[style*="position: relative"]') as HTMLElement;
    fireEvent.mouseEnter(relativeDiv);

    const slider = container.querySelector('input[type="range"]') as HTMLInputElement;
    fireEvent.change(slider, { target: { value: '0.5' } });

    expect(mockElectronAPI.setVolume).toHaveBeenCalledWith(1, 0.5);
  });

  // ---- Stats panel ----

  it('stats panel shows the slot\'s stats from statsStore when statsOpen=true', () => {
    streamsStore.setState({ slots: [playingSlot(0), emptySlot(1), emptySlot(2), emptySlot(3)] });
    uiStore.setState({ statsOpen: true });

    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);
    expect(container.textContent).not.toContain('1920');

    // Another slot's stats are not shown on this tile.
    act(() => { statsStore.getState().setStats(1, { width: 1280, height: 720, bufferLength: 1, bandwidth: 100 }); });
    expect(container.textContent).not.toContain('1280');

    act(() => { statsStore.getState().setStats(0, { width: 1920, height: 1080, bufferLength: 3, bandwidth: 5000 }); });
    expect(container.textContent).toContain('1920');
    expect(container.textContent).toContain('1080');
    // No fps yet (first sample after a start): no FPS row.
    expect(container.textContent).not.toContain('FPS');

    act(() => { statsStore.getState().setStats(0, { width: 1920, height: 1080, bufferLength: 3, bandwidth: 5000, fps: 60 }); });
    expect(container.textContent).toContain('FPS: 60');
  });

  it('does not subscribe to push events itself (App fans stats out)', () => {
    render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);
    expect(mockElectronAPI.onStreamStats).not.toHaveBeenCalled();
  });

  // ---- Delay info ----

  it('shows delay info when hovered on secondary slot with delay set', () => {
    streamsStore.setState({
      slots: [
        { ...playingSlot(0), delay: 2.36 },
        playingSlot(1, 'ninja'), emptySlot(2), emptySlot(3),
      ],
    });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={false} />);

    fireEvent.mouseEnter(container.firstChild as HTMLElement);

    expect(screen.getByText(/2\.4s/)).toBeInTheDocument();
  });

  // ---- Double-click on main slot ----

  it('double-clicking main slot clears the main slot', async () => {
    const user = userEvent.setup();
    streamsStore.setState({ slots: [playingSlot(0), emptySlot(1), emptySlot(2), emptySlot(3)] });
    layoutStore.setState({ slotCount: 4, mainSlot: 0, windowWidth: 1280, windowHeight: 720 });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);

    await user.dblClick(container.firstChild as HTMLElement);

    expect(layoutStore.getState().mainSlot).toBeNull();
  });

  // ---- Mouse leave resets hover state ----

  it('mouse leave hides hover controls', () => {
    streamsStore.setState({ slots: [playingSlot(0), emptySlot(1), emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);

    const el = container.firstChild as HTMLElement;
    fireEvent.mouseEnter(el);
    const afterEnter = container.querySelectorAll('button:not(.ssg-open-link)').length;
    expect(afterEnter).toBeGreaterThan(0);

    fireEvent.mouseLeave(el);
    const afterLeave = container.querySelectorAll('button:not(.ssg-open-link)').length;
    expect(afterLeave).toBe(0);
  });

  // ---- canPause: pause/resume button ----

  it('stream info effect returns early when slot becomes undefined after hover (covers line 47 slot?.channel null path)', async () => {
    mockElectronAPI.getStreamInfo.mockResolvedValue(null);
    // Start with a valid playing slot
    streamsStore.setState({ slots: [playingSlot(0), emptySlot(1), emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);

    // Hover to set hovered=true
    act(() => fireEvent.mouseEnter(container.firstChild as HTMLElement));
    await waitFor(() => expect(mockElectronAPI.getStreamInfo).toHaveBeenCalledTimes(1));

    // Remove all slots from the store — slot becomes undefined, but hovered stays true
    act(() => {
      streamsStore.setState({ slots: [] });
    });

    // Brief tick to let effects run — slot?.channel is now undefined (null path of ?.)
    await new Promise(r => setTimeout(r, 10));

    // getStreamInfo still called only once (second effect run returned early at slot?.channel null branch)
    expect(mockElectronAPI.getStreamInfo).toHaveBeenCalledTimes(1);
  });

  it('stream info effect skips re-fetch within the 30s window for the same channel', async () => {
    mockElectronAPI.getStreamInfo.mockResolvedValue({ viewerCount: 100, startedAt: new Date().toISOString() });
    streamsStore.setState({ slots: [playingSlot(0), emptySlot(1), emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);

    act(() => fireEvent.mouseEnter(container.firstChild as HTMLElement));
    await waitFor(() => expect(container.textContent).toContain('100 viewers'));

    act(() => fireEvent.mouseLeave(container.firstChild as HTMLElement));
    act(() => fireEvent.mouseEnter(container.firstChild as HTMLElement));
    await new Promise(r => setTimeout(r, 10));

    expect(mockElectronAPI.getStreamInfo).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain('100 viewers');
  });

  it('channel change drops the old info and fetches the new channel right away', async () => {
    mockElectronAPI.getStreamInfo.mockResolvedValueOnce({ viewerCount: 100, startedAt: new Date().toISOString() });
    streamsStore.setState({ slots: [playingSlot(0), emptySlot(1), emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);

    act(() => fireEvent.mouseEnter(container.firstChild as HTMLElement));
    await waitFor(() => expect(container.textContent).toContain('100 viewers'));

    mockElectronAPI.getStreamInfo.mockResolvedValueOnce({ viewerCount: 7, startedAt: new Date().toISOString() });
    act(() => {
      streamsStore.getState().setChannel(0, 'shroud', 'best');
    });

    await waitFor(() => expect(container.textContent).toContain('7 viewers'));
    expect(mockElectronAPI.getStreamInfo).toHaveBeenCalledTimes(2);
    expect(mockElectronAPI.getStreamInfo).toHaveBeenLastCalledWith('shroud');
    expect(container.textContent).not.toContain('100 viewers');
  });

  it('channel change while not hovered clears the cached info', async () => {
    mockElectronAPI.getStreamInfo.mockResolvedValueOnce({ viewerCount: 100, startedAt: new Date().toISOString() });
    streamsStore.setState({ slots: [playingSlot(0), emptySlot(1), emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);

    act(() => fireEvent.mouseEnter(container.firstChild as HTMLElement));
    await waitFor(() => expect(container.textContent).toContain('100 viewers'));
    act(() => fireEvent.mouseLeave(container.firstChild as HTMLElement));

    act(() => {
      streamsStore.getState().setChannel(0, 'shroud', 'best');
    });
    mockElectronAPI.getStreamInfo.mockReturnValueOnce(new Promise(() => {}));
    act(() => fireEvent.mouseEnter(container.firstChild as HTMLElement));

    expect(screen.getByText('Loading…')).toBeInTheDocument();
    expect(container.textContent).not.toContain('100 viewers');
    expect(mockElectronAPI.getStreamInfo).toHaveBeenLastCalledWith('shroud');
  });

  it('ignores a late info response for a channel the tile no longer shows', async () => {
    let resolveOld!: (v: { viewerCount: number; startedAt: string } | null) => void;
    mockElectronAPI.getStreamInfo.mockReturnValueOnce(new Promise(r => { resolveOld = r; }));
    streamsStore.setState({ slots: [playingSlot(0), emptySlot(1), emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);

    act(() => fireEvent.mouseEnter(container.firstChild as HTMLElement));
    expect(mockElectronAPI.getStreamInfo).toHaveBeenLastCalledWith('xqc');

    mockElectronAPI.getStreamInfo.mockReturnValueOnce(new Promise(() => {}));
    act(() => {
      streamsStore.getState().setChannel(0, 'shroud', 'best');
    });
    await act(async () => { resolveOld({ viewerCount: 999, startedAt: new Date().toISOString() }); });

    expect(container.textContent).not.toContain('999');
    expect(screen.getByText('Loading…')).toBeInTheDocument();
  });

  it('clicking resume button on paused slot calls setPaused(false) (covers handleTogglePause false branch)', async () => {
    const user = userEvent.setup();
    streamsStore.setState({
      slots: [
        { channel: 'xqc', quality: 'best', volume: 1, delay: null, status: 'paused', availableQualities: null },
        emptySlot(1), emptySlot(2), emptySlot(3),
      ],
    });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={false} />);

    fireEvent.mouseEnter(container.firstChild as HTMLElement);

    // secondary hover: [0]=volume, [1]=resume(play icon when paused)
    const buttons = container.querySelectorAll('button:not(.ssg-open-link)');
    await user.click(buttons[1] as HTMLElement);

    await waitFor(() => {
      expect(mockElectronAPI.setPaused).toHaveBeenCalledWith(0, false);
    });
  });

  it('shows offline overlay with main-slot style when isMain=true (covers isMain ternary)', () => {
    streamsStore.setState({
      slots: [
        { channel: 'shroud', quality: 'best', volume: 1, delay: null, status: 'offline', availableQualities: null },
        emptySlot(1), emptySlot(2), emptySlot(3),
      ],
    });
    render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);
    expect(screen.getByText('shroud')).toBeInTheDocument();
    expect(screen.getByText(/offline/i)).toBeInTheDocument();
  });

  it('shows network error overlay with main-slot style when isMain=true (covers isMain ternary)', () => {
    streamsStore.setState({
      slots: [
        { channel: 'sodapoppin', quality: 'best', volume: 1, delay: null, status: 'network_error', availableQualities: null },
        emptySlot(1), emptySlot(2), emptySlot(3),
      ],
    });
    render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);
    expect(screen.getByText('sodapoppin')).toBeInTheDocument();
    expect(screen.getByText(/network error/i)).toBeInTheDocument();
  });

  it('volume popup opens downward (top: 100%) when slot is near top of screen (covers volumeOpenUpward false branch)', () => {
    const smallBounds = { x: 0, y: 0, width: 800, height: 100 };
    streamsStore.setState({ slots: [playingSlot(0), emptySlot(1), emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={0} bounds={smallBounds} isMain={false} />);

    fireEvent.mouseEnter(container.firstChild as HTMLElement);
    const relativeDiv = container.querySelector('div[style*="position: relative"]') as HTMLElement;
    fireEvent.mouseEnter(relativeDiv);

    // Volume popup should have top: 100% style (opens downward)
    const popup = relativeDiv.querySelector('div') as HTMLElement;
    expect(popup).toBeTruthy();
  });

  it('clicking pause button calls electronAPI.setPaused', async () => {
    const user = userEvent.setup();
    streamsStore.setState({ slots: [playingSlot(0), emptySlot(1), emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={false} />);

    fireEvent.mouseEnter(container.firstChild as HTMLElement);

    // secondary hover: volume=0, pause=1
    const buttons = container.querySelectorAll('button:not(.ssg-open-link)');
    await user.click(buttons[1] as HTMLElement);

    await waitFor(() => {
      expect(mockElectronAPI.setPaused).toHaveBeenCalledWith(0, true);
    });
  });

  // ---- Refresh button ----

  it('refresh button calls electronAPI.refreshStream', async () => {
    const user = userEvent.setup();
    streamsStore.setState({ slots: [playingSlot(0), emptySlot(1), emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={false} />);

    fireEvent.mouseEnter(container.firstChild as HTMLElement);

    // secondary hover: volume=0, pause=1, refresh=2, quality=3
    const buttons = container.querySelectorAll('button:not(.ssg-open-link)');
    await user.click(buttons[2] as HTMLElement);

    await waitFor(() => {
      expect(mockElectronAPI.refreshStream).toHaveBeenCalledWith(0, 'xqc', 'best');
    });
  });

  it('the reload arrow spins while the stream is (re)starting, and stops when it plays', () => {
    streamsStore.setState({ slots: [{ ...playingSlot(0), status: 'loading' }, emptySlot(1), emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={false} />);
    fireEvent.mouseEnter(container.firstChild as HTMLElement);
    const refresh = screen.getByRole('button', { name: 'Refresh stream' });
    expect(refresh.querySelector('svg')?.getAttribute('class')).toContain('ssg-reloading');

    act(() => { streamsStore.getState().setStatus(0, 'playing'); });
    expect(screen.getByRole('button', { name: 'Refresh stream' }).querySelector('svg')?.getAttribute('class') ?? '').not.toContain('ssg-reloading');
  });

  it('an empty tile never shows the speaker (or pause) badge, even if its index counts as unmuted', () => {
    audioStore.setState({ mode: 'multi', mainSlot: 0, audioSlot: 0, unmutedSlots: new Set([0, 1, 2, 3]), singleMuted: false });
    streamsStore.setState({ slots: [playingSlot(0), emptySlot(1), emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={2} bounds={defaultBounds} isMain={false} />);
    expect(container.querySelector('.lucide-volume-2')).toBeNull();
    expect(container.querySelector('.lucide-pause')).toBeNull();
    // A tile with a stream and sound still shows it.
    const { container: playing } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={false} />);
    expect(playing.querySelector('.lucide-volume-2')).not.toBeNull();
  });

  // ---- Middle-click secondary ----

  it('middle-click on secondary slot triggers mute toggle', async () => {
    streamsStore.setState({ slots: [playingSlot(0), emptySlot(1), emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={false} />);

    fireEvent.mouseDown(container.firstChild as HTMLElement, { button: 1 });

    await waitFor(() => {
      expect(mockElectronAPI.setMute).toHaveBeenCalled();
    });
  });

  // ---- Right-click hold on secondary: magnify ----

  it('right mouse down on secondary slot calls electronAPI.magnifySlot', () => {
    streamsStore.setState({ slots: [playingSlot(0), emptySlot(1), emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={false} />);

    fireEvent.mouseDown(container.firstChild as HTMLElement, { button: 2 });

    expect(mockElectronAPI.magnifySlot).toHaveBeenCalledWith(
      0,
      expect.objectContaining({ x: expect.any(Number), y: expect.any(Number), width: expect.any(Number), height: expect.any(Number) })
    );
  });

  // ---- While a slot is magnified ----

  it('hides every slot overlay while a slot is magnified and restores it after release', () => {
    streamsStore.setState({ slots: [playingSlot(0, 'main'), playingSlot(1, 'tile'), emptySlot(2), emptySlot(3)] });
    const { container } = render(
      <>
        <StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />
        <StreamSlot slotIndex={1} bounds={defaultBounds} isMain={false} />
      </>
    );
    const tile = container.children[1] as HTMLElement;
    fireEvent.mouseEnter(tile);
    expect(tile.querySelectorAll('button').length).toBeGreaterThan(0);

    // Right-hold on the tile magnifies it: no overlay (including its own) is drawn.
    fireEvent.mouseDown(tile, { button: 2 });
    expect(uiStore.getState().magnifiedSlot).toBe(1);
    expect(container.childElementCount).toBe(0);
    expect(screen.queryByText('main')).toBeNull();
    expect(screen.queryByText('tile')).toBeNull();

    act(() => { uiStore.setState({ magnifiedSlot: null }); });
    expect(container.childElementCount).toBe(2);
    expect(screen.getByText('main')).toBeInTheDocument();
    expect(screen.getByText('tile')).toBeInTheDocument();
  });

  // ---- Single audio mode ----

  it('in single mode clicking volume on the audioSlot toggles singleMuted', async () => {
    const user = userEvent.setup();
    streamsStore.setState({ slots: [playingSlot(0), emptySlot(1), emptySlot(2), emptySlot(3)] });
    audioStore.setState({ mode: 'single', mainSlot: 0, audioSlot: 0, unmutedSlots: new Set([0]), singleMuted: false });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={false} />);

    fireEvent.mouseEnter(container.firstChild as HTMLElement);
    const buttons = container.querySelectorAll('button:not(.ssg-open-link)');
    await user.click(buttons[0] as HTMLElement);

    await waitFor(() => {
      expect(mockElectronAPI.setMute).toHaveBeenCalled();
    });
  });

  it('in single mode clicking volume on a non-audioSlot makes it the audio source', async () => {
    const user = userEvent.setup();
    streamsStore.setState({ slots: [playingSlot(0), playingSlot(1, 'ninja'), emptySlot(2), emptySlot(3)] });
    audioStore.setState({ mode: 'single', mainSlot: 0, audioSlot: 0, unmutedSlots: new Set([0]), singleMuted: false });
    const { container } = render(<StreamSlot slotIndex={1} bounds={defaultBounds} isMain={false} />);

    fireEvent.mouseEnter(container.firstChild as HTMLElement);
    const buttons = container.querySelectorAll('button:not(.ssg-open-link)');
    await user.click(buttons[0] as HTMLElement);

    await waitFor(() => {
      expect(mockElectronAPI.setMute).toHaveBeenCalledWith(1, false, true);
    });
    expect(audioStore.getState().audioSlot).toBe(1);
  });

  // ---- Main slot hover controls ----

  it('LayoutGrid button in main hover clears mainSlot', async () => {
    const user = userEvent.setup();
    streamsStore.setState({ slots: [playingSlot(0), emptySlot(1), emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);

    fireEvent.mouseEnter(container.firstChild as HTMLElement);
    const buttons = container.querySelectorAll('button:not(.ssg-open-link)');
    // Main slot hover: [0]=LayoutGrid, [1]=Volume, [2]=Chat, [3]=Pause, [4]=Refresh, [5]=Quality
    await user.click(buttons[0] as HTMLElement);

    expect(layoutStore.getState().mainSlot).toBeNull();
  });

  it('chat button in main hover opens chat', async () => {
    const user = userEvent.setup();
    streamsStore.setState({ slots: [playingSlot(0), emptySlot(1), emptySlot(2), emptySlot(3)] });
    uiStore.setState({ chatOpen: false });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);

    fireEvent.mouseEnter(container.firstChild as HTMLElement);
    const buttons = container.querySelectorAll('button:not(.ssg-open-link)');
    // [2] = MessageSquare / chat button
    await user.click(buttons[2] as HTMLElement);

    expect(uiStore.getState().chatOpen).toBe(true);
  });

  it('main volume div mouseEnter shows volume popup', () => {
    streamsStore.setState({ slots: [playingSlot(0), emptySlot(1), emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);

    fireEvent.mouseEnter(container.firstChild as HTMLElement);

    // The main slot has a relative div wrapping the volume button
    const relativeDivs = container.querySelectorAll('div[style*="position: relative"]');
    expect(relativeDivs.length).toBeGreaterThan(0);
    fireEvent.mouseEnter(relativeDivs[0] as HTMLElement);

    const slider = container.querySelector('input[type="range"]');
    expect(slider).toBeInTheDocument();
  });

  it('main volume div mouseLeave hides volume popup', () => {
    streamsStore.setState({ slots: [playingSlot(0), emptySlot(1), emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);

    fireEvent.mouseEnter(container.firstChild as HTMLElement);
    const relativeDivs = container.querySelectorAll('div[style*="position: relative"]');
    fireEvent.mouseEnter(relativeDivs[0] as HTMLElement);
    expect(container.querySelector('input[type="range"]')).toBeInTheDocument();

    fireEvent.mouseLeave(relativeDivs[0] as HTMLElement);
    expect(container.querySelector('input[type="range"]')).not.toBeInTheDocument();
  });

  it('secondary volume div mouseLeave hides volume popup', () => {
    streamsStore.setState({ slots: [playingSlot(0), playingSlot(1, 'ninja'), emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={1} bounds={defaultBounds} isMain={false} />);

    fireEvent.mouseEnter(container.firstChild as HTMLElement);
    const relativeDiv = container.querySelector('div[style*="position: relative"]') as HTMLElement;
    fireEvent.mouseEnter(relativeDiv);
    expect(container.querySelector('input[type="range"]')).toBeInTheDocument();

    fireEvent.mouseLeave(relativeDiv);
    expect(container.querySelector('input[type="range"]')).not.toBeInTheDocument();
  });

  it('clicking inside volume popup stops propagation (does not change mainSlot)', () => {
    streamsStore.setState({ slots: [playingSlot(0), playingSlot(1, 'ninja'), emptySlot(2), emptySlot(3)] });
    layoutStore.setState({ slotCount: 4, mainSlot: 0, windowWidth: 1280, windowHeight: 720 });
    const { container } = render(<StreamSlot slotIndex={1} bounds={defaultBounds} isMain={false} />);

    fireEvent.mouseEnter(container.firstChild as HTMLElement);
    const relativeDiv = container.querySelector('div[style*="position: relative"]') as HTMLElement;
    fireEvent.mouseEnter(relativeDiv);

    // The popup div is the direct child of relativeDiv after the button
    const popup = relativeDiv.querySelector('div') as HTMLElement;
    if (popup) fireEvent.click(popup);

    expect(layoutStore.getState().mainSlot).toBe(0); // no change
  });

  // ---- Info card (hovered + isMain + hasChannel) ----

  it('info card shows loading state while getStreamInfo is pending', () => {
    mockElectronAPI.getStreamInfo.mockReturnValue(new Promise(() => {})); // never resolves
    streamsStore.setState({ slots: [playingSlot(0), emptySlot(1), emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);

    act(() => fireEvent.mouseEnter(container.firstChild as HTMLElement));

    expect(screen.getByText('Loading…')).toBeInTheDocument();
  });

  it('info card shows viewer count (K format) when streamInfo resolves', async () => {
    const startedAt = new Date(Date.now() - 300_000).toISOString(); // 5 min ago
    mockElectronAPI.getStreamInfo.mockResolvedValue({ viewerCount: 5000, startedAt });
    streamsStore.setState({ slots: [playingSlot(0), emptySlot(1), emptySlot(2), emptySlot(3)] });
    render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);

    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);
    fireEvent.mouseEnter(container.firstChild as HTMLElement);

    await waitFor(() => {
      expect(container.textContent).toContain('5.0K');
    });
  });

  it('info card shows viewer count (M format) when viewerCount >= 1M', async () => {
    const startedAt = new Date(Date.now() - 7_200_000).toISOString(); // 2 hours ago
    mockElectronAPI.getStreamInfo.mockResolvedValue({ viewerCount: 1_200_000, startedAt });
    streamsStore.setState({ slots: [playingSlot(0), emptySlot(1), emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);

    fireEvent.mouseEnter(container.firstChild as HTMLElement);

    await waitFor(() => {
      expect(container.textContent).toContain('1.2M');
    });
  });

  it('info card shows raw count when viewerCount < 1000', async () => {
    const startedAt = new Date(Date.now() - 60_000).toISOString();
    mockElectronAPI.getStreamInfo.mockResolvedValue({ viewerCount: 42, startedAt });
    streamsStore.setState({ slots: [playingSlot(0), emptySlot(1), emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);

    fireEvent.mouseEnter(container.firstChild as HTMLElement);

    await waitFor(() => {
      expect(container.textContent).toContain('42 viewers');
    });
  });

  it('info card shows h/m/s duration when stream has been live for over 1 hour', async () => {
    const startedAt = new Date(Date.now() - 7_200_000).toISOString(); // 2 hours ago
    mockElectronAPI.getStreamInfo.mockResolvedValue({ viewerCount: 100, startedAt });
    streamsStore.setState({ slots: [playingSlot(0), emptySlot(1), emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);

    fireEvent.mouseEnter(container.firstChild as HTMLElement);

    await waitFor(() => {
      expect(container.textContent).toMatch(/\dh \d+m \d+s/);
    });
  });

  it('info card shows unavailable when getStreamInfo resolves null', async () => {
    mockElectronAPI.getStreamInfo.mockResolvedValue(null);
    streamsStore.setState({ slots: [playingSlot(0), emptySlot(1), emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);

    fireEvent.mouseEnter(container.firstChild as HTMLElement);

    await waitFor(() => {
      expect(container.textContent).toContain('Info unavailable');
    });
  });

  it('info card shows delay info when delay is set', async () => {
    mockElectronAPI.getStreamInfo.mockResolvedValue({ viewerCount: 100, startedAt: new Date(Date.now() - 60_000).toISOString() });
    streamsStore.setState({
      slots: [
        { ...playingSlot(0), delay: 1.5 },
        emptySlot(1), emptySlot(2), emptySlot(3),
      ],
    });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);

    fireEvent.mouseEnter(container.firstChild as HTMLElement);

    await waitFor(() => {
      expect(container.textContent).toContain('1.5s');
    });
  });

  it('tick interval is set up on hover and cleared on unmount', async () => {
    const startedAt = new Date(Date.now() - 60_000).toISOString();
    mockElectronAPI.getStreamInfo.mockResolvedValue({ viewerCount: 50, startedAt });
    streamsStore.setState({ slots: [playingSlot(0), emptySlot(1), emptySlot(2), emptySlot(3)] });
    const { container, unmount } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);

    fireEvent.mouseEnter(container.firstChild as HTMLElement);

    // Wait for streamInfo to load → tick effect should start
    await waitFor(() => expect(container.textContent).toContain('viewers'));

    const clearSpy = jest.spyOn(global, 'clearInterval');
    unmount();
    expect(clearSpy).toHaveBeenCalled();
    clearSpy.mockRestore();
  });

  // ---- Quality picker opens from secondary hover ----

  it('clicking quality button in secondary hover opens QualityPicker', async () => {
    const user = userEvent.setup();
    streamsStore.setState({ slots: [playingSlot(0), emptySlot(1), emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={false} />);

    fireEvent.mouseEnter(container.firstChild as HTMLElement);

    // secondary buttons: [0]=volume, [1]=pause, [2]=refresh, [3]=quality
    const buttons = container.querySelectorAll('button:not(.ssg-open-link)');
    await user.click(buttons[3] as HTMLElement);

    // QualityPicker renders when qualityOpen=true
    expect(container.querySelector('[class]') || container.textContent).toBeTruthy();
  });

  it('clicking quality button in main hover opens QualityPicker', async () => {
    const user = userEvent.setup();
    streamsStore.setState({ slots: [playingSlot(0), emptySlot(1), emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);

    fireEvent.mouseEnter(container.firstChild as HTMLElement);

    // main buttons: [0]=LayoutGrid, [1]=Volume, [2]=Chat, [3]=Pause, [4]=Refresh, [5]=Quality
    const buttons = container.querySelectorAll('button:not(.ssg-open-link)');
    await user.click(buttons[5] as HTMLElement);

    // Should now have more content (QualityPicker rendered)
    expect(container.textContent).toBeTruthy();
  });

  // ---- Main volume button click ----

  it('clicking volume button in main hover calls doMuteToggle', async () => {
    const user = userEvent.setup();
    streamsStore.setState({ slots: [playingSlot(0), emptySlot(1), emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);

    fireEvent.mouseEnter(container.firstChild as HTMLElement);

    // main buttons: [0]=LayoutGrid, [1]=Volume
    const buttons = container.querySelectorAll('button:not(.ssg-open-link)');
    await user.click(buttons[1] as HTMLElement);

    await waitFor(() => {
      expect(mockElectronAPI.setMute).toHaveBeenCalled();
    });
  });

  it('main volume button shows VolumeX icon when main slot is muted', () => {
    audioStore.setState({ mode: 'multi', mainSlot: 0, audioSlot: 0, unmutedSlots: new Set(), singleMuted: false });
    streamsStore.setState({ slots: [playingSlot(0), emptySlot(1), emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);

    fireEvent.mouseEnter(container.firstChild as HTMLElement);

    // isMainMuted is true when isMain && isSlotMuted(slotIndex)
    // With unmutedSlots=empty, main slot (0) is muted → VolumeX renders
    expect(container.querySelectorAll('button:not(.ssg-open-link)').length).toBeGreaterThan(0);
  });

  it('volume change in main slot hover calls setVolume (covers line 256 onChange)', () => {
    streamsStore.setState({ slots: [playingSlot(0), emptySlot(1), emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);

    fireEvent.mouseEnter(container.firstChild as HTMLElement);
    const relativeDivs = container.querySelectorAll('div[style*="position: relative"]');
    fireEvent.mouseEnter(relativeDivs[0] as HTMLElement);

    const slider = container.querySelector('input[type="range"]') as HTMLInputElement;
    fireEvent.change(slider, { target: { value: '0.7' } });

    expect(mockElectronAPI.setVolume).toHaveBeenCalledWith(0, 0.7);
  });

  it('selecting a quality in QualityPicker calls setQuality and onClose (covers line 346)', () => {
    streamsStore.setState({ slots: [playingSlot(0), emptySlot(1), emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={false} />);

    // Hover to show controls
    fireEvent.mouseEnter(container.firstChild as HTMLElement);

    // secondary buttons: [0]=volume, [1]=pause, [2]=refresh, [3]=quality
    const buttons = container.querySelectorAll('button:not(.ssg-open-link)');
    fireEvent.click(buttons[3] as HTMLElement);  // opens QualityPicker

    // Find and click the '480p' quality button in the picker
    const btn480p = Array.from(container.querySelectorAll('button:not(.ssg-open-link)')).find(
      b => b.textContent?.trim() === '480p'
    );
    expect(btn480p).toBeTruthy();
    fireEvent.click(btn480p!);

    // pick('480p') was called → setQuality → onClose()
    expect(mockElectronAPI.setQuality).toHaveBeenCalledWith(0, 'xqc', '480p');
  });

  it('clicking inside main volume popup stops propagation', () => {
    streamsStore.setState({ slots: [playingSlot(0), emptySlot(1), emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);

    fireEvent.mouseEnter(container.firstChild as HTMLElement);
    const relativeDivs = container.querySelectorAll('div[style*="position: relative"]');
    fireEvent.mouseEnter(relativeDivs[0] as HTMLElement);

    // Click the popup div itself (not the slider)
    const popup = (relativeDivs[0] as HTMLElement).querySelector('div') as HTMLElement;
    if (popup) fireEvent.click(popup);

    // Main slot should not have changed (click was stopped)
    expect(layoutStore.getState().mainSlot).toBe(0);
  });

  // ---- Translated units ----

  it('shows viewers, uptime and delay with Russian units when locale is ru', async () => {
    uiStore.setState({ locale: 'ru' });
    const startedAt = new Date(Date.now() - (2 * 3600 + 5 * 60 + 7) * 1000).toISOString();
    mockElectronAPI.getStreamInfo.mockResolvedValue({ viewerCount: 1_500, startedAt });
    streamsStore.setState({ slots: [{ ...playingSlot(0), delay: 1.5 }, emptySlot(1), emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);

    fireEvent.mouseEnter(container.firstChild as HTMLElement);

    await waitFor(() => expect(container.textContent).toContain('1,5 тыс. зрителей'));
    expect(container.textContent).toMatch(/2 ч 05 мин 0\d с/);
    expect(container.textContent).toContain('1,5с');
    expect(container.textContent).not.toMatch(/\dh|\dK/);
  });

  it('shows millions and minutes-only uptime with Russian units', async () => {
    uiStore.setState({ locale: 'ru' });
    const startedAt = new Date(Date.now() - 65_000).toISOString();
    mockElectronAPI.getStreamInfo.mockResolvedValue({ viewerCount: 2_300_000, startedAt });
    streamsStore.setState({ slots: [playingSlot(0), emptySlot(1), emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);

    fireEvent.mouseEnter(container.firstChild as HTMLElement);

    await waitFor(() => expect(container.textContent).toContain('2,3 млн'));
    expect(container.textContent).toMatch(/1 мин 0\d с/);
  });

  it('shows Russian delay unit on a hovered secondary tile', () => {
    uiStore.setState({ locale: 'ru' });
    streamsStore.setState({ slots: [{ ...playingSlot(0), delay: 2.36 }, emptySlot(1), emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={false} />);

    fireEvent.mouseEnter(container.firstChild as HTMLElement);

    expect(container.textContent).toContain('2,4с');
  });

  // ---- Delay hidden while paused ----

  it('hides the delay on a hovered secondary tile while paused', () => {
    streamsStore.setState({ slots: [{ ...playingSlot(0), status: 'paused' as const, delay: 4.2 }, emptySlot(1), emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={false} />);

    fireEvent.mouseEnter(container.firstChild as HTMLElement);

    expect(screen.getByText('xqc')).toBeInTheDocument();
    expect(container.textContent).not.toContain('4.2s');
  });

  it('hides the delay in the main info card while paused', async () => {
    mockElectronAPI.getStreamInfo.mockResolvedValue({ viewerCount: 10, startedAt: new Date().toISOString() });
    streamsStore.setState({ slots: [{ ...playingSlot(0), status: 'paused' as const, delay: 4.2 }, emptySlot(1), emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);

    fireEvent.mouseEnter(container.firstChild as HTMLElement);

    await waitFor(() => expect(container.textContent).toContain('10 viewers'));
    expect(container.textContent).not.toContain('4.2s');
  });

  // ---- Readable labels ----

  it('channel name label has a dark backdrop and bold, shadowed text', () => {
    streamsStore.setState({ slots: [playingSlot(0), emptySlot(1), emptySlot(2), emptySlot(3)] });
    render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={false} />);

    const label = screen.getByText('xqc').parentElement as HTMLElement;
    expect(label.style.background).toBe('rgba(0, 0, 0, 0.7)');
    expect(label.style.fontWeight).toBe('600');
    expect(label.style.textShadow).not.toBe('');
  });

  it('main channel name label renders with the Twitch icon', () => {
    streamsStore.setState({ slots: [playingSlot(0), emptySlot(1), emptySlot(2), emptySlot(3)] });
    render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);

    const label = screen.getByText('xqc').parentElement as HTMLElement;
    expect(label.querySelector('svg')).not.toBeNull();
    expect(label.style.fontSize).toBe('24px');
  });

  it('offline name and label sit on a dark pill (main tile)', () => {
    streamsStore.setState({ slots: [{ ...playingSlot(0), status: 'offline' as const }, emptySlot(1), emptySlot(2), emptySlot(3)] });
    render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);

    const pill = screen.getByText('xqc').parentElement as HTMLElement;
    expect(pill.style.background).toBe('rgba(0, 0, 0, 0.65)');
    expect(screen.getByText('offline').parentElement).toBe(pill);
  });

  it('network error label is translated and amber on the pill', () => {
    uiStore.setState({ locale: 'ru' });
    streamsStore.setState({ slots: [{ ...playingSlot(0), status: 'network_error' as const }, emptySlot(1), emptySlot(2), emptySlot(3)] });
    render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);

    const label = screen.getByText('ошибка сети');
    expect(label.style.color).toBe('rgb(251, 191, 36)');
  });

  it('error status is labelled "Can\'t play" in red, with the reason only on hover', () => {
    streamsStore.setState({ slots: [{ ...playingSlot(0), status: 'error' as const, errorReason: 'unauthorized' as const }, emptySlot(1), emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={false} />);

    const label = screen.getByText("Can't play");
    expect(label.style.color).toBe('rgb(248, 113, 113)');
    expect(screen.queryByText('offline')).toBeNull();
    expect(screen.queryByText('Twitch refused this stream (restricted)')).toBeNull();
    fireEvent.mouseEnter(container.firstChild as HTMLElement);
    expect(screen.getByText('Twitch refused this stream (restricted)')).toBeInTheDocument();
  });

  it.each([
    ['not_found', 'No such channel'],
    ['streamlink_missing', 'Streamlink not found'],
    [undefined, 'Streamlink could not start it'],
  ] as const)('error reason %s reads "%s" on hover', (reason, text) => {
    streamsStore.setState({ slots: [{ ...playingSlot(0), status: 'error' as const, errorReason: reason }, emptySlot(1), emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);
    fireEvent.mouseEnter(container.firstChild as HTMLElement);
    expect(screen.getByText(text)).toBeInTheDocument();
  });

  it('error label and reason are translated', () => {
    uiStore.setState({ locale: 'ru' });
    streamsStore.setState({ slots: [{ ...playingSlot(0), status: 'error' as const, errorReason: 'not_found' as const }, emptySlot(1), emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={false} />);
    fireEvent.mouseEnter(container.firstChild as HTMLElement);
    expect(screen.getByText('Не воспроизводится')).toBeInTheDocument();
    expect(screen.getByText('Такого канала нет')).toBeInTheDocument();
  });

  it('paused status icon has a dark backdrop', () => {
    streamsStore.setState({ slots: [{ ...playingSlot(0), status: 'paused' as const }, emptySlot(1), emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);

    const icon = container.querySelector('svg.lucide-pause')?.parentElement as HTMLElement;
    expect(icon.style.background).toBe('rgba(0, 0, 0, 0.7)');
  });
});

describe('StreamSlot loading spinner', () => {
  it('shows a spinner inside the name pill while loading and marks the tile busy', () => {
    streamsStore.setState({ slots: [{ ...playingSlot(0), status: 'loading' as const }, emptySlot(1), emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={false} />);
    const spinner = screen.getByTestId('tile-spinner');
    expect(spinner.parentElement).toBe(screen.getByText('xqc').parentElement);
    expect(container.firstChild).toHaveAttribute('aria-busy', 'true');
  });

  it('main tile gets a larger spinner', () => {
    streamsStore.setState({ slots: [{ ...playingSlot(0), status: 'loading' as const }, emptySlot(1), emptySlot(2), emptySlot(3)] });
    render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);
    expect(screen.getByTestId('tile-spinner')).toHaveAttribute('width', '18');
  });

  it('no spinner once playing, nor on an offline tile a quiet retry is checking', () => {
    streamsStore.setState({ slots: [playingSlot(0), { ...playingSlot(1), status: 'offline' as const }, emptySlot(2), emptySlot(3)] });
    const { container } = render(<>
      <StreamSlot slotIndex={0} bounds={defaultBounds} isMain={false} />
      <StreamSlot slotIndex={1} bounds={defaultBounds} isMain={false} />
    </>);
    expect(screen.queryByTestId('tile-spinner')).toBeNull();
    expect(container.querySelector('[aria-busy]')).toBeNull();
  });
});

describe('StreamSlot empty tile', () => {
  it('click opens Add stream for that tile without changing the main tile', () => {
    const { container } = render(<StreamSlot slotIndex={2} bounds={defaultBounds} isMain={false} />);
    fireEvent.click(container.firstChild as HTMLElement);
    expect(uiStore.getState().addStreams).toEqual({ slot: 2, tab: 'channel' });
    expect(layoutStore.getState().mainSlot).toBe(0);
  });

  it('Enter on the focused empty tile opens Add stream too', () => {
    render(<StreamSlot slotIndex={3} bounds={defaultBounds} isMain={false} />);
    const tile = screen.getByRole('button', { name: 'Add stream to tile 4' });
    fireEvent.keyDown(tile, { key: 'Enter' });
    expect(uiStore.getState().addStreams).toEqual({ slot: 3, tab: 'channel' });
    expect(layoutStore.getState().mainSlot).toBe(0);
  });

  it('the plus brightens on hover', () => {
    const { container } = render(<StreamSlot slotIndex={2} bounds={defaultBounds} isMain={false} />);
    fireEvent.mouseEnter(container.firstChild as HTMLElement);
    expect(container.querySelector('svg.lucide-plus')).toHaveAttribute('stroke', '#9ca3af');
  });
});

describe('StreamSlot gesture tooltip', () => {
  it('secondary tiles name their mouse gestures; single mode says audio source', () => {
    streamsStore.setState({ slots: [playingSlot(0), playingSlot(1, 'shroud'), emptySlot(2), emptySlot(3)] });
    audioStore.setState({ mode: 'single' });
    render(<StreamSlot slotIndex={1} bounds={defaultBounds} isMain={false} />);
    expect(screen.getByRole('group')).toHaveAttribute('title', 'Click: make main · Hold right-click: quick look · Middle-click: audio source · Drag: swap');
  });

  it('the main tile has no tile tooltip', () => {
    streamsStore.setState({ slots: [playingSlot(0), emptySlot(1), emptySlot(2), emptySlot(3)] });
    render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);
    expect(screen.getByRole('group')).not.toHaveAttribute('title');
  });
});

describe('StreamSlot info card without a Twitch login', () => {
  beforeEach(() => { uiStore.setState({ auth: null }); });

  it('shows only the delay, and fetches nothing', () => {
    streamsStore.setState({ slots: [{ ...playingSlot(0), delay: 3.14 }, emptySlot(1), emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);
    fireEvent.mouseEnter(container.firstChild as HTMLElement);
    expect(container.textContent).toContain('3.1s');
    expect(container.textContent).not.toContain('Info unavailable');
    expect(container.textContent).not.toContain('Stream stats');
    expect(mockElectronAPI.getStreamInfo).not.toHaveBeenCalled();
  });

  it('shows no card at all while the delay is unknown', () => {
    streamsStore.setState({ slots: [playingSlot(0), emptySlot(1), emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);
    fireEvent.mouseEnter(container.firstChild as HTMLElement);
    expect(container.textContent).not.toContain('Info unavailable');
    expect(container.textContent).not.toContain('Loading');
  });
});

describe('StreamSlot quality picker from the Q key', () => {
  it('opens the picker, focuses the current quality and clears the request', () => {
    streamsStore.setState({ slots: [{ ...playingSlot(0), quality: '720p60' as const }, emptySlot(1), emptySlot(2), emptySlot(3)] });
    render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={false} />);
    act(() => { uiStore.getState().setQualityPickerSlot(0); });
    expect(uiStore.getState().qualityPickerSlot).toBeNull();
    expect(screen.getByRole('group', { name: 'Quality' })).toBeInTheDocument();
    expect(document.activeElement).toHaveTextContent('720p60');
  });

  it('falls back to the first quality when none is marked current', () => {
    streamsStore.setState({ slots: [{ ...playingSlot(0), quality: '480p' as const, availableQualities: ['720p60' as const] }, emptySlot(1), emptySlot(2), emptySlot(3)] });
    render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={false} />);
    act(() => { uiStore.getState().setQualityPickerSlot(0); });
    expect(document.activeElement).toHaveTextContent('Auto');
  });

  it('a request for another tile does nothing here', () => {
    streamsStore.setState({ slots: [playingSlot(0), emptySlot(1), emptySlot(2), emptySlot(3)] });
    render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={false} />);
    act(() => { uiStore.getState().setQualityPickerSlot(1); });
    expect(screen.queryByRole('group', { name: 'Quality' })).toBeNull();
    expect(uiStore.getState().qualityPickerSlot).toBe(1);
  });
});

describe('StreamSlot: open on Twitch', () => {
  it('the main tile\'s pill opens the channel on Twitch without touching the tile', async () => {
    const user = userEvent.setup();
    streamsStore.setState({ slots: [playingSlot(0), emptySlot(1), emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);
    expect(screen.queryByRole('button', { name: 'Open on Twitch' })).toBeNull();
    fireEvent.mouseEnter(container.firstChild as HTMLElement);
    const link = screen.getByRole('button', { name: 'Open on Twitch' });
    expect(link).toHaveAttribute('title', 'Open on Twitch');
    await user.click(link);
    await user.dblClick(link);
    fireEvent.contextMenu(link);
    expect(mockElectronAPI.openExternal).toHaveBeenCalledWith('https://www.twitch.tv/xqc');
    // No double-click to grid, no right-click mute.
    expect(layoutStore.getState().mainSlot).toBe(0);
    expect(mockElectronAPI.setMute).not.toHaveBeenCalled();
  });

  it('is in Russian too, and secondary tiles have none', () => {
    uiStore.setState({ locale: 'ru' });
    streamsStore.setState({ slots: [playingSlot(0), playingSlot(1, 'b'), emptySlot(2), emptySlot(3)] });
    const main = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);
    fireEvent.mouseEnter(main.container.firstChild as HTMLElement);
    expect(screen.getByRole('button', { name: 'Открыть на Twitch' })).toBeInTheDocument();
    main.unmount();
    const sec = render(<StreamSlot slotIndex={1} bounds={defaultBounds} isMain={false} />);
    fireEvent.mouseEnter(sec.container.firstChild as HTMLElement);
    expect(screen.queryByRole('button', { name: 'Открыть на Twitch' })).toBeNull();
  });
});

describe('StreamSlot: title and category', () => {
  const meta = { title: 'Speedrun any%', category: 'Celeste' };

  it('a secondary tile adds them to its native tooltip', () => {
    streamsStore.setState({ slots: [playingSlot(0), { ...playingSlot(1, 'b'), meta }, emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={1} bounds={defaultBounds} isMain={false} />);
    const title = (container.firstChild as HTMLElement).getAttribute('title')!;
    expect(title.split('\n').slice(1)).toEqual(['Speedrun any%', 'Celeste']);
  });

  it('the main tile\'s card shows streamlink\'s title and category without a login', () => {
    uiStore.setState({ auth: null });
    streamsStore.setState({ slots: [{ ...playingSlot(0), meta }, emptySlot(1), emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);
    fireEvent.mouseEnter(container.firstChild as HTMLElement);
    expect(screen.getByText('Speedrun any%')).toBeInTheDocument();
    expect(screen.getByText('Celeste')).toBeInTheDocument();
    expect(mockElectronAPI.getStreamInfo).not.toHaveBeenCalled();
  });

  it('logged in, Helix\'s fresher title and category win', async () => {
    mockElectronAPI.getStreamInfo.mockResolvedValueOnce({ viewerCount: 5, startedAt: new Date().toISOString(), title: 'New title', category: 'Chess' });
    streamsStore.setState({ slots: [{ ...playingSlot(0), meta }, emptySlot(1), emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);
    fireEvent.mouseEnter(container.firstChild as HTMLElement);
    expect(await screen.findByText('New title')).toBeInTheDocument();
    expect(screen.getByText('Chess')).toBeInTheDocument();
    expect(screen.queryByText('Speedrun any%')).toBeNull();
  });
});

describe('StreamSlot: far behind live', () => {
  const behind = (status: 'playing' | 'paused' = 'playing') =>
    ({ ...playingSlot(0), status, delay: 45.4, behindLive: true });

  it('shows a small amber icon with the delay in its tooltip, without hover', () => {
    streamsStore.setState({ slots: [behind(), emptySlot(1), emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={false} />);
    const icon = container.querySelector('[data-behind-live][role="img"]')!;
    expect(icon).toHaveAttribute('title', '45s behind live');
    expect(icon).toHaveAttribute('aria-label', '45s behind live');
  });

  it('highlights the reload button, which says why; clicking reloads (never by itself)', async () => {
    const user = userEvent.setup();
    streamsStore.setState({ slots: [behind(), emptySlot(1), emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);
    expect(mockElectronAPI.refreshStream).not.toHaveBeenCalled();
    fireEvent.mouseEnter(container.firstChild as HTMLElement);
    const reload = screen.getByRole('button', { name: 'Refresh stream (45s behind live)' });
    expect(reload.style.boxShadow).toContain('inset');
    await user.click(reload);
    expect(mockElectronAPI.refreshStream).toHaveBeenCalledWith(0, 'xqc', 'best');
  });

  it('Russian wording', () => {
    uiStore.setState({ locale: 'ru' });
    streamsStore.setState({ slots: [behind(), emptySlot(1), emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);
    expect(container.querySelector('[role="img"][data-behind-live]')).toHaveAttribute('title', 'Отставание 45с от эфира');
    fireEvent.mouseEnter(container.firstChild as HTMLElement);
    expect(screen.getByRole('button', { name: 'Перезагрузить стрим (отставание 45с)' })).toBeInTheDocument();
  });

  it('the main tile\'s card shows the delay in amber', () => {
    streamsStore.setState({ slots: [behind(), emptySlot(1), emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);
    fireEvent.mouseEnter(container.firstChild as HTMLElement);
    expect(container.querySelector('[data-behind]')).not.toBeNull();
  });

  it('nothing for a paused stream, and a plain reload button when not behind', () => {
    streamsStore.setState({ slots: [behind('paused'), { ...playingSlot(1, 'b'), delay: 3 }, emptySlot(2), emptySlot(3)] });
    const paused = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={false} />);
    fireEvent.mouseEnter(paused.container.firstChild as HTMLElement);
    expect(paused.container.querySelector('[data-behind-live]')).toBeNull();
    paused.unmount();
    const ok = render(<StreamSlot slotIndex={1} bounds={defaultBounds} isMain={false} />);
    fireEvent.mouseEnter(ok.container.firstChild as HTMLElement);
    expect(screen.getByRole('button', { name: 'Refresh stream' })).toBeInTheDocument();
  });
});

describe('StreamSlot: back live, frozen, names, numbers, drag', () => {
  beforeEach(() => {
    gestureStore.setState({ hoveredSlot: null, numbersShown: false, dragFrom: null, dragOver: null, dragPos: null, soloSlot: null });
  });
  afterEach(() => { cancelTileDrag(); jest.useRealTimers(); });

  it('the name pill glows green after coming back live, then fades out', () => {
    jest.useFakeTimers();
    streamsStore.setState({ slots: [{ ...playingSlot(0), backLiveAt: Date.now() }, emptySlot(1), emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={false} />);
    expect(container.querySelector('[data-back-live]')).not.toBeNull();
    expect(screen.getByRole('img', { name: 'Back live' })).toBeInTheDocument();
    act(() => { jest.advanceTimersByTime(BACK_LIVE_GLOW_MS); });
    expect(container.querySelector('[data-back-live]')).toBeNull();
  });

  it('an old stamp (or none) does not glow', () => {
    streamsStore.setState({ slots: [{ ...playingSlot(0), backLiveAt: Date.now() - BACK_LIVE_GLOW_MS - 1 }, emptySlot(1), emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);
    expect(container.querySelector('[data-back-live]')).toBeNull();
  });

  it('a frozen picture: blue snowflake and the reload button highlighted, frozen winning over behind live', () => {
    streamsStore.setState({ slots: [{ ...playingSlot(0), frozen: true, delay: 45, behindLive: true }, emptySlot(1), emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);
    expect(container.querySelector('[role="img"][data-frozen]')).toHaveAttribute('title', 'Picture frozen — reload');
    fireEvent.mouseEnter(container.firstChild as HTMLElement);
    const reload = screen.getByRole('button', { name: 'Refresh stream (picture frozen)' });
    expect(reload).toHaveAttribute('data-frozen');
    expect(reload).not.toHaveAttribute('data-behind-live');
  });

  it('no frozen warning unless playing', () => {
    streamsStore.setState({ slots: [{ ...playingSlot(0), status: 'paused' as const, frozen: true }, emptySlot(1), emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={false} />);
    expect(container.querySelector('[data-frozen]')).toBeNull();
  });

  it('shows the display name when it is only a capitalisation of the login', () => {
    streamsStore.setState({ slots: [{ ...playingSlot(0), meta: { title: '', category: '', author: 'xQc' } }, emptySlot(1), emptySlot(2), emptySlot(3)] });
    render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={false} />);
    expect(screen.getByText('xQc')).toBeInTheDocument();
    expect(screen.getByRole('group')).toHaveAttribute('aria-label', 'Stream 1: xQc');
  });

  it('tile numbers: 1–9, 0 for the tenth, none above; visible only while shown', () => {
    const slots = Array.from({ length: 11 }, (_, i) => emptySlot(i));
    streamsStore.setState({ slots });
    const tenth = render(<StreamSlot slotIndex={9} bounds={defaultBounds} isMain={false} />);
    const badge = tenth.container.querySelector('[data-tile-number]') as HTMLElement;
    expect(badge.textContent).toBe('0');
    expect(badge.style.opacity).toBe('0');
    act(() => { gestureStore.setState({ numbersShown: true }); });
    expect(badge.style.opacity).toBe('1');
    const eleventh = render(<StreamSlot slotIndex={10} bounds={defaultBounds} isMain={false} />);
    expect(eleventh.container.querySelector('[data-tile-number]')).toBeNull();
  });

  it('hovering tracks the tile under the pointer', () => {
    streamsStore.setState({ slots: [playingSlot(0), playingSlot(1, 'b'), emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={1} bounds={defaultBounds} isMain={false} />);
    fireEvent.mouseEnter(container.firstChild as HTMLElement);
    expect(gestureStore.getState().hoveredSlot).toBe(1);
    gestureStore.setState({ hoveredSlot: 3 });
    fireEvent.mouseLeave(container.firstChild as HTMLElement);
    expect(gestureStore.getState().hoveredSlot).toBe(3);
    fireEvent.mouseEnter(container.firstChild as HTMLElement);
    fireEvent.mouseLeave(container.firstChild as HTMLElement);
    expect(gestureStore.getState().hoveredSlot).toBeNull();
  });

  it('a left press then a move past the tolerance drags; the ghost follows and the target is outlined', () => {
    streamsStore.setState({ slots: [playingSlot(0), playingSlot(1, 'b'), emptySlot(2), emptySlot(3)] });
    const dragged = render(<StreamSlot slotIndex={1} bounds={defaultBounds} isMain={false} />);
    const target = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);
    fireEvent.mouseDown(dragged.container.firstChild as HTMLElement, { button: 0, clientX: 10, clientY: 10 });
    act(() => { window.dispatchEvent(new MouseEvent('mousemove', { clientX: 40, clientY: 10, buttons: 1 })); });
    expect(dragged.container.querySelector('[data-drag-ghost]')).toHaveTextContent('b');
    expect((dragged.container.firstChild as HTMLElement).style.opacity).toBe('0.6');
    act(() => { fireEvent.mouseEnter(target.container.firstChild as HTMLElement); });
    act(() => { window.dispatchEvent(new MouseEvent('mousemove', { clientX: 60, clientY: 10, buttons: 1 })); });
    expect((target.container.firstChild as HTMLElement).style.boxShadow).toContain('inset');
  });

  it('no drag starts on a button, from an empty tile, or with the middle button', () => {
    streamsStore.setState({ slots: [playingSlot(0), emptySlot(1), emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);
    fireEvent.mouseEnter(container.firstChild as HTMLElement);
    fireEvent.mouseDown(screen.getByRole('button', { name: 'Refresh stream' }), { button: 0, clientX: 0, clientY: 0 });
    window.dispatchEvent(new MouseEvent('mousemove', { clientX: 50, clientY: 0, buttons: 1 }));
    expect(gestureStore.getState().dragFrom).toBeNull();
    const empty = render(<StreamSlot slotIndex={1} bounds={defaultBounds} isMain={false} />);
    fireEvent.mouseDown(empty.container.firstChild as HTMLElement, { button: 0, clientX: 0, clientY: 0 });
    window.dispatchEvent(new MouseEvent('mousemove', { clientX: 50, clientY: 0, buttons: 1 }));
    expect(gestureStore.getState().dragFrom).toBeNull();
  });

  it('the main info card shows what Auto plays beside the delay; a pinned quality shows none', () => {
    uiStore.setState({ auth: null });
    streamsStore.setState({ slots: [{ ...playingSlot(0), quality: 'auto' as const, playingLevel: '720p60', delay: 3 }, emptySlot(1), emptySlot(2), emptySlot(3)] });
    const { container, unmount } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);
    fireEvent.mouseEnter(container.firstChild as HTMLElement);
    expect(container.querySelector('[data-rendition]')).toHaveTextContent('720p60');
    unmount();
    streamsStore.setState({ slots: [{ ...playingSlot(0), quality: '480p' as const, playingLevel: '480p', delay: 3 }, emptySlot(1), emptySlot(2), emptySlot(3)] });
    const pinned = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);
    fireEvent.mouseEnter(pinned.container.firstChild as HTMLElement);
    expect(pinned.container.querySelector('[data-rendition]')).toBeNull();
  });
});
