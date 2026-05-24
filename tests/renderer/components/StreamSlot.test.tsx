/**
 * @jest-environment jsdom
 */
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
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
});
