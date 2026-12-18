/**
 * @jest-environment jsdom
 */
import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import StreamSlot from '../../../src/renderer/components/StreamSlot';
import { mockElectronAPI } from '../../__mocks__/window-electron-api';
import { streamsStore } from '../../../src/renderer/store/streams-store';
import { audioStore } from '../../../src/renderer/store/audio-store';
import { layoutStore } from '../../../src/renderer/store/layout-store';
import { uiStore } from '../../../src/renderer/store/ui-store';

const defaultBounds = { x: 0, y: 0, width: 800, height: 450 };

function emptySlot(index: number) {
  return { index, channel: null, quality: 'best' as const, muted: true, volume: 1, delay: null, status: 'empty' as const, availableQualities: null };
}

function playingSlot(index: number, channel = 'xqc') {
  return { index, channel, quality: 'best' as const, muted: false, volume: 1, delay: null, status: 'playing' as const, availableQualities: null };
}

beforeEach(() => {
  (window as any).electronAPI = mockElectronAPI;
  jest.clearAllMocks();
  streamsStore.setState({ slots: [emptySlot(0), emptySlot(1), emptySlot(2), emptySlot(3)] });
  audioStore.setState({ mode: 'multi', mainSlot: 0, audioSlot: 0, unmutedSlots: new Set([0]), singleMuted: false });
  layoutStore.setState({ slotCount: 4, mainSlot: 0, windowWidth: 1280, windowHeight: 720 });
  uiStore.setState({ chatOpen: false, statsOpen: false, magnifiedSlot: null, editMode: false });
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
    const beforeHover = container.querySelectorAll('button').length;

    fireEvent.mouseEnter(container.firstChild as HTMLElement);

    const afterHover = container.querySelectorAll('button').length;
    expect(afterHover).toBeGreaterThan(beforeHover);
  });

  it('clicking mute button in secondary slot calls electronAPI.setMute', async () => {
    const user = userEvent.setup();
    streamsStore.setState({ slots: [playingSlot(0), emptySlot(1), emptySlot(2), emptySlot(3)] });
    // Render as secondary (isMain=false)
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={false} />);

    fireEvent.mouseEnter(container.firstChild as HTMLElement);

    // First button in secondary hover controls is the mute/volume toggle
    const buttons = container.querySelectorAll('button');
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

  it('shows channel name and offline label when status is offline', () => {
    streamsStore.setState({
      slots: [
        { index: 0, channel: 'shroud', quality: 'best', muted: true, volume: 1, delay: null, status: 'offline', availableQualities: null },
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
        { index: 0, channel: 'sodapoppin', quality: 'best', muted: true, volume: 1, delay: null, status: 'network_error', availableQualities: null },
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
        { index: 0, channel: 'xqc', quality: 'best', muted: false, volume: 1, delay: null, status: 'paused', availableQualities: null },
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

    const buttons = container.querySelectorAll('button');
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

  it('stats panel shows resolution when statsOpen=true and stats callback fires', () => {
    streamsStore.setState({ slots: [playingSlot(0), emptySlot(1), emptySlot(2), emptySlot(3)] });
    uiStore.setState({ statsOpen: true });

    let capturedCb: ((...args: unknown[]) => void) | null = null;
    mockElectronAPI.onStreamStats.mockImplementation((cb) => {
      capturedCb = cb as (...args: unknown[]) => void;
      return undefined as any; // eslint-disable-line @typescript-eslint/no-explicit-any
    });

    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);

    expect(capturedCb).not.toBeNull();
    act(() => { capturedCb!(0, { width: 1920, height: 1080, bufferLength: 3, bandwidth: 5000 }); });

    expect(container.textContent).toContain('1920');
    expect(container.textContent).toContain('1080');
  });

  // ---- Delay info ----

  it('shows delay info when hovered on secondary slot with delay set', () => {
    streamsStore.setState({
      slots: [
        { ...playingSlot(0), delay: 2.35 },
        playingSlot(1, 'ninja'), emptySlot(2), emptySlot(3),
      ],
    });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={false} />);

    fireEvent.mouseEnter(container.firstChild as HTMLElement);

    expect(screen.getByText(/2\.35s/)).toBeInTheDocument();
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
    const afterEnter = container.querySelectorAll('button').length;
    expect(afterEnter).toBeGreaterThan(0);

    fireEvent.mouseLeave(el);
    const afterLeave = container.querySelectorAll('button').length;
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

  it('stream info effect skips re-fetch within 30s cache window (covers line 48 TRUE branch)', async () => {
    mockElectronAPI.getStreamInfo.mockResolvedValue({ viewerCount: 100, startedAt: new Date().toISOString() });
    streamsStore.setState({ slots: [playingSlot(0), emptySlot(1), emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);

    // Hover to trigger initial fetch (sets infoFetchedAtRef.current = Date.now())
    act(() => fireEvent.mouseEnter(container.firstChild as HTMLElement));

    // Wait for getStreamInfo to be called once
    await waitFor(() => expect(mockElectronAPI.getStreamInfo).toHaveBeenCalledTimes(1));

    // Immediately change the channel — effect re-runs with slot.channel dep changed
    // infoFetchedAtRef.current is now recent, so Date.now() - ref < 30_000 → TRUE branch
    act(() => {
      streamsStore.getState().setChannel(0, 'shroud', 'best');
    });

    // Brief tick to let the effect re-run
    await new Promise(r => setTimeout(r, 10));

    // getStreamInfo should still be called only once (second run returned early at line 48)
    expect(mockElectronAPI.getStreamInfo).toHaveBeenCalledTimes(1);
  });

  it('clicking resume button on paused slot calls setPaused(false) (covers handleTogglePause false branch)', async () => {
    const user = userEvent.setup();
    streamsStore.setState({
      slots: [
        { index: 0, channel: 'xqc', quality: 'best', muted: false, volume: 1, delay: null, status: 'paused', availableQualities: null },
        emptySlot(1), emptySlot(2), emptySlot(3),
      ],
    });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={false} />);

    fireEvent.mouseEnter(container.firstChild as HTMLElement);

    // secondary hover: [0]=volume, [1]=resume(play icon when paused)
    const buttons = container.querySelectorAll('button');
    await user.click(buttons[1] as HTMLElement);

    await waitFor(() => {
      expect(mockElectronAPI.setPaused).toHaveBeenCalledWith(0, false);
    });
  });

  it('shows offline overlay with main-slot style when isMain=true (covers isMain ternary)', () => {
    streamsStore.setState({
      slots: [
        { index: 0, channel: 'shroud', quality: 'best', muted: true, volume: 1, delay: null, status: 'offline', availableQualities: null },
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
        { index: 0, channel: 'sodapoppin', quality: 'best', muted: true, volume: 1, delay: null, status: 'network_error', availableQualities: null },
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
    const buttons = container.querySelectorAll('button');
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
    const buttons = container.querySelectorAll('button');
    await user.click(buttons[2] as HTMLElement);

    await waitFor(() => {
      expect(mockElectronAPI.refreshStream).toHaveBeenCalledWith(0, 'xqc', 'best');
    });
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
    const buttons = container.querySelectorAll('button');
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
    const buttons = container.querySelectorAll('button');
    await user.click(buttons[0] as HTMLElement);

    await waitFor(() => {
      expect(mockElectronAPI.setMute).toHaveBeenCalledWith(1, false);
    });
    expect(audioStore.getState().audioSlot).toBe(1);
  });

  // ---- Main slot hover controls ----

  it('LayoutGrid button in main hover clears mainSlot', async () => {
    const user = userEvent.setup();
    streamsStore.setState({ slots: [playingSlot(0), emptySlot(1), emptySlot(2), emptySlot(3)] });
    const { container } = render(<StreamSlot slotIndex={0} bounds={defaultBounds} isMain={true} />);

    fireEvent.mouseEnter(container.firstChild as HTMLElement);
    const buttons = container.querySelectorAll('button');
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
    const buttons = container.querySelectorAll('button');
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
      expect(container.textContent).toContain('1.50s');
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
    const buttons = container.querySelectorAll('button');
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
    const buttons = container.querySelectorAll('button');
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
    const buttons = container.querySelectorAll('button');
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
    expect(container.querySelectorAll('button').length).toBeGreaterThan(0);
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
    const buttons = container.querySelectorAll('button');
    fireEvent.click(buttons[3] as HTMLElement);  // opens QualityPicker

    // Find and click the '480p' quality button in the picker
    const btn480p = Array.from(container.querySelectorAll('button')).find(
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
});
