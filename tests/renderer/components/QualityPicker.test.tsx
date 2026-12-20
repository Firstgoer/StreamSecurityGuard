/**
 * @jest-environment jsdom
 */
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import QualityPicker from '../../../src/renderer/components/QualityPicker';
import { mockElectronAPI } from '../../__mocks__/window-electron-api';
import { uiStore } from '../../../src/renderer/store/ui-store';
import { streamsStore } from '../../../src/renderer/store/streams-store';
import { QUALITIES, Quality, SlotBounds } from '../../../src/shared/types';

function emptySlot(_i: number) {
  return { channel: null, quality: 'best' as const, volume: 1, delay: null, status: 'empty' as const, availableQualities: null };
}

interface SlotOverrides {
  channel?: string | null;
  quality?: Quality;
  muted?: boolean;
  volume?: number;
  delay?: number | null;
  status?: 'empty' | 'loading' | 'playing' | 'offline' | 'paused' | 'error' | 'network_error';
  availableQualities?: Quality[] | null;
}

function makeSlot(i: number, overrides: SlotOverrides = {}) {
  return { ...emptySlot(i), ...overrides };
}

// A large-enough slot bounds so pickerTopIfUpward >= 40 (openUpward = true)
const bigBounds: SlotBounds = { x: 0, y: 100, width: 800, height: 600 };
// A tiny slot bounds so pickerTopIfUpward < 40 (openUpward = false)
const smallBounds: SlotBounds = { x: 0, y: 0, width: 400, height: 80 };

const defaultProps = {
  slotIndex: 0,
  currentQuality: 'best' as Quality,
  channel: 'xqc',
  isMain: false,
  slotBounds: bigBounds,
  onClose: jest.fn(),
};

beforeEach(() => {
  (window as any).electronAPI = mockElectronAPI;
  jest.clearAllMocks();
  uiStore.setState({ saveQualityState: true, streamQualities: {}, locale: 'en' });
  streamsStore.setState({ slots: [makeSlot(0), ...Array.from({ length: 3 }, (_, i) => emptySlot(i + 1))] });
});

describe('QualityPicker', () => {
  it('renders all default quality options', () => {
    render(<QualityPicker {...defaultProps} />);
    // Check a sample of qualities
    expect(screen.getByRole('button', { name: 'Best' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '1080p60' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '720p60' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Worst' })).toBeInTheDocument();
  });

  it('renders correct number of quality buttons (11 total)', () => {
    render(<QualityPicker {...defaultProps} />);
    expect(screen.getAllByRole('button').length).toBe(QUALITIES.length);
  });

  it('highlights the current quality with active style', () => {
    render(<QualityPicker {...defaultProps} currentQuality="720p60" />);
    const activeBtn = screen.getByRole('button', { name: '720p60' });
    expect(activeBtn.style.color).toBe('rgb(99, 102, 241)'); // #6366f1
  });

  it('non-current qualities do not have active colour', () => {
    render(<QualityPicker {...defaultProps} currentQuality="best" />);
    const inactiveBtn = screen.getByRole('button', { name: '720p60' });
    expect(inactiveBtn.style.color).not.toBe('rgb(99, 102, 241)');
  });

  it('clicking a quality calls electronAPI.setQuality', () => {
    render(<QualityPicker {...defaultProps} />);
    fireEvent.click(screen.getByRole('button', { name: '720p60' }));
    expect(mockElectronAPI.setQuality).toHaveBeenCalledWith(0, 'xqc', '720p60');
  });

  it('clicking a quality calls onClose', () => {
    const onClose = jest.fn();
    render(<QualityPicker {...defaultProps} onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: '720p60' }));
    expect(onClose).toHaveBeenCalled();
  });

  it('calls electronAPI.setStreamQuality when saveQualityState=true', () => {
    uiStore.setState({ saveQualityState: true });
    render(<QualityPicker {...defaultProps} />);
    fireEvent.click(screen.getByRole('button', { name: '720p60' }));
    expect(mockElectronAPI.setStreamQuality).toHaveBeenCalledWith('xqc', '720p60');
  });

  it('does NOT call setStreamQuality when saveQualityState=false', () => {
    uiStore.setState({ saveQualityState: false });
    render(<QualityPicker {...defaultProps} />);
    fireEvent.click(screen.getByRole('button', { name: '720p60' }));
    expect(mockElectronAPI.setStreamQuality).not.toHaveBeenCalled();
  });

  it('calls streamsStore.setQuality when quality is picked', () => {
    render(<QualityPicker {...defaultProps} />);
    fireEvent.click(screen.getByRole('button', { name: '480p' }));
    expect(streamsStore.getState().slots[0].quality).toBe('480p');
  });

  it('uses availableQualities from store when provided', () => {
    streamsStore.setState({
      slots: [
        makeSlot(0, { availableQualities: ['720p60'] }),
        ...Array.from({ length: 3 }, (_, i) => emptySlot(i + 1)),
      ],
    });
    render(<QualityPicker {...defaultProps} />);
    // Auto, Match tile size, Best, the channel's one rendition, Worst
    expect(screen.getAllByRole('button').map(b => b.textContent)).toEqual(['Auto', 'Match tile size', 'Best', '720p60', 'Worst']);
    expect(screen.getByRole('button', { name: 'Best' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '720p60' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Worst' })).toBeInTheDocument();
    // Others should not be present
    expect(screen.queryByRole('button', { name: '1080p60' })).not.toBeInTheDocument();
  });

  it('shows loading opacity (0.65) when availableQualities is null', () => {
    streamsStore.setState({
      slots: [makeSlot(0, { availableQualities: null }), ...Array.from({ length: 3 }, (_, i) => emptySlot(i + 1))],
    });
    const { container } = render(<QualityPicker {...defaultProps} />);
    const popover = container.firstChild as HTMLElement;
    expect(popover.style.opacity).toBe('0.65');
  });

  it('shows full opacity when availableQualities is set', () => {
    streamsStore.setState({
      slots: [
        makeSlot(0, { availableQualities: ['best', '720p60'] }),
        ...Array.from({ length: 3 }, (_, i) => emptySlot(i + 1)),
      ],
    });
    const { container } = render(<QualityPicker {...defaultProps} />);
    const popover = container.firstChild as HTMLElement;
    expect(popover.style.opacity).toBe('1');
  });

  it('opens upward when there is enough room (pickerTopIfUpward >= 40)', () => {
    // bigBounds: y=100, height=600, buttonBarHeight(isMain=false)=48
    // pickerTopIfUpward = 100 + 600 - 48 - (11*30+8) = 652 - 338 = 314 >= 40
    const { container } = render(<QualityPicker {...defaultProps} slotBounds={bigBounds} isMain={false} />);
    const popover = container.firstChild as HTMLElement;
    // openUpward=true → bottom is set, top is not
    expect(popover.style.bottom).toBeTruthy();
    expect(popover.style.top).toBeFalsy();
  });

  it('opens downward when pickerTopIfUpward < 40', () => {
    // smallBounds: y=0, height=80, buttonBarHeight(isMain=false)=48
    // pickerTopIfUpward = 0 + 80 - 48 - (11*30+8) = 32 - 338 = -306 < 40
    const { container } = render(
      <QualityPicker {...defaultProps} slotBounds={smallBounds} isMain={false} />
    );
    const popover = container.firstChild as HTMLElement;
    // openUpward=false → top is set
    expect(popover.style.top).toBeTruthy();
    expect(popover.style.bottom).toBeFalsy();
  });

  it('uses larger buttonBarHeight (70) for main slot', () => {
    // bigBounds: y=100, height=600, buttonBarHeight(isMain=true)=70
    // pickerTopIfUpward = 100 + 600 - 70 - 338 = 292 >= 40 → still upward
    const { container } = render(
      <QualityPicker {...defaultProps} slotBounds={bigBounds} isMain={true} />
    );
    const popover = container.firstChild as HTMLElement;
    // bottom style should be '70px'
    expect(popover.style.bottom).toBe('70px');
  });

  it('stopPropagation on click prevents outer close', () => {
    const outerClick = jest.fn();
    const { container } = render(
      <div onClick={outerClick}>
        <QualityPicker {...defaultProps} />
      </div>
    );
    const popover = container.querySelector('[style*="background"]') as HTMLElement;
    // Click on the popover itself (not a button)
    fireEvent.click(popover);
    expect(outerClick).not.toHaveBeenCalled();
  });

  it('displays "Best" for "best" quality key', () => {
    render(<QualityPicker {...defaultProps} />);
    expect(screen.getByRole('button', { name: 'Best' })).toBeInTheDocument();
  });

  it('displays "Worst" for "worst" quality key', () => {
    render(<QualityPicker {...defaultProps} />);
    expect(screen.getByRole('button', { name: 'Worst' })).toBeInTheDocument();
  });

  it('falls back to QUALITIES when slotIndex is out of bounds (covers s.slots[slotIndex]?. null branch)', () => {
    const { container } = render(<QualityPicker {...defaultProps} slotIndex={99} />);
    const popover = container.firstChild as HTMLElement;
    // No slot at index 99 → availableQualities is undefined → falls back to QUALITIES, not loading
    expect(popover.style.opacity).toBe('1');
  });

  it('right offset is 8px for non-main slot', () => {
    const { container } = render(<QualityPicker {...defaultProps} isMain={false} />);
    const popover = container.firstChild as HTMLElement;
    expect(popover.style.right).toBe('8px');
  });

  it('right offset is 16px for main slot', () => {
    const { container } = render(<QualityPicker {...defaultProps} isMain={true} />);
    const popover = container.firstChild as HTMLElement;
    expect(popover.style.right).toBe('16px');
  });
});

describe('QualityPicker: what Auto / Match plays', () => {
  it('the current Auto or Match row names the rendition on screen; other rows do not', () => {
    streamsStore.setState({ slots: [{ ...makeSlot(0, { channel: 'xqc', status: 'playing' }), playingLevel: '720p60' }] });
    const { unmount } = render(<QualityPicker {...defaultProps} currentQuality="auto" />);
    expect(screen.getByRole('button', { name: 'Auto · 720p60' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Match tile size' })).toBeInTheDocument();
    unmount();
    render(<QualityPicker {...defaultProps} currentQuality="match" />);
    expect(screen.getByRole('button', { name: 'Match tile size · 720p60' })).toBeInTheDocument();
  });

  it('nothing extra for a pinned quality or before the player reported', () => {
    streamsStore.setState({ slots: [{ ...makeSlot(0, { channel: 'xqc', status: 'playing' }), playingLevel: null }] });
    const { container } = render(<QualityPicker {...defaultProps} currentQuality="auto" />);
    expect(container.querySelector('[data-rendition]')).toBeNull();
  });
});
