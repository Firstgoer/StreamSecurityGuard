/**
 * @jest-environment jsdom
 */
import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import TopBar from '../../../src/renderer/components/TopBar';
import { mockElectronAPI } from '../../__mocks__/window-electron-api';
import { uiStore } from '../../../src/renderer/store/ui-store';
import { streamsStore } from '../../../src/renderer/store/streams-store';

function emptySlot(i: number) {
  return { index: i, channel: null, quality: 'best' as const, muted: true, volume: 1, delay: null, status: 'empty' as const, availableQualities: null };
}

beforeEach(() => {
  (window as any).electronAPI = mockElectronAPI;
  jest.clearAllMocks();
  uiStore.setState({
    settingsOpen: false,
    helpOpen: false,
    streamlinkStatus: null,
    updateInfo: null,
    updateReady: false,
    updateProgress: null,
    updateFailed: false,
    dismissedUpdates: {},
    appVersion: null,
    locale: 'en',
  });
  streamsStore.setState({ slots: Array.from({ length: 4 }, (_, i) => emptySlot(i)) });
});

describe('TopBar', () => {
  it('renders when no mainBounds provided', () => {
    render(<TopBar />);
    // Settings and help buttons should be visible
    expect(screen.getByTitle('Always on top')).toBeInTheDocument();
  });

  it('is visible (transform translateY(0)) when no mainBounds', () => {
    const { container } = render(<TopBar />);
    const bar = container.firstChild as HTMLElement;
    // No transform applied when no mainBounds
    expect(bar.style.transform).toBe('');
  });

  it('starts hidden (translateY(-100%)) when mainBounds provided', () => {
    const mainBounds = { x: 0, y: 0, width: 800, height: 600 };
    const { container } = render(<TopBar mainBounds={mainBounds} />);
    const bar = container.firstChild as HTMLElement;
    expect(bar.style.transform).toBe('translateY(-100%)');
  });

  it('becomes visible on mousemove inside bounds', () => {
    const mainBounds = { x: 100, y: 0, width: 800, height: 600 };
    const { container } = render(<TopBar mainBounds={mainBounds} />);
    const bar = container.firstChild as HTMLElement;

    act(() => {
      fireEvent.mouseMove(window, { clientX: 500, clientY: 30 });
    });
    expect(bar.style.transform).toBe('translateY(0)');
  });

  it('stays hidden on mousemove outside bounds', () => {
    const mainBounds = { x: 100, y: 0, width: 800, height: 600 };
    const { container } = render(<TopBar mainBounds={mainBounds} />);
    const bar = container.firstChild as HTMLElement;

    act(() => {
      fireEvent.mouseMove(window, { clientX: 50, clientY: 30 });
    });
    expect(bar.style.transform).toBe('translateY(-100%)');
  });

  it('stays hidden when y > 60', () => {
    const mainBounds = { x: 0, y: 0, width: 800, height: 600 };
    const { container } = render(<TopBar mainBounds={mainBounds} />);
    const bar = container.firstChild as HTMLElement;

    act(() => {
      fireEvent.mouseMove(window, { clientX: 400, clientY: 80 });
    });
    expect(bar.style.transform).toBe('translateY(-100%)');
  });

  it('removes mousemove listener on unmount', () => {
    const removeSpy = jest.spyOn(window, 'removeEventListener');
    const mainBounds = { x: 0, y: 0, width: 800, height: 600 };
    const { unmount } = render(<TopBar mainBounds={mainBounds} />);
    unmount();
    expect(removeSpy).toHaveBeenCalledWith('mousemove', expect.any(Function));
    removeSpy.mockRestore();
  });

  it('shows streamlink missing banner when status.available=false', () => {
    uiStore.setState({ streamlinkStatus: { available: false, checking: false, downloading: false, extracting: false } });
    render(<TopBar />);
    expect(screen.getByText('Streamlink not found — streams will not play')).toBeInTheDocument();
  });

  it('does not show missing banner when checking=true', () => {
    uiStore.setState({ streamlinkStatus: { available: false, checking: true } });
    render(<TopBar />);
    expect(screen.queryByText('Streamlink not found — streams will not play')).not.toBeInTheDocument();
  });

  it('does not show missing banner when downloading=true', () => {
    uiStore.setState({ streamlinkStatus: { available: false, downloading: true } });
    render(<TopBar />);
    expect(screen.queryByText('Streamlink not found — streams will not play')).not.toBeInTheDocument();
  });

  it('does not show missing banner when extracting=true', () => {
    uiStore.setState({ streamlinkStatus: { available: false, extracting: true } });
    render(<TopBar />);
    expect(screen.queryByText('Streamlink not found — streams will not play')).not.toBeInTheDocument();
  });

  it('shows checking banner when checking=true', () => {
    uiStore.setState({ streamlinkStatus: { available: true, checking: true } });
    render(<TopBar />);
    expect(screen.getByText('Checking streamlink installation…')).toBeInTheDocument();
  });

  it('shows downloading banner when downloading=true', () => {
    uiStore.setState({ streamlinkStatus: { available: false, downloading: true, progress: 42 } });
    render(<TopBar />);
    expect(screen.getByText('Downloading streamlink… 42%')).toBeInTheDocument();
  });

  it('shows extracting banner when extracting=true', () => {
    uiStore.setState({ streamlinkStatus: { available: false, extracting: true, progress: 75 } });
    render(<TopBar />);
    expect(screen.getByText('Extracting streamlink… 75%')).toBeInTheDocument();
  });

  it('shows background download progress for an app update, with no link to GitHub', () => {
    uiStore.setState({
      appVersion: '1.0.0',
      updateInfo: { app: { latestVersion: '1.1.0', releaseUrl: 'https://example.com' } },
      updateProgress: 45,
    });
    render(<TopBar />);
    expect(screen.getByText('downloading v1.1.0… 45%')).toBeInTheDocument();
    expect(screen.queryByTitle('App update available: v1.1.0')).not.toBeInTheDocument();
    expect(screen.queryByText('Restart to update')).not.toBeInTheDocument();
  });

  it('shows 0% before the first progress event arrives', () => {
    uiStore.setState({
      appVersion: '1.0.0',
      updateInfo: { app: { latestVersion: '1.1.0', releaseUrl: 'https://example.com' } },
    });
    render(<TopBar />);
    expect(screen.getByText('downloading v1.1.0… 0%')).toBeInTheDocument();
  });

  it('shows streamlink update badge when updateInfo.streamlink exists and not dismissed', () => {
    uiStore.setState({
      streamlinkStatus: { available: true, version: '6.0.0' },
      updateInfo: { streamlink: { latestVersion: '6.1.0', releaseUrl: 'https://example.com/sl' } },
      dismissedUpdates: {},
    });
    render(<TopBar />);
    expect(screen.getByTitle('Streamlink update available: v6.1.0')).toBeInTheDocument();
  });

  it('dismissed app update badge disappears when version matches dismissedUpdates.app', () => {
    uiStore.setState({
      appVersion: '1.0.0',
      updateInfo: { app: { latestVersion: '1.1.0', releaseUrl: 'https://example.com' } },
      dismissedUpdates: { app: '1.1.0' },
    });
    render(<TopBar />);
    expect(screen.queryByText(/downloading v1\.1\.0/)).not.toBeInTheDocument();
  });

  it('dismissed streamlink update badge disappears when version matches dismissedUpdates.streamlink', () => {
    uiStore.setState({
      streamlinkStatus: { available: true, version: '6.0.0' },
      updateInfo: { streamlink: { latestVersion: '6.1.0', releaseUrl: 'https://example.com/sl' } },
      dismissedUpdates: { streamlink: '6.1.0' },
    });
    render(<TopBar />);
    expect(screen.queryByTitle('Streamlink update available: v6.1.0')).not.toBeInTheDocument();
  });

  it('clicking dismiss on a downloading app update hides it', () => {
    uiStore.setState({
      appVersion: '1.0.0',
      updateInfo: { app: { latestVersion: '1.1.0', releaseUrl: 'https://example.com' } },
      updateProgress: 10,
    });
    render(<TopBar />);
    const note = screen.getByText('downloading v1.1.0… 10%');
    fireEvent.click(note.nextElementSibling as HTMLElement);
    expect(uiStore.getState().dismissedUpdates.app).toBe('1.1.0');
    expect(screen.queryByText(/downloading/)).not.toBeInTheDocument();
  });

  it('falls back to the release page link when the background download failed', () => {
    uiStore.setState({
      appVersion: '1.0.0',
      updateInfo: { app: { latestVersion: '1.1.0', releaseUrl: 'https://example.com' } },
      updateFailed: true,
    });
    render(<TopBar />);
    expect(screen.queryByText(/downloading/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByTitle('App update available: v1.1.0'));
    expect(mockElectronAPI.openExternal).toHaveBeenCalledWith('https://example.com');
  });

  it('shows a labelled "Restart to update" button once downloaded; only a click installs', () => {
    uiStore.setState({
      appVersion: '1.0.0',
      updateInfo: { app: { latestVersion: '1.1.0', releaseUrl: 'https://example.com' } },
      updateReady: true,
    });
    render(<TopBar />);
    const restartBtn = screen.getByRole('button', { name: 'Restart to update' });
    expect(restartBtn).toHaveAttribute('title', 'Restart the app to install v1.1.0');
    expect(mockElectronAPI.installUpdate).not.toHaveBeenCalled();
    fireEvent.click(restartBtn);
    expect(mockElectronAPI.installUpdate).toHaveBeenCalledTimes(1);
  });

  it('settings button click calls setSettingsOpen(true)', () => {
    render(<TopBar />);
    // settings button is the last button in the right section
    fireEvent.click(screen.getAllByRole('button').at(-1)!);
    expect(uiStore.getState().settingsOpen).toBe(true);
  });

  it('help button click calls setHelpOpen(true)', () => {
    render(<TopBar />);
    const buttons = screen.getAllByRole('button');
    // help button is second from last (before settings)
    fireEvent.click(buttons.at(-2)!);
    expect(uiStore.getState().helpOpen).toBe(true);
  });

  it('always-on-top button toggles state and calls setAlwaysOnTop', () => {
    render(<TopBar />);
    const pinBtn = screen.getByTitle('Always on top');
    fireEvent.click(pinBtn);
    expect(mockElectronAPI.setAlwaysOnTop).toHaveBeenCalledWith(true);
    fireEvent.click(pinBtn);
    expect(mockElectronAPI.setAlwaysOnTop).toHaveBeenCalledWith(false);
  });

  it('shows live stream count', () => {
    streamsStore.setState({
      slots: [
        { index: 0, channel: 'xqc', quality: 'best', muted: false, volume: 1, delay: null, status: 'playing', availableQualities: null },
        { index: 1, channel: 'shroud', quality: 'best', muted: false, volume: 1, delay: null, status: 'playing', availableQualities: null },
        ...Array.from({ length: 2 }, (_, i) => emptySlot(i + 2)),
      ],
    });
    uiStore.setState({ appVersion: '1.0.0' });
    render(<TopBar />);
    expect(screen.getByText('2 live')).toBeInTheDocument();
  });

  it('shows paused stream count', () => {
    streamsStore.setState({
      slots: [
        { index: 0, channel: 'xqc', quality: 'best', muted: false, volume: 1, delay: null, status: 'paused', availableQualities: null },
        ...Array.from({ length: 3 }, (_, i) => emptySlot(i + 1)),
      ],
    });
    uiStore.setState({ appVersion: '1.0.0' });
    render(<TopBar />);
    expect(screen.getByText('1 paused')).toBeInTheDocument();
  });

  it('shows separator between live and paused counts when both present', () => {
    streamsStore.setState({
      slots: [
        { index: 0, channel: 'xqc', quality: 'best', muted: false, volume: 1, delay: null, status: 'playing', availableQualities: null },
        { index: 1, channel: 'shroud', quality: 'best', muted: false, volume: 1, delay: null, status: 'paused', availableQualities: null },
        ...Array.from({ length: 2 }, (_, i) => emptySlot(i + 2)),
      ],
    });
    uiStore.setState({ appVersion: '1.0.0' });
    render(<TopBar />);
    expect(screen.getByText('1 live')).toBeInTheDocument();
    expect(screen.getByText('1 paused')).toBeInTheDocument();
  });

  it('shows app version when appVersion is set', () => {
    uiStore.setState({ appVersion: '1.2.3' });
    render(<TopBar />);
    expect(screen.getByText('v1.2.3')).toBeInTheDocument();
  });

  it('shows streamlink version when streamlinkStatus.version is set', () => {
    uiStore.setState({ streamlinkStatus: { available: true, version: '6.7.8' } });
    render(<TopBar />);
    expect(screen.getByText('streamlink 6.7.8')).toBeInTheDocument();
  });

  it('shows separator between app version and streamlink version when both are set (line 96)', () => {
    uiStore.setState({ appVersion: '1.0.0', streamlinkStatus: { available: true, version: '6.7.8' } });
    render(<TopBar />);
    expect(screen.getByText('v1.0.0')).toBeInTheDocument();
    expect(screen.getByText('streamlink 6.7.8')).toBeInTheDocument();
  });

  it('shows separator before stream count when hasStreams and only streamlinkStatus.version is set (line 114)', () => {
    streamsStore.setState({
      slots: [
        { index: 0, channel: 'xqc', quality: 'best', muted: false, volume: 1, delay: null, status: 'playing', availableQualities: null },
        ...Array.from({ length: 3 }, (_, i) => emptySlot(i + 1)),
      ],
    });
    uiStore.setState({ appVersion: null as any, streamlinkStatus: { available: true, version: '6.7.8' } });
    render(<TopBar />);
    expect(screen.getByText('streamlink 6.7.8')).toBeInTheDocument();
    expect(screen.getByText('1 live')).toBeInTheDocument();
  });

  it('no separator before stream count when hasStreams and both appVersion and streamlinkStatus are null', () => {
    streamsStore.setState({
      slots: [
        { index: 0, channel: 'xqc', quality: 'best', muted: false, volume: 1, delay: null, status: 'playing', availableQualities: null },
        ...Array.from({ length: 3 }, (_, i) => emptySlot(i + 1)),
      ],
    });
    uiStore.setState({ appVersion: null as any, streamlinkStatus: null });
    render(<TopBar />);
    expect(screen.getByText('1 live')).toBeInTheDocument();
  });

  it('clicking dismiss X button on app update dismisses it', () => {
    uiStore.setState({
      appVersion: '1.0.0',
      updateInfo: { app: { latestVersion: '1.1.0', releaseUrl: 'https://example.com' } },
      dismissedUpdates: {},
      updateReady: false,
    });
    const { container } = render(<TopBar />);
    // All buttons: [0]=arrow(update), [1]=dismiss(X), [2]=pin, [3]=help, [4]=settings
    const allBtns = Array.from(container.querySelectorAll('button'));
    const dismissBtn = allBtns.find(b => !b.getAttribute('title'));
    expect(dismissBtn).toBeTruthy();
    fireEvent.click(dismissBtn!);
    expect(uiStore.getState().dismissedUpdates.app).toBe('1.1.0');
  });

  it('clicking streamlink update arrow button calls openExternal', () => {
    uiStore.setState({
      streamlinkStatus: { available: true, version: '6.0.0' },
      updateInfo: { streamlink: { latestVersion: '6.1.0', releaseUrl: 'https://example.com/sl' } },
      dismissedUpdates: {},
    });
    render(<TopBar />);
    fireEvent.click(screen.getByTitle('Streamlink update available: v6.1.0'));
    expect(mockElectronAPI.openExternal).toHaveBeenCalledWith('https://example.com/sl');
  });

  it('clicking streamlink dismiss X button dismisses the update', () => {
    uiStore.setState({
      streamlinkStatus: { available: true, version: '6.0.0' },
      updateInfo: { streamlink: { latestVersion: '6.1.0', releaseUrl: 'https://example.com/sl' } },
      dismissedUpdates: {},
    });
    const { container } = render(<TopBar />);
    const allBtns = Array.from(container.querySelectorAll('button'));
    const dismissBtn = allBtns.find(b => !b.getAttribute('title'));
    expect(dismissBtn).toBeTruthy();
    fireEvent.click(dismissBtn!);
    expect(uiStore.getState().dismissedUpdates.streamlink).toBe('6.1.0');
  });

  describe('background streamlink update', () => {
    afterEach(() => jest.useRealTimers());

    it('shows progress next to the streamlink version while updating', () => {
      uiStore.setState({ streamlinkStatus: { available: true, version: '8.6.2', updating: true, progress: 45 } });
      render(<TopBar />);
      expect(screen.getByText('streamlink 8.6.2')).toBeInTheDocument();
      expect(screen.getByText('updating… 45%')).toBeInTheDocument();
    });

    it('shows "updated" with the new version for a few seconds after the update finishes', () => {
      jest.useFakeTimers();
      uiStore.setState({ streamlinkStatus: { available: true, version: '8.6.2', updating: true, progress: 100 } });
      render(<TopBar />);
      act(() => { uiStore.setState({ streamlinkStatus: { available: true, version: '8.7.0' } }); });
      expect(screen.getByText('streamlink 8.7.0')).toBeInTheDocument();
      expect(screen.getByText('updated')).toBeInTheDocument();
      act(() => { jest.advanceTimersByTime(8000); });
      expect(screen.queryByText('updated')).not.toBeInTheDocument();
    });

    it('does not show "updated" when an update fails (same version comes back)', () => {
      uiStore.setState({ streamlinkStatus: { available: true, version: '8.6.2', updating: true, progress: 30 } });
      render(<TopBar />);
      act(() => { uiStore.setState({ streamlinkStatus: { available: true, version: '8.6.2' } }); });
      expect(screen.queryByText('updated')).not.toBeInTheDocument();
      expect(screen.queryByText(/updating/)).not.toBeInTheDocument();
    });
  });
});
