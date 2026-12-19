/**
 * @jest-environment jsdom
 */
// Accessible names / tooltips of icon-only buttons and keyboard use of the tile controls.
import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import StreamSlot from '../../../src/renderer/components/StreamSlot';
import TopBar from '../../../src/renderer/components/TopBar';
import EditMode from '../../../src/renderer/components/EditMode';
import SettingsPanel from '../../../src/renderer/components/SettingsPanel';
import QualityPicker from '../../../src/renderer/components/QualityPicker';
import AddStreamPanel from '../../../src/renderer/components/AddStreamPanel';
import ImportPresetModal from '../../../src/renderer/components/ImportPresetModal';
import { mockElectronAPI } from '../../__mocks__/window-electron-api';
import { streamsStore } from '../../../src/renderer/store/streams-store';
import { audioStore } from '../../../src/renderer/store/audio-store';
import { layoutStore } from '../../../src/renderer/store/layout-store';
import { uiStore } from '../../../src/renderer/store/ui-store';
import { statsStore } from '../../../src/renderer/store/stats-store';

const bounds = { x: 0, y: 300, width: 800, height: 450 };

function emptySlot() {
  return { channel: null, quality: 'best' as const, volume: 1, delay: null, status: 'empty' as const, availableQualities: null };
}
function playingSlot(channel: string) {
  return { channel, quality: 'best' as const, volume: 1, delay: null, status: 'playing' as const, availableQualities: null };
}

beforeEach(() => {
  (window as any).electronAPI = mockElectronAPI;
  jest.clearAllMocks();
  mockElectronAPI.getFollowing.mockResolvedValue({ live: [], offline: [] });
  // The main tile's info card would update after the test ends; keep it loading.
  mockElectronAPI.getStreamInfo.mockReturnValue(new Promise(() => undefined));
  streamsStore.setState({ slots: [playingSlot('xqc'), playingSlot('shroud'), emptySlot()] });
  audioStore.setState({ mode: 'multi', mainSlot: 0, audioSlot: 0, unmutedSlots: new Set([0]), singleMuted: false });
  layoutStore.setState({ slotCount: 3, mainSlot: 0, windowWidth: 1280, windowHeight: 720 });
  uiStore.setState({
    chatOpen: false, statsOpen: false, magnifiedSlot: null, editMode: false, locale: 'en',
    presets: [], auth: null, deviceLogin: null, streamQualities: {}, appVersion: '', updateInfo: null,
  });
  statsStore.setState({ stats: {} });
});

describe('StreamSlot accessibility', () => {
  it('names the tile and every hover control, with matching tooltips', () => {
    render(<StreamSlot slotIndex={0} bounds={bounds} isMain />);
    const tile = screen.getByRole('group', { name: 'Tile 1: xqc (main)' });
    expect(tile).toHaveAttribute('tabindex', '0');
    fireEvent.mouseEnter(tile);
    for (const name of ['Back to grid (D)', 'Mute', 'Toggle chat (C)', 'Pause', 'Refresh stream', 'Quality']) {
      expect(screen.getByRole('button', { name })).toHaveAttribute('title', name);
    }
  });

  it('labels secondary and empty tiles', () => {
    render(<>
      <StreamSlot slotIndex={1} bounds={bounds} isMain={false} />
      <StreamSlot slotIndex={2} bounds={bounds} isMain={false} />
    </>);
    expect(screen.getByRole('group', { name: 'Tile 2: shroud' })).toHaveAttribute(
      'title', 'Click: make main · Hold right-click: quick look · Middle-click: mute');
    // An empty tile is a button that opens Add stream for itself.
    expect(screen.getByRole('button', { name: 'Add stream to tile 3' })).toHaveAttribute('title', 'Add stream to tile 3');
  });

  it('switches mute / pause labels with state', () => {
    streamsStore.setState({ slots: [{ ...playingSlot('xqc'), status: 'paused' as const }, emptySlot(), emptySlot()] });
    audioStore.setState({ unmutedSlots: new Set() });
    render(<StreamSlot slotIndex={0} bounds={bounds} isMain />);
    fireEvent.mouseEnter(screen.getByRole('group'));
    expect(screen.getByRole('button', { name: 'Unmute' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Resume' })).toBeInTheDocument();
  });

  it('translates labels into Russian', () => {
    uiStore.setState({ locale: 'ru' });
    render(<StreamSlot slotIndex={0} bounds={bounds} isMain />);
    const tile = screen.getByRole('group', { name: 'Слот 1: xqc (главный)' });
    fireEvent.mouseEnter(tile);
    expect(screen.getByRole('button', { name: 'Выключить звук' })).toHaveAttribute('title', 'Выключить звук');
    expect(screen.getByRole('button', { name: 'Качество' })).toBeInTheDocument();
  });

  it('trackpad path: the speaker button mutes a secondary tile without a middle click', () => {
    audioStore.setState({ unmutedSlots: new Set([0, 1]) });
    render(<StreamSlot slotIndex={1} bounds={bounds} isMain={false} />);
    fireEvent.mouseEnter(screen.getByRole('group'));
    fireEvent.click(screen.getByRole('button', { name: 'Mute' }));
    expect(audioStore.getState().isSlotMuted(1)).toBe(true);
    expect(mockElectronAPI.setMute).toHaveBeenCalledWith(1, true);
    expect(layoutStore.getState().mainSlot).toBe(0); // the click did not also swap tiles
  });

  it('keyboard focus shows the controls and the volume slider; leaving the tile hides them', () => {
    render(<>
      <StreamSlot slotIndex={1} bounds={bounds} isMain={false} />
      <button>outside</button>
    </>);
    const tile = screen.getByRole('group');
    act(() => { tile.focus(); });
    const mute = screen.getByRole('button', { name: 'Unmute' });
    expect(screen.queryByRole('slider')).toBeNull();
    act(() => { mute.focus(); });
    expect(screen.getByRole('slider', { name: 'Volume' })).toBeInTheDocument();
    // Focus moving inside the tile keeps the controls; quality popup opens from the keyboard.
    act(() => { screen.getByRole('button', { name: 'Quality' }).focus(); });
    expect(screen.queryByRole('slider')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Quality' }));
    expect(screen.getByRole('button', { name: 'Quality' })).toHaveAttribute('aria-expanded', 'true');
    // Mouse leaving does not close what the keyboard opened.
    fireEvent.mouseLeave(tile);
    expect(screen.getByRole('group', { name: 'Quality' })).toBeInTheDocument();
    act(() => { screen.getByText('outside').focus(); });
    expect(screen.queryByRole('button', { name: 'Unmute' })).toBeNull();
    expect(screen.queryByRole('group', { name: 'Quality' })).toBeNull();
  });

  it('focus that is not keyboard focus (mouse click) does not show the controls', () => {
    render(<StreamSlot slotIndex={1} bounds={bounds} isMain={false} />);
    const tile = screen.getByRole('group');
    const matches = jest.spyOn(HTMLElement.prototype, 'matches').mockReturnValue(false);
    act(() => { tile.focus(); });
    matches.mockRestore();
    expect(screen.queryByRole('button', { name: 'Unmute' })).toBeNull();
  });

  it('Enter or Space on a focused tile makes it main; Enter on a button inside does not', () => {
    render(<StreamSlot slotIndex={1} bounds={bounds} isMain={false} />);
    const tile = screen.getByRole('group');
    fireEvent.keyDown(tile, { key: 'a' });
    expect(layoutStore.getState().mainSlot).toBe(0);
    act(() => { tile.focus(); });
    fireEvent.keyDown(screen.getByRole('button', { name: 'Refresh stream' }), { key: 'Enter' });
    expect(layoutStore.getState().mainSlot).toBe(0);
    fireEvent.keyDown(tile, { key: 'Enter' });
    expect(layoutStore.getState().mainSlot).toBe(1);
    expect(audioStore.getState().mainSlot).toBe(1);
    act(() => { layoutStore.setState({ mainSlot: 0 }); });
    fireEvent.keyDown(tile, { key: ' ' });
    expect(layoutStore.getState().mainSlot).toBe(1);
  });
});

describe('QualityPicker accessibility', () => {
  it('marks the current quality as pressed', () => {
    streamsStore.setState({ slots: [{ ...playingSlot('xqc'), availableQualities: ['best', '720p60', 'worst'] }] });
    render(<QualityPicker slotIndex={0} currentQuality="720p60" channel="xqc" isMain slotBounds={bounds} onClose={jest.fn()} />);
    expect(screen.getByRole('group', { name: 'Quality' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '720p60' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Best' })).toHaveAttribute('aria-pressed', 'false');
  });
});

describe('TopBar accessibility', () => {
  it('names the icon buttons in English and Russian', () => {
    const { unmount } = render(<TopBar />);
    expect(screen.getByRole('button', { name: 'Help (?)' })).toHaveAttribute('title', 'Help (?)');
    expect(screen.getByRole('button', { name: 'Settings' })).toHaveAttribute('title', 'Settings');
    expect(screen.getByRole('button', { name: 'Always on top' })).toHaveAttribute('aria-pressed', 'false');
    unmount();
    uiStore.setState({ locale: 'ru' });
    render(<TopBar />);
    expect(screen.getByRole('button', { name: 'Справка (?)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Настройки' })).toBeInTheDocument();
  });

  it('slides the auto-hidden bar in while it holds keyboard focus', () => {
    const { container } = render(<><TopBar mainBounds={bounds} /><button>outside</button></>);
    const bar = container.firstChild as HTMLElement;
    expect(bar.style.transform).toBe('translateY(-100%)');
    act(() => { screen.getByRole('button', { name: 'Settings' }).focus(); });
    expect(bar.style.transform).toBe('translateY(0)');
    act(() => { screen.getByRole('button', { name: 'Help (?)' }).focus(); });
    expect(bar.style.transform).toBe('translateY(0)');
    act(() => { screen.getByText('outside').focus(); });
    expect(bar.style.transform).toBe('translateY(-100%)');
  });
});

describe('EditMode accessibility', () => {
  it('names the close, slot-count, add and remove buttons', () => {
    render(<EditMode />);
    for (const name of ['Close', 'Add tile', 'Remove tile', 'Remove xqc', 'Remove shroud', 'Add stream to tile 3']) {
      expect(screen.getByRole('button', { name })).toHaveAttribute('title', name);
    }
  });

  it('translates them into Russian', () => {
    uiStore.setState({ locale: 'ru' });
    render(<EditMode />);
    expect(screen.getByRole('button', { name: 'Удалить xqc' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Добавить стрим в слот 3' })).toBeInTheDocument();
  });
});

describe('SettingsPanel accessibility', () => {
  it('renders toggles as labelled switches that work from the keyboard', () => {
    render(<SettingsPanel />);
    const sw = screen.getByRole('switch', { name: 'Playback stats' });
    expect(sw.tagName).toBe('BUTTON');
    expect(sw).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(sw);
    expect(uiStore.getState().statsOpen).toBe(true);
    expect(screen.getByRole('switch', { name: 'Playback stats' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('button', { name: 'Close' })).toHaveAttribute('title', 'Close');
    expect(screen.getByRole('button', { name: 'EN' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('names the preset icon buttons', () => {
    uiStore.setState({ presets: [{ name: 'Evening', slotCount: 1, streams: ['nobody'] }] });
    render(<SettingsPanel />);
    for (const name of ['Rename list', 'Replace list with current streams', 'Delete list']) {
      expect(screen.getByRole('button', { name })).toHaveAttribute('title', name);
    }
    fireEvent.click(screen.getByRole('button', { name: 'Rename list' }));
    expect(screen.getByRole('button', { name: 'Save name' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
  });

  it('labels switches in Russian', () => {
    uiStore.setState({ locale: 'ru' });
    render(<SettingsPanel />);
    expect(screen.getByRole('button', { name: 'Закрыть' })).toBeInTheDocument();
  });
});

describe('dialog close buttons', () => {
  it('AddStreamPanel has a labelled close button', async () => {
    render(<AddStreamPanel slotIndex={0} onClose={jest.fn()} />);
    expect(screen.getByRole('button', { name: 'Close' })).toHaveAttribute('title', 'Close');
    await act(async () => { await Promise.resolve(); });
  });

  it('ImportPresetModal close button is labelled in Russian', () => {
    uiStore.setState({ locale: 'ru' });
    const onClose = jest.fn();
    render(<ImportPresetModal onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: 'Закрыть' }));
    expect(onClose).toHaveBeenCalled();
  });
});
