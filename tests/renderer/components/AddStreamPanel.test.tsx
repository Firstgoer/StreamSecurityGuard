/**
 * @jest-environment jsdom
 */
import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AddStreamPanel from '../../../src/renderer/components/AddStreamPanel';
import { mockElectronAPI } from '../../__mocks__/window-electron-api';
import { streamsStore } from '../../../src/renderer/store/streams-store';
import { layoutStore } from '../../../src/renderer/store/layout-store';
import { uiStore } from '../../../src/renderer/store/ui-store';

function emptySlot(_i: number) {
  return { channel: null, quality: 'best' as const, volume: 1, delay: null, status: 'empty' as const, availableQualities: null };
}

beforeEach(() => {
  (window as any).electronAPI = mockElectronAPI;
  jest.clearAllMocks();
  streamsStore.setState({ slots: Array.from({ length: 4 }, (_, i) => emptySlot(i)) });
  layoutStore.setState({ slotCount: 4, mainSlot: null, windowWidth: 1280, windowHeight: 720 });
  mockElectronAPI.getFollowing.mockResolvedValue({ live: [], offline: [] });
  uiStore.setState({ saveQualityState: true, streamQualities: {}, defaultQuality: 'best' });
});

describe('AddStreamPanel', () => {
  it('renders the input and add button', () => {
    render(<AddStreamPanel slotIndex={0} onClose={jest.fn()} />);
    expect(screen.getByPlaceholderText(/channel name/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^add$/i })).toBeInTheDocument();
  });

  it('extracts channel name from full twitch.tv URL', async () => {
    const user = userEvent.setup();
    render(<AddStreamPanel slotIndex={0} onClose={jest.fn()} />);

    const input = screen.getByPlaceholderText(/channel name/i);
    await user.type(input, 'https://www.twitch.tv/xqc');
    expect((input as HTMLInputElement).value).toBe('xqc');
  });

  it('uses raw input as channel name when not a twitch URL', async () => {
    const user = userEvent.setup();
    render(<AddStreamPanel slotIndex={0} onClose={jest.fn()} />);

    const input = screen.getByPlaceholderText(/channel name/i);
    await user.type(input, 'pokimane');
    expect((input as HTMLInputElement).value).toBe('pokimane');
  });

  it('clicking Add calls electronAPI.addStream with lowercase channel name', async () => {
    const user = userEvent.setup();
    render(<AddStreamPanel slotIndex={0} onClose={jest.fn()} />);

    await user.type(screen.getByPlaceholderText(/channel name/i), 'SHROUD');
    await user.click(screen.getByRole('button', { name: /^add$/i }));

    await waitFor(() => {
      expect(mockElectronAPI.addStream).toHaveBeenCalledWith(0, 'shroud', 'best');
    });
  });

  it('pressing Enter in the input calls addStream', async () => {
    const user = userEvent.setup();
    render(<AddStreamPanel slotIndex={0} onClose={jest.fn()} />);

    await user.type(screen.getByPlaceholderText(/channel name/i), 'channel{Enter}');

    await waitFor(() => {
      expect(mockElectronAPI.addStream).toHaveBeenCalledWith(0, 'channel', 'best');
    });
  });

  it('renders live following channels when getFollowing resolves with data', async () => {
    mockElectronAPI.getFollowing.mockResolvedValueOnce({
      live: [{ login: 'xqc', title: 'Gaming' }, { login: 'pokimane', title: 'IRL' }],
      offline: [],
    });
    render(<AddStreamPanel slotIndex={0} onClose={jest.fn()} />);

    await waitFor(() => {
      expect(screen.getByText('xqc')).toBeInTheDocument();
      expect(screen.getByText('pokimane')).toBeInTheDocument();
    });
  });

  it('clicking an offline channel calls addStream', async () => {
    const user = userEvent.setup();
    mockElectronAPI.getFollowing.mockResolvedValueOnce({
      live: [],
      offline: ['ninja'],
    });
    render(<AddStreamPanel slotIndex={0} onClose={jest.fn()} />);

    await waitFor(() => screen.getByText('ninja'));
    await user.click(screen.getByText('ninja'));

    await waitFor(() => {
      expect(mockElectronAPI.addStream).toHaveBeenCalledWith(0, 'ninja', 'best');
    });
  });

  it('clicking a live channel selects it (toggleLive)', async () => {
    const user = userEvent.setup();
    mockElectronAPI.getFollowing.mockResolvedValueOnce({
      live: [{ login: 'xqc', title: 'Gaming' }],
      offline: [],
    });
    render(<AddStreamPanel slotIndex={0} onClose={jest.fn()} />);

    await waitFor(() => screen.getByText('xqc'));
    const liveBtn = screen.getByText('xqc').closest('button')!;
    expect(liveBtn.textContent).toContain('☐');

    await user.click(liveBtn);
    expect(liveBtn.textContent).toContain('☑');
  });

  it('add button with empty input returns early without calling addStream', async () => {
    const user = userEvent.setup();
    const onClose = jest.fn();
    render(<AddStreamPanel slotIndex={0} onClose={onClose} />);
    const input = screen.getByPlaceholderText('Channel name...') as HTMLInputElement;
    // Leave input empty, just click Add
    expect(input.value).toBe('');
    await user.click(screen.getByRole('button', { name: 'Add' }));
    expect(mockElectronAPI.addStream).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('getFollowing returns offline: null — falls back to empty array', async () => {
    mockElectronAPI.getFollowing.mockResolvedValueOnce({
      live: [{ login: 'xqc', title: 'Gaming' }],
      offline: null as unknown as string[], // malformed IPC payload on purpose
    });
    render(<AddStreamPanel slotIndex={0} onClose={jest.fn()} />);
    await waitFor(() => screen.getByText('xqc'));
    // No offline section should appear (null treated as empty array)
    expect(screen.queryByText(/offline/i)).not.toBeInTheDocument();
  });

  it('clicking a selected live channel deselects it', async () => {
    const user = userEvent.setup();
    mockElectronAPI.getFollowing.mockResolvedValueOnce({
      live: [{ login: 'xqc', title: 'Gaming' }],
      offline: [],
    });
    render(<AddStreamPanel slotIndex={0} onClose={jest.fn()} />);

    await waitFor(() => screen.getByText('xqc'));
    const liveBtn = screen.getByText('xqc').closest('button')!;

    // Select then deselect
    await user.click(liveBtn);
    expect(liveBtn.textContent).toContain('☑');
    await user.click(liveBtn);
    expect(liveBtn.textContent).toContain('☐');
  });

  it('Add Selected button calls addStream for each selected live channel', async () => {
    const user = userEvent.setup();
    mockElectronAPI.getFollowing.mockResolvedValueOnce({
      live: [
        { login: 'xqc', title: 'Gaming' },
        { login: 'pokimane', title: 'IRL' },
      ],
      offline: [],
    });
    const onClose = jest.fn();
    render(<AddStreamPanel slotIndex={0} onClose={onClose} />);

    await waitFor(() => screen.getByText('xqc'));

    // Select both live channels
    await user.click(screen.getByText('xqc').closest('button')!);
    await user.click(screen.getByText('pokimane').closest('button')!);

    // Click "Add Selected (2)"
    const addSelectedBtn = screen.getByRole('button', { name: /add selected/i });
    await user.click(addSelectedBtn);

    await waitFor(() => {
      expect(mockElectronAPI.addStream).toHaveBeenCalledWith(0, 'xqc', 'best');
      expect(mockElectronAPI.addStream).toHaveBeenCalledWith(1, 'pokimane', 'best');
    });
    expect(onClose).toHaveBeenCalled();
  });

  // B1
  it('Add uses the saved quality for the channel, else the default quality', async () => {
    const user = userEvent.setup();
    uiStore.setState({ streamQualities: { xqc: '720p60' }, defaultQuality: '480p' });
    const { unmount } = render(<AddStreamPanel slotIndex={0} onClose={jest.fn()} />);

    await user.type(screen.getByPlaceholderText(/channel name/i), 'xqc');
    await user.click(screen.getByRole('button', { name: /^add$/i }));
    await waitFor(() => expect(mockElectronAPI.addStream).toHaveBeenCalledWith(0, 'xqc', '720p60'));
    expect(streamsStore.getState().slots[0].quality).toBe('720p60');
    unmount();

    render(<AddStreamPanel slotIndex={1} onClose={jest.fn()} />);
    await user.type(screen.getByPlaceholderText(/channel name/i), 'shroud');
    await user.click(screen.getByRole('button', { name: /^add$/i }));
    await waitFor(() => expect(mockElectronAPI.addStream).toHaveBeenCalledWith(1, 'shroud', '480p'));
  });

  it('Add Selected uses each channel\'s saved or default quality', async () => {
    const user = userEvent.setup();
    uiStore.setState({ streamQualities: { xqc: '720p60' }, defaultQuality: '360p' });
    mockElectronAPI.getFollowing.mockResolvedValueOnce({
      live: [{ login: 'xqc', title: 'a' }, { login: 'pokimane', title: 'b' }],
      offline: [],
    });
    render(<AddStreamPanel slotIndex={0} onClose={jest.fn()} />);
    await waitFor(() => screen.getByText('xqc'));
    await user.click(screen.getByText('xqc').closest('button')!);
    await user.click(screen.getByText('pokimane').closest('button')!);
    await user.click(screen.getByRole('button', { name: /add selected/i }));

    await waitFor(() => {
      expect(mockElectronAPI.addStream).toHaveBeenCalledWith(0, 'xqc', '720p60');
      expect(mockElectronAPI.addStream).toHaveBeenCalledWith(1, 'pokimane', '360p');
    });
  });
});

describe('AddStreamPanel free tile count', () => {
  const live = { live: [{ login: 'xqc', title: 'Gaming' }], offline: [] };

  it('counts free tiles in English', async () => {
    uiStore.setState({ locale: 'en' });
    mockElectronAPI.getFollowing.mockResolvedValueOnce(live);
    render(<AddStreamPanel slotIndex={0} onClose={jest.fn()} />);
    await waitFor(() => expect(screen.getByText('4 of 4 tiles free')).toBeInTheDocument());
  });

  it('uses a number-neutral phrase in Russian', async () => {
    uiStore.setState({ locale: 'ru' });
    mockElectronAPI.getFollowing.mockResolvedValueOnce(live);
    render(<AddStreamPanel slotIndex={0} onClose={jest.fn()} />);
    await waitFor(() => expect(screen.getByText('Свободно слотов: 4 из 4')).toBeInTheDocument());
    uiStore.setState({ locale: 'en' });
  });
});
