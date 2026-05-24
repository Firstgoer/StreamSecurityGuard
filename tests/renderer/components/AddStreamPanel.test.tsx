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

function emptySlot(i: number) {
  return { index: i, channel: null, quality: 'best' as const, muted: true, volume: 1, delay: null, status: 'empty' as const, availableQualities: null };
}

beforeEach(() => {
  (window as any).electronAPI = mockElectronAPI;
  jest.clearAllMocks();
  streamsStore.setState({ slots: Array.from({ length: 4 }, (_, i) => emptySlot(i)) });
  layoutStore.setState({ slotCount: 4, mainSlot: null, windowWidth: 1280, windowHeight: 720 });
  mockElectronAPI.getFollowing.mockResolvedValue({ live: [], offline: [] });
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
});
