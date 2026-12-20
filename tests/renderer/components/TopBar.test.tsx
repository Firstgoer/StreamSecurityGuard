/**
 * @jest-environment jsdom
 */
import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import TopBar, { STREAMLINK_INSTALL_URL, UPDATED_NOTE_MS } from '../../../src/renderer/components/TopBar';
import { EXTERNAL_HOSTS, isAllowedExternalUrl } from '../../../src/main/url-policy';
import { mockElectronAPI } from '../../__mocks__/window-electron-api';
import { uiStore } from '../../../src/renderer/store/ui-store';
import { streamsStore } from '../../../src/renderer/store/streams-store';

function emptySlot(_i: number) {
  return { channel: null, quality: 'best' as const, volume: 1, delay: null, status: 'empty' as const, availableQualities: null };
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
    alwaysOnTop: false,
    locale: 'en',
    installingUpdate: null,
    updatedTo: null,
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

  it('missing banner: "How to install" opens the streamlink install page', () => {
    uiStore.setState({ streamlinkStatus: { available: false } });
    render(<TopBar />);
    fireEvent.click(screen.getByRole('button', { name: 'How to install' }));
    expect(mockElectronAPI.openExternal).toHaveBeenCalledWith(STREAMLINK_INSTALL_URL);
    expect(isAllowedExternalUrl(STREAMLINK_INSTALL_URL, EXTERNAL_HOSTS)).toBe(true);
  });

  it('missing banner on macOS shows the brew command with a copy button', () => {
    jest.useFakeTimers();
    const platform = jest.spyOn(navigator, 'platform', 'get').mockReturnValue('MacIntel');
    uiStore.setState({ streamlinkStatus: { available: false } });
    render(<TopBar />);
    expect(screen.getByText('brew install streamlink')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Copy command' }));
    expect(mockElectronAPI.copyText).toHaveBeenCalledWith('brew install streamlink');
    expect(screen.getByRole('button', { name: 'Copied' })).toBeInTheDocument();
    act(() => { jest.advanceTimersByTime(2000); });
    expect(screen.getByRole('button', { name: 'Copy command' })).toBeInTheDocument();
    platform.mockRestore();
    jest.useRealTimers();
  });

  it('missing banner elsewhere has no brew hint', () => {
    const platform = jest.spyOn(navigator, 'platform', 'get').mockReturnValue('Win32');
    uiStore.setState({ streamlinkStatus: { available: false } });
    render(<TopBar />);
    expect(screen.queryByText('brew install streamlink')).toBeNull();
    platform.mockRestore();
  });

  it('"Check again" looks for streamlink again and, once found, restarts tiles that failed without it', async () => {
    uiStore.setState({ streamlinkStatus: { available: false } });
    streamsStore.setState({ slots: [
      { ...emptySlot(0), channel: 'a', status: 'error' as const, errorReason: 'streamlink_missing' as const },
      { ...emptySlot(1), channel: 'b', status: 'error' as const, errorReason: 'not_found' as const },
      { ...emptySlot(2), channel: 'c', status: 'playing' as const },
      emptySlot(3),
    ] });
    render(<TopBar />);
    mockElectronAPI.recheckStreamlink.mockResolvedValueOnce(false);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Check again' })); });
    expect(mockElectronAPI.recheckStreamlink).toHaveBeenCalledTimes(1);
    expect(mockElectronAPI.refreshStream).not.toHaveBeenCalled();

    mockElectronAPI.recheckStreamlink.mockResolvedValueOnce(true);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Check again' })); });
    expect(mockElectronAPI.refreshStream).toHaveBeenCalledTimes(1);
    expect(mockElectronAPI.refreshStream).toHaveBeenCalledWith(0, 'a', 'best');
  });

  it('the + button opens the Add streams panel (for no particular tile)', () => {
    uiStore.setState({ addStreams: null });
    render(<TopBar />);
    const plus = screen.getByRole('button', { name: 'Add streams (A)' });
    expect(plus).toHaveAttribute('title', 'Add streams (A)');
    fireEvent.click(plus);
    expect(uiStore.getState().addStreams).toEqual({ slot: null, tab: 'channel' });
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
    expect(screen.getByText('Checking Streamlink installation…')).toBeInTheDocument();
  });

  it('shows downloading banner when downloading=true', () => {
    uiStore.setState({ streamlinkStatus: { available: false, downloading: true, progress: 42 } });
    render(<TopBar />);
    expect(screen.getByText('Downloading Streamlink… 42%')).toBeInTheDocument();
  });

  it('shows extracting banner when extracting=true', () => {
    uiStore.setState({ streamlinkStatus: { available: false, extracting: true, progress: 75 } });
    render(<TopBar />);
    expect(screen.getByText('Extracting Streamlink… 75%')).toBeInTheDocument();
  });

  it('shows background download progress for an app update, with no link to GitHub', () => {
    uiStore.setState({
      appVersion: '1.0.0',
      updateInfo: { app: { latestVersion: '1.1.0', releaseUrl: 'https://example.com' } },
      updateProgress: 45,
    });
    render(<TopBar />);
    expect(screen.getByText('Downloading update… 45%')).toBeInTheDocument();
    expect(screen.queryByTitle('App update available: v1.1.0')).not.toBeInTheDocument();
    expect(screen.queryByText('Restart to update')).not.toBeInTheDocument();
  });

  it('shows 0% before the first progress event arrives', () => {
    uiStore.setState({
      appVersion: '1.0.0',
      updateInfo: { app: { latestVersion: '1.1.0', releaseUrl: 'https://example.com' } },
    });
    render(<TopBar />);
    expect(screen.getByText('Downloading update… 0%')).toBeInTheDocument();
  });

  it('keeps a streamlink release link out of the bar (it lives in Settings > About)', () => {
    uiStore.setState({
      streamlinkStatus: { available: true, version: '6.0.0' },
      updateInfo: { streamlink: { latestVersion: '6.1.0', releaseUrl: 'https://example.com/sl' } },
      dismissedUpdates: {},
    });
    render(<TopBar />);
    expect(screen.queryByTitle('Streamlink update available: v6.1.0')).not.toBeInTheDocument();
    expect(screen.queryByText(/6\.1\.0/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Dismiss' })).not.toBeInTheDocument();
  });

  it('dismissed app update badge disappears when version matches dismissedUpdates.app', () => {
    uiStore.setState({
      appVersion: '1.0.0',
      updateInfo: { app: { latestVersion: '1.1.0', releaseUrl: 'https://example.com' } },
      dismissedUpdates: { app: '1.1.0' },
    });
    render(<TopBar />);
    expect(screen.queryByText(/Downloading update/)).not.toBeInTheDocument();
  });

  it('clicking dismiss on a downloading app update hides it', () => {
    uiStore.setState({
      appVersion: '1.0.0',
      updateInfo: { app: { latestVersion: '1.1.0', releaseUrl: 'https://example.com' } },
      updateProgress: 10,
    });
    render(<TopBar />);
    const note = screen.getByText('Downloading update… 10%');
    fireEvent.click(note.nextElementSibling as HTMLElement);
    expect(uiStore.getState().dismissedUpdates.app).toBe('1.1.0');
    expect(screen.queryByText(/Downloading/)).not.toBeInTheDocument();
  });

  it('falls back to the release page link when the background download failed', () => {
    uiStore.setState({
      appVersion: '1.0.0',
      updateInfo: { app: { latestVersion: '1.1.0', releaseUrl: 'https://example.com' } },
      updateFailed: true,
    });
    render(<TopBar />);
    expect(screen.queryByText(/Downloading/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Update failed: download v1\.1\.0/ }));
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
    // The installing card (App) explains what happens next.
    expect(uiStore.getState().installingUpdate).toBe('1.1.0');
  });

  it('says "Updated to v…" for the first minute after an update, then drops it', () => {
    jest.useFakeTimers();
    try {
      uiStore.setState({ updatedTo: '1.2.3' });
      render(<TopBar />);
      expect(screen.getByText('Updated to v1.2.3')).toBeInTheDocument();
      act(() => { jest.advanceTimersByTime(UPDATED_NOTE_MS); });
      expect(screen.queryByText('Updated to v1.2.3')).not.toBeInTheDocument();
    } finally {
      jest.useRealTimers();
    }
  });

  it('shows no "Updated to" note on a normal launch', () => {
    render(<TopBar />);
    expect(screen.queryByText(/Updated to/)).not.toBeInTheDocument();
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
    expect(pinBtn).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(pinBtn);
    expect(mockElectronAPI.setAlwaysOnTop).toHaveBeenCalledWith(true);
    expect(uiStore.getState().alwaysOnTop).toBe(true);
    expect(pinBtn).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(pinBtn);
    expect(mockElectronAPI.setAlwaysOnTop).toHaveBeenCalledWith(false);
    expect(uiStore.getState().alwaysOnTop).toBe(false);
  });

  it('always-on-top button starts pressed when the saved preference is on', () => {
    uiStore.setState({ alwaysOnTop: true });
    render(<TopBar />);
    expect(screen.getByTitle('Always on top')).toHaveAttribute('aria-pressed', 'true');
    expect(mockElectronAPI.setAlwaysOnTop).not.toHaveBeenCalled();
  });

  it('shows live stream count', () => {
    streamsStore.setState({
      slots: [
        { channel: 'xqc', quality: 'best', volume: 1, delay: null, status: 'playing', availableQualities: null },
        { channel: 'shroud', quality: 'best', volume: 1, delay: null, status: 'playing', availableQualities: null },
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
        { channel: 'xqc', quality: 'best', volume: 1, delay: null, status: 'paused', availableQualities: null },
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
        { channel: 'xqc', quality: 'best', volume: 1, delay: null, status: 'playing', availableQualities: null },
        { channel: 'shroud', quality: 'best', volume: 1, delay: null, status: 'paused', availableQualities: null },
        ...Array.from({ length: 2 }, (_, i) => emptySlot(i + 2)),
      ],
    });
    uiStore.setState({ appVersion: '1.0.0' });
    render(<TopBar />);
    expect(screen.getByText('1 live')).toBeInTheDocument();
    expect(screen.getByText('1 paused')).toBeInTheDocument();
  });

  it('shows no app or streamlink version (they live in Settings > About)', () => {
    uiStore.setState({ appVersion: '1.2.3', streamlinkStatus: { available: true, version: '6.7.8' } });
    render(<TopBar />);
    expect(screen.queryByText(/1\.2\.3/)).not.toBeInTheDocument();
    expect(screen.queryByText(/6\.7\.8/)).not.toBeInTheDocument();
  });

  it('puts a dot between the live count and an update state, and none around a lone item', () => {
    streamsStore.setState({
      slots: [
        { channel: 'xqc', quality: 'best', volume: 1, delay: null, status: 'playing', availableQualities: null },
        ...Array.from({ length: 3 }, (_, i) => emptySlot(i + 1)),
      ],
    });
    const { container, unmount } = render(<TopBar />);
    expect(screen.getByText('1 live')).toBeInTheDocument();
    expect(container.textContent).not.toContain('·');
    unmount();

    uiStore.setState({ streamlinkStatus: { available: true, version: '8.6.2', updating: true, progress: 5 } });
    const { container: c2 } = render(<TopBar />);
    expect(c2.textContent).toContain('1 live·Updating Streamlink… 5%');
  });

  it('clicking dismiss X button on app update dismisses it', () => {
    uiStore.setState({
      appVersion: '1.0.0',
      updateInfo: { app: { latestVersion: '1.1.0', releaseUrl: 'https://example.com' } },
      dismissedUpdates: {},
      updateReady: false,
    });
    render(<TopBar />);
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(uiStore.getState().dismissedUpdates.app).toBe('1.1.0');
  });

  describe('background streamlink update', () => {
    afterEach(() => jest.useRealTimers());

    it('shows streamlink update progress in the bar', () => {
      uiStore.setState({ streamlinkStatus: { available: true, version: '8.6.2', updating: true, progress: 45 } });
      render(<TopBar />);
      expect(screen.getByText('Updating Streamlink… 45%')).toBeInTheDocument();
    });

    it('shows "Streamlink updated" for a few seconds after the update finishes', () => {
      jest.useFakeTimers();
      uiStore.setState({ streamlinkStatus: { available: true, version: '8.6.2', updating: true, progress: 100 } });
      render(<TopBar />);
      act(() => { uiStore.setState({ streamlinkStatus: { available: true, version: '8.7.0' } }); });
      expect(screen.getByText('Streamlink updated')).toBeInTheDocument();
      act(() => { jest.advanceTimersByTime(8000); });
      expect(screen.queryByText('Streamlink updated')).not.toBeInTheDocument();
    });

    it('does not show "updated" when an update fails (same version comes back)', () => {
      uiStore.setState({ streamlinkStatus: { available: true, version: '8.6.2', updating: true, progress: 30 } });
      render(<TopBar />);
      act(() => { uiStore.setState({ streamlinkStatus: { available: true, version: '8.6.2' } }); });
      expect(screen.queryByText('Streamlink updated')).not.toBeInTheDocument();
      expect(screen.queryByText(/Updating/)).not.toBeInTheDocument();
    });
  });
});

describe('TopBar — problem counts', () => {
  function setStatuses(statuses: string[]) {
    streamsStore.setState({ slots: statuses.map((status, i) => ({ ...emptySlot(i), channel: status === 'empty' ? null : `c${i}`, status: status as never })) });
    document.querySelectorAll('[data-slot-index]').forEach(e => e.remove());
    statuses.forEach((_, i) => {
      const el = document.createElement('div');
      el.tabIndex = 0;
      el.dataset.slotIndex = String(i);
      document.body.appendChild(el);
    });
  }

  it('shows offline and error counts only when there are any', () => {
    setStatuses(['playing', 'playing']);
    const { rerender } = render(<TopBar />);
    expect(screen.queryByTitle('Show offline streams')).toBeNull();
    expect(screen.queryByTitle('Show streams that cannot play')).toBeNull();
    act(() => setStatuses(['playing', 'offline', 'error', 'network_error']));
    rerender(<TopBar />);
    expect(screen.getByTitle('Show offline streams')).toHaveTextContent('1 offline');
    expect(screen.getByTitle('Show streams that cannot play')).toHaveTextContent('2 errors');
  });

  it('only problems (nothing live) still shows the counts; Russian plurals', () => {
    uiStore.setState({ locale: 'ru' });
    setStatuses(['error', 'empty']);
    render(<TopBar />);
    expect(screen.getByTitle('Показать стримы, которые не играют')).toHaveTextContent('1 ошибка');
  });

  it('a click focuses the first matching tile and outlines all matching tiles', () => {
    jest.useFakeTimers();
    setStatuses(['playing', 'offline', 'error', 'offline']);
    render(<TopBar />);
    fireEvent.click(screen.getByTitle('Show offline streams'));
    expect(document.activeElement).toBe(document.querySelector('[data-slot-index="1"]'));
    expect(uiStore.getState().highlightSlots).toEqual([1, 3]);
    fireEvent.click(screen.getByTitle('Show streams that cannot play'));
    expect(uiStore.getState().highlightSlots).toEqual([2]);
    act(() => { jest.runOnlyPendingTimers(); });
    expect(uiStore.getState().highlightSlots).toEqual([]);
    jest.useRealTimers();
  });
});
