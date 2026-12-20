/**
 * @jest-environment jsdom
 */
import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import EditMode, { EDIT_SIZE, styles as editStyles } from '../../../src/renderer/components/EditMode';
import { modalBoxStyle } from '../../../src/renderer/components/ui';
import { mockElectronAPI } from '../../__mocks__/window-electron-api';
import { uiStore } from '../../../src/renderer/store/ui-store';
import { layoutStore } from '../../../src/renderer/store/layout-store';
import { streamsStore } from '../../../src/renderer/store/streams-store';

function emptySlot(_i: number) {
  return { channel: null, quality: 'best' as const, volume: 1, delay: null, status: 'empty' as const, availableQualities: null };
}

function filledSlot(_i: number, channel: string) {
  return { channel, quality: 'best' as const, volume: 1, delay: null, status: 'playing' as const, availableQualities: null };
}

const channels = () => streamsStore.getState().slots.map(s => s.channel);
const btn = (name: string) => screen.getByRole('button', { name });

beforeEach(() => {
  (window as any).electronAPI = mockElectronAPI;
  jest.clearAllMocks();
  mockElectronAPI.exitEditMode.mockResolvedValue(undefined);
  mockElectronAPI.removeStream.mockResolvedValue(undefined);
  mockElectronAPI.setSlotCount.mockResolvedValue(undefined);
  mockElectronAPI.swapStreams.mockResolvedValue(undefined);
  mockElectronAPI.addStream.mockResolvedValue(undefined);
  mockElectronAPI.getFollowing.mockResolvedValue({ live: [], offline: [] });
  uiStore.setState({ editMode: true, locale: 'en', chatOpen: false, streamQualities: {}, defaultQuality: 'best' });
  layoutStore.setState({ slotCount: 3, mainSlot: null, windowWidth: 1280, windowHeight: 720 });
  streamsStore.setState({
    slots: [
      filledSlot(0, 'xqc'),
      filledSlot(1, 'shroud'),
      emptySlot(2),
    ],
  });
});

describe('EditMode', () => {
  it('renders slot list with channels and labels', () => {
    render(<EditMode />);
    expect(screen.getByText('xqc')).toBeInTheDocument();
    expect(screen.getByText('shroud')).toBeInTheDocument();
    // empty slot gets a label
    expect(screen.getByText('Tile 3')).toBeInTheDocument();
  });

  it('shows slot count', () => {
    render(<EditMode />);
    expect(screen.getByText('3 tiles')).toBeInTheDocument();
  });

  it('shows active stream count', () => {
    render(<EditMode />);
    expect(screen.getByText('2 active / 3 configured')).toBeInTheDocument();
  });

  it('Close calls electronAPI.exitEditMode and setEditMode(false)', async () => {
    render(<EditMode />);
    fireEvent.click(btn('Close'));
    await waitFor(() => {
      expect(mockElectronAPI.exitEditMode).toHaveBeenCalled();
    });
    expect(uiStore.getState().editMode).toBe(false);
  });

  it('+ button increases slot count by 1', async () => {
    render(<EditMode />);
    fireEvent.click(btn('Add tile'));
    await waitFor(() => {
      expect(layoutStore.getState().slotCount).toBe(4);
    });
    expect(mockElectronAPI.setSlotCount).toHaveBeenCalledWith(expect.any(Object), []);
  });

  it('- button removes the last tile when it is empty', async () => {
    render(<EditMode />);
    fireEvent.click(btn('Remove tile'));
    await waitFor(() => {
      expect(layoutStore.getState().slotCount).toBe(2);
    });
    expect(mockElectronAPI.setSlotCount).toHaveBeenCalledWith(expect.any(Object), [2]);
    expect(mockElectronAPI.swapStreams).not.toHaveBeenCalled();
  });

  it('- button is disabled at 1 tile', async () => {
    layoutStore.setState({ slotCount: 1 });
    streamsStore.setState({ slots: [emptySlot(0)] });
    render(<EditMode />);
    expect(btn('Remove tile')).toBeDisabled();
    fireEvent.click(btn('Remove tile'));
    await new Promise(r => setTimeout(r, 0));
    expect(layoutStore.getState().slotCount).toBe(1);
  });

  it('- button removes an empty tile in the middle; later streams move up without restarting', async () => {
    streamsStore.setState({ slots: [filledSlot(0, 'xqc'), emptySlot(1), filledSlot(2, 'shroud')] });
    render(<EditMode />);
    fireEvent.click(btn('Remove tile'));
    await waitFor(() => {
      expect(layoutStore.getState().slotCount).toBe(2);
    });
    expect(channels()).toEqual(['xqc', 'shroud']);
    expect(mockElectronAPI.swapStreams).toHaveBeenCalledWith(1, 2);
    expect(mockElectronAPI.addStream).not.toHaveBeenCalled();
    expect(mockElectronAPI.removeStream).not.toHaveBeenCalled();
  });

  it('- button on a full grid asks before stopping the last stream; No keeps it', async () => {
    streamsStore.setState({ slots: [filledSlot(0, 'xqc'), filledSlot(1, 'shroud')] });
    layoutStore.setState({ slotCount: 2 });
    render(<EditMode />);
    fireEvent.click(btn('Remove tile'));
    expect(screen.getByText('Stop shroud and remove its tile?')).toBeInTheDocument();
    expect(btn('No')).toHaveFocus();
    expect(mockElectronAPI.setSlotCount).not.toHaveBeenCalled();
    fireEvent.click(btn('No'));
    expect(screen.queryByText('Stop shroud and remove its tile?')).not.toBeInTheDocument();
    await new Promise(r => setTimeout(r, 0));
    expect(mockElectronAPI.setSlotCount).not.toHaveBeenCalled();
    expect(layoutStore.getState().slotCount).toBe(2);
  });

  it('- button confirmation Yes removes the last tile and its stream', async () => {
    streamsStore.setState({ slots: [filledSlot(0, 'xqc'), filledSlot(1, 'shroud')] });
    layoutStore.setState({ slotCount: 2 });
    render(<EditMode />);
    fireEvent.click(btn('Remove tile'));
    fireEvent.click(btn('Yes'));
    await waitFor(() => {
      expect(layoutStore.getState().slotCount).toBe(1);
    });
    expect(mockElectronAPI.setSlotCount).toHaveBeenCalledWith(expect.any(Object), [1]);
    expect(channels()).toEqual(['xqc']);
  });

  it('Esc in the confirmation answers No without leaving edit mode', () => {
    streamsStore.setState({ slots: [filledSlot(0, 'xqc'), filledSlot(1, 'shroud')] });
    layoutStore.setState({ slotCount: 2 });
    const windowKeys = jest.fn();
    window.addEventListener('keydown', windowKeys);
    render(<EditMode />);
    fireEvent.click(btn('Remove tile'));
    fireEvent.keyDown(btn('No'), { key: 'Escape' });
    window.removeEventListener('keydown', windowKeys);
    expect(screen.queryByText('Stop shroud and remove its tile?')).not.toBeInTheDocument();
    expect(windowKeys).not.toHaveBeenCalled();
    fireEvent.click(btn('Remove tile'));
    fireEvent.keyDown(btn('No'), { key: 'Enter' });
    expect(screen.getByText('Stop shroud and remove its tile?')).toBeInTheDocument();
  });

  it('quiet remove (×) on a filled tile calls electronAPI.removeStream', async () => {
    render(<EditMode />);
    const remove = btn('Remove xqc');
    expect(remove).toHaveClass('ssg-quiet-btn', 'ssg-quiet-remove');
    expect(remove).toHaveAttribute('title', 'Remove xqc');
    fireEvent.click(remove);
    await waitFor(() => {
      expect(mockElectronAPI.removeStream).toHaveBeenCalledWith(0);
    });
    expect(streamsStore.getState().slots[0].channel).toBeNull();
  });

  it('+ on an empty tile opens the Add streams panel for that tile', () => {
    uiStore.setState({ addStreams: null });
    render(<EditMode />);
    const add = btn('Add stream to tile 3');
    expect(add).toHaveClass('ssg-quiet-btn');
    expect(add).not.toHaveClass('ssg-quiet-remove');
    fireEvent.click(add);
    expect(uiStore.getState().addStreams).toEqual({ slot: 2, tab: 'channel' });
  });

  it('- button clears mainSlot when mainSlot would be out of bounds', async () => {
    layoutStore.setState({ slotCount: 3, mainSlot: 2 });
    render(<EditMode />);
    fireEvent.click(btn('Remove tile'));
    await waitFor(() => {
      expect(layoutStore.getState().mainSlot).toBeNull();
    });
  });

  it('- button calls the IPC before shrinking either store, with bounds for the new count', async () => {
    let storesAtIpc: { layout: number; streams: number } | null = null;
    mockElectronAPI.setSlotCount.mockImplementation(async () => {
      storesAtIpc = {
        layout: layoutStore.getState().slotCount,
        streams: streamsStore.getState().slots.length,
      };
    });
    render(<EditMode />);
    fireEvent.click(btn('Remove tile'));
    await waitFor(() => {
      expect(streamsStore.getState().slots).toHaveLength(2);
    });
    expect(storesAtIpc).toEqual({ layout: 3, streams: 3 });
    const boundsMap = mockElectronAPI.setSlotCount.mock.calls[0][0];
    expect(Object.keys(boundsMap)).toEqual(['0', '1']);
    expect(layoutStore.getState().slotCount).toBe(2);
  });

  it('- button keeps a main slot that still fits', async () => {
    layoutStore.setState({ slotCount: 3, mainSlot: 0 });
    uiStore.setState({ chatOpen: true });
    render(<EditMode />);
    fireEvent.click(btn('Remove tile'));
    await waitFor(() => {
      expect(layoutStore.getState().slotCount).toBe(2);
    });
    expect(layoutStore.getState().mainSlot).toBe(0);
  });

  it('+ at the maximum slot count is disabled and does nothing', async () => {
    layoutStore.setState({ slotCount: 20 });
    render(<EditMode />);
    expect(btn('Add tile')).toBeDisabled();
    fireEvent.click(btn('Add tile'));
    await new Promise(r => setTimeout(r, 0));
    expect(mockElectronAPI.setSlotCount).not.toHaveBeenCalled();
  });
});

describe('EditMode channel editing', () => {
  const input = () => screen.getByRole('textbox', { name: 'Channel for stream 2' });

  it('click the channel name, type a link, Enter: replaces only that tile at its saved quality', async () => {
    uiStore.setState({ saveQualityState: true, streamQualities: { zed: '720p60' } });
    render(<EditMode />);
    fireEvent.click(btn('Change channel: shroud'));
    expect(input()).toHaveFocus();
    expect(input()).toHaveValue('shroud');
    fireEvent.change(input(), { target: { value: ' https://www.twitch.tv/Zed ' } });
    fireEvent.keyDown(input(), { key: 'Enter' });
    await waitFor(() => {
      expect(mockElectronAPI.addStream).toHaveBeenCalledWith(1, 'zed', '720p60');
    });
    expect(mockElectronAPI.addStream).toHaveBeenCalledTimes(1);
    expect(channels()).toEqual(['xqc', 'zed', null]);
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    // Focus goes back to the (renamed) channel button.
    await waitFor(() => expect(btn('Change channel: zed')).toHaveFocus());
  });

  it('blur commits too', async () => {
    render(<EditMode />);
    fireEvent.click(btn('Change channel: shroud'));
    fireEvent.change(input(), { target: { value: 'zed' } });
    fireEvent.blur(input());
    await waitFor(() => {
      expect(mockElectronAPI.addStream).toHaveBeenCalledWith(1, 'zed', 'best');
    });
  });

  it('Esc cancels without leaving edit mode', () => {
    render(<EditMode />);
    fireEvent.click(btn('Change channel: shroud'));
    fireEvent.change(input(), { target: { value: 'zed' } });
    fireEvent.keyDown(input(), { key: 'Escape' });
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(mockElectronAPI.addStream).not.toHaveBeenCalled();
    expect(channels()).toEqual(['xqc', 'shroud', null]);
    expect(btn('Change channel: shroud')).toHaveFocus();
  });

  it('an unchanged or empty name does nothing; other keys keep editing', () => {
    render(<EditMode />);
    fireEvent.click(btn('Change channel: shroud'));
    fireEvent.keyDown(input(), { key: 'a' });
    expect(input()).toBeInTheDocument();
    fireEvent.change(input(), { target: { value: ' Shroud ' } });
    fireEvent.keyDown(input(), { key: 'Enter' });
    fireEvent.click(btn('Change channel: shroud'));
    fireEvent.change(input(), { target: { value: '  ' } });
    fireEvent.blur(input());
    expect(mockElectronAPI.addStream).not.toHaveBeenCalled();
    expect(channels()).toEqual(['xqc', 'shroud', null]);
  });
});

describe('EditMode reorder', () => {
  it('up / down move a stream without restarting any tile', async () => {
    render(<EditMode />);
    fireEvent.click(btn('Move tile 2 up'));
    await waitFor(() => expect(channels()).toEqual(['shroud', 'xqc', null]));
    expect(mockElectronAPI.swapStreams).toHaveBeenCalledWith(1, 0);
    // At the top now: focus moves to the row's down button.
    await waitFor(() => expect(btn('Move tile 1 down')).toHaveFocus());
    fireEvent.click(btn('Move tile 1 down'));
    await waitFor(() => expect(channels()).toEqual(['xqc', 'shroud', null]));
    await waitFor(() => expect(btn('Move tile 2 down')).toHaveFocus());
    expect(mockElectronAPI.addStream).not.toHaveBeenCalled();
    expect(mockElectronAPI.refreshStream).not.toHaveBeenCalled();
    expect(mockElectronAPI.removeStream).not.toHaveBeenCalled();
  });

  it('the first row cannot move up and the last cannot move down', () => {
    render(<EditMode />);
    expect(btn('Move tile 1 up')).toBeDisabled();
    expect(btn('Move tile 3 down')).toBeDisabled();
    expect(btn('Move tile 2 up')).toBeEnabled();
  });

  it('runs one move at a time', async () => {
    let finish: () => void = () => undefined;
    mockElectronAPI.swapStreams.mockImplementationOnce(() => new Promise<void>(r => { finish = r; }));
    render(<EditMode />);
    fireEvent.click(btn('Move tile 2 up'));
    await waitFor(() => expect(btn('Move tile 3 up')).toBeDisabled());
    fireEvent.click(btn('Move tile 3 up'));
    await act(async () => { finish(); });
    await waitFor(() => expect(btn('Move tile 3 up')).toBeEnabled());
    expect(mockElectronAPI.swapStreams).toHaveBeenCalledTimes(1);
  });

  it('drag and drop moves a stream to the drop row', async () => {
    const { container } = render(<EditMode />);
    const handle = container.querySelector('[data-drag-handle="0"]') as HTMLElement;
    expect(handle).toHaveAttribute('title', 'Drag to reorder');
    const dataTransfer = { setData: jest.fn(), effectAllowed: '' };
    fireEvent.dragStart(handle, { dataTransfer });
    expect(dataTransfer.setData).toHaveBeenCalledWith('text/plain', '1');
    const target = container.querySelector('[data-row="2"]') as HTMLElement;
    expect(fireEvent.dragOver(target)).toBe(false); // default prevented: a valid drop target
    fireEvent.drop(target);
    await waitFor(() => expect(channels()).toEqual(['shroud', null, 'xqc']));
    expect(mockElectronAPI.swapStreams.mock.calls).toEqual([[0, 1], [1, 2]]);
  });

  it('a drop with nothing dragged, or on the same row, does nothing', async () => {
    const { container } = render(<EditMode />);
    const row = (i: number) => container.querySelector(`[data-row="${i}"]`) as HTMLElement;
    expect(fireEvent.dragOver(row(1))).toBe(true);
    fireEvent.drop(row(1));
    const handle = container.querySelector('[data-drag-handle="1"]') as HTMLElement;
    fireEvent.dragStart(handle, { dataTransfer: { setData: jest.fn() } });
    fireEvent.drop(row(1));
    fireEvent.dragStart(handle, { dataTransfer: { setData: jest.fn() } });
    fireEvent.dragEnd(handle);
    fireEvent.drop(row(0));
    await new Promise(r => setTimeout(r, 0));
    expect(mockElectronAPI.swapStreams).not.toHaveBeenCalled();
  });
});

describe('EditMode text and size', () => {
  it('agrees the Russian tile count with the number', () => {
    uiStore.setState({ locale: 'ru' });
    layoutStore.setState({ slotCount: 2 });
    streamsStore.setState({ slots: [filledSlot(0, 'xqc'), emptySlot(1)] });
    render(<EditMode />);
    expect(screen.getByText('2 места')).toBeInTheDocument();
    expect(screen.getByText('Активных: 1 из 2')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Переместить место 1 ниже' })).toBeInTheDocument();
  });

  it('says "1 tile" in English', () => {
    layoutStore.setState({ slotCount: 1 });
    streamsStore.setState({ slots: [emptySlot(0)] });
    render(<EditMode />);
    expect(screen.getByText('1 tile')).toBeInTheDocument();
  });

  it('fits small windows and scrolls the tile list inside the panel', () => {
    expect(modalBoxStyle(EDIT_SIZE).width).toBe('min(480px, calc(100vw - 32px))');
    expect(modalBoxStyle(EDIT_SIZE).maxHeight).toBe('80vh');
    expect(editStyles.grid).toMatchObject({ overflowY: 'auto', minHeight: 0 });
  });
});

describe('EditMode display names', () => {
  it('shows the channel display name; editing starts from the login', () => {
    streamsStore.setState({ slots: [{ ...filledSlot(0, 'xqc'), meta: { title: '', category: '', author: 'xQc' } }] });
    layoutStore.setState({ slotCount: 1 });
    render(<EditMode />);
    const name = screen.getByRole('button', { name: 'Change channel: xQc' });
    expect(name).toHaveTextContent('xQc');
    fireEvent.click(name);
    expect(screen.getByRole('textbox')).toHaveValue('xqc');
  });
});
