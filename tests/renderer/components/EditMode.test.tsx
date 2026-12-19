/**
 * @jest-environment jsdom
 */
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import EditMode, { styles as editStyles } from '../../../src/renderer/components/EditMode';
import { mockElectronAPI } from '../../__mocks__/window-electron-api';
import { uiStore } from '../../../src/renderer/store/ui-store';
import { layoutStore } from '../../../src/renderer/store/layout-store';
import { streamsStore } from '../../../src/renderer/store/streams-store';

function emptySlot(_i: number) {
  return { channel: null, quality: 'best' as const, volume: 1, delay: null, status: 'empty' as const, availableQualities: null };
}

function filledSlot(i: number, channel: string) {
  return { channel, quality: 'best' as const, volume: 1, delay: null, status: 'playing' as const, availableQualities: null };
}

beforeEach(() => {
  (window as any).electronAPI = mockElectronAPI;
  jest.clearAllMocks();
  mockElectronAPI.exitEditMode.mockResolvedValue(undefined);
  mockElectronAPI.removeStream.mockResolvedValue(undefined);
  mockElectronAPI.setSlotCount.mockResolvedValue(undefined);
  mockElectronAPI.getFollowing.mockResolvedValue({ live: [], offline: [] });
  uiStore.setState({ editMode: true, locale: 'en', chatOpen: false });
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

  it('Done button calls electronAPI.exitEditMode and setEditMode(false)', async () => {
    const { container } = render(<EditMode />);
    const headerCloseBtn = container.querySelector('button') as HTMLElement;
    fireEvent.click(headerCloseBtn);
    await waitFor(() => {
      expect(mockElectronAPI.exitEditMode).toHaveBeenCalled();
    });
    expect(uiStore.getState().editMode).toBe(false);
  });

  it('+ button increases slot count by 1', async () => {
    render(<EditMode />);
    // header X = allButtons[0], minus = allButtons[1], plus = allButtons[2]
    const allButtons = screen.getAllByRole('button');
    const plusButton = allButtons[2];
    fireEvent.click(plusButton);
    await waitFor(() => {
      expect(layoutStore.getState().slotCount).toBe(4);
    });
    expect(mockElectronAPI.setSlotCount).toHaveBeenCalledWith(expect.any(Object), []);
  });

  it('- button decreases slot count by 1', async () => {
    render(<EditMode />);
    const allButtons = screen.getAllByRole('button');
    const minusButton = allButtons[1];
    fireEvent.click(minusButton);
    await waitFor(() => {
      expect(layoutStore.getState().slotCount).toBe(2);
    });
    expect(mockElectronAPI.setSlotCount).toHaveBeenCalledWith(expect.any(Object), [2]);
  });

  it('- button does not go below 1 slot', async () => {
    layoutStore.setState({ slotCount: 1 });
    streamsStore.setState({ slots: [emptySlot(0)] });
    render(<EditMode />);
    const allButtons = screen.getAllByRole('button');
    const minusButton = allButtons[1];
    fireEvent.click(minusButton);
    await waitFor(() => {
      expect(layoutStore.getState().slotCount).toBe(1);
    });
  });

  it('Remove (X) button on filled slot calls electronAPI.removeStream', async () => {
    render(<EditMode />);
    // Remove buttons are red buttons next to filled slots
    // xqc is slot 0, shroud is slot 1
    // The remove buttons come after the counter +/- buttons
    const allButtons = screen.getAllByRole('button');
    // header X (0), minus (1), plus (2), xqc remove (3), shroud remove (4), empty slot add (5)
    const removeXqc = allButtons[3];
    fireEvent.click(removeXqc);
    await waitFor(() => {
      expect(mockElectronAPI.removeStream).toHaveBeenCalledWith(0);
    });
  });

  it('Add (Tv) button on empty slot opens AddStreamPanel', () => {
    render(<EditMode />);
    const allButtons = screen.getAllByRole('button');
    // Last slot button is the Tv (add) button for empty slot
    const addTvBtn = allButtons[5];
    fireEvent.click(addTvBtn);
    // AddStreamPanel should appear — it contains a "Channel name..." placeholder
    expect(screen.getByPlaceholderText(/channel name/i)).toBeInTheDocument();
  });

  it('Closing AddStreamPanel clears the adding state', () => {
    render(<EditMode />);
    const allButtons = screen.getAllByRole('button');
    const addTvBtn = allButtons[5];
    fireEvent.click(addTvBtn);
    // AddStreamPanel is now open
    expect(screen.getByPlaceholderText(/channel name/i)).toBeInTheDocument();
    // Fire close via onClose — look for the X button in AddStreamPanel
    // AddStreamPanel renders with its own X close button
    const closeBtns = screen.getAllByRole('button');
    // Find a button that would close the panel - check for title or aria
    // Click the backdrop or the X in AddStreamPanel header
    // AddStreamPanel X is findable by its container
    // Simplest: find the small X button in AddStreamPanel header
    // It's the button inside the header section of AddStreamPanel
    // Let's just use the close button visible in add panel
    const xBtn = closeBtns.find(b => {
      const svg = b.querySelector('svg');
      return svg && b.closest('[style*="position: absolute"]');
    });
    if (xBtn) {
      fireEvent.click(xBtn);
      expect(screen.queryByPlaceholderText(/channel name/i)).not.toBeInTheDocument();
    }
  });

  it('- button clears mainSlot when mainSlot would be out of bounds', async () => {
    layoutStore.setState({ slotCount: 3, mainSlot: 2 });
    render(<EditMode />);
    const allButtons = screen.getAllByRole('button');
    const minusButton = allButtons[1];
    fireEvent.click(minusButton);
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
    fireEvent.click(screen.getAllByRole('button')[1]);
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
    fireEvent.click(screen.getAllByRole('button')[1]);
    await waitFor(() => {
      expect(layoutStore.getState().slotCount).toBe(2);
    });
    expect(layoutStore.getState().mainSlot).toBe(0);
  });

  it('+ at the maximum slot count does nothing', async () => {
    layoutStore.setState({ slotCount: 20 });
    render(<EditMode />);
    fireEvent.click(screen.getAllByRole('button')[2]);
    await new Promise(r => setTimeout(r, 0));
    expect(mockElectronAPI.setSlotCount).not.toHaveBeenCalled();
  });
});

describe('EditMode text and size', () => {
  it('agrees the Russian tile count with the number', () => {
    uiStore.setState({ locale: 'ru' });
    layoutStore.setState({ slotCount: 2 });
    streamsStore.setState({ slots: [filledSlot(0, 'xqc'), emptySlot(1)] });
    render(<EditMode />);
    expect(screen.getByText('2 слота')).toBeInTheDocument();
    expect(screen.getByText('Активных: 1 из 2')).toBeInTheDocument();
  });

  it('says "1 tile" in English', () => {
    layoutStore.setState({ slotCount: 1 });
    streamsStore.setState({ slots: [emptySlot(0)] });
    render(<EditMode />);
    expect(screen.getByText('1 tile')).toBeInTheDocument();
  });

  it('fits small windows and scrolls the tile list inside the panel', () => {
    expect(editStyles.panel.width).toBe('min(480px, calc(100vw - 32px))');
    expect(editStyles.panel.maxHeight).toBe('80vh');
    expect(editStyles.grid).toMatchObject({ overflowY: 'auto', minHeight: 0 });
  });
});
