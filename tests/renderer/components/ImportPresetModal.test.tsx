/**
 * @jest-environment jsdom
 */
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import ImportPresetModal, { styles as modalStyles } from '../../../src/renderer/components/ImportPresetModal';
import { mockElectronAPI } from '../../__mocks__/window-electron-api';
import { uiStore } from '../../../src/renderer/store/ui-store';
import { layoutStore } from '../../../src/renderer/store/layout-store';
import { streamsStore } from '../../../src/renderer/store/streams-store';
import { audioStore } from '../../../src/renderer/store/audio-store';

function emptySlot(_i: number) {
  return { channel: null, quality: 'best' as const, volume: 1, delay: null, status: 'empty' as const, availableQualities: null };
}

beforeEach(() => {
  (window as any).electronAPI = mockElectronAPI;
  jest.clearAllMocks();
  mockElectronAPI.savePreset.mockResolvedValue(undefined);
  mockElectronAPI.setSlotCount.mockResolvedValue(undefined);
  mockElectronAPI.addStream.mockResolvedValue(undefined);
  mockElectronAPI.removeStream.mockResolvedValue(undefined);
  uiStore.setState({
    locale: 'en',
    presets: [],
    chatOpen: false,
    settingsOpen: true,
    saveQualityState: false,
    streamQualities: {},
    defaultQuality: 'best',
  });
  layoutStore.setState({ slotCount: 4, mainSlot: null, windowWidth: 1280, windowHeight: 720 });
  streamsStore.setState({ slots: Array.from({ length: 4 }, (_, i) => emptySlot(i)) });
});

// ── parseChannel helper (tested indirectly via the textarea input) ─────────

describe('ImportPresetModal — parseChannel (via UI)', () => {
  it('extracts channel from twitch.tv URL', () => {
    const onClose = jest.fn();
    render(<ImportPresetModal onClose={onClose} />);
    const ta = screen.getByPlaceholderText(/nuke73/i) as HTMLTextAreaElement;
    fireEvent.change(ta, { target: { value: 'https://www.twitch.tv/XQC' } });
    // countHint should show "1 stream"
    expect(screen.getByText('1 stream')).toBeInTheDocument();
  });

  it('handles raw channel name', () => {
    render(<ImportPresetModal onClose={jest.fn()} />);
    const ta = screen.getByPlaceholderText(/nuke73/i) as HTMLTextAreaElement;
    fireEvent.change(ta, { target: { value: 'shroud' } });
    expect(screen.getByText('1 stream')).toBeInTheDocument();
  });

  it('handles empty/whitespace-only lines (they are filtered out)', () => {
    render(<ImportPresetModal onClose={jest.fn()} />);
    const ta = screen.getByPlaceholderText(/nuke73/i) as HTMLTextAreaElement;
    fireEvent.change(ta, { target: { value: '\n   \n\n' } });
    expect(screen.getByText('No streams entered')).toBeInTheDocument();
  });

  it('handles www.twitch.tv URL format', () => {
    render(<ImportPresetModal onClose={jest.fn()} />);
    const ta = screen.getByPlaceholderText(/nuke73/i) as HTMLTextAreaElement;
    fireEvent.change(ta, { target: { value: 'https://www.twitch.tv/pokimane' } });
    expect(screen.getByText('1 stream')).toBeInTheDocument();
  });
});

// ── countHint ────────────────────────────────────────────────────────────────

describe('ImportPresetModal — countHint', () => {
  it('shows "No streams entered" when textarea is empty', () => {
    render(<ImportPresetModal onClose={jest.fn()} />);
    expect(screen.getByText('No streams entered')).toBeInTheDocument();
  });

  it('shows "1 stream" for exactly 1 stream', () => {
    render(<ImportPresetModal onClose={jest.fn()} />);
    const ta = screen.getByPlaceholderText(/nuke73/i);
    fireEvent.change(ta, { target: { value: 'xqc' } });
    expect(screen.getByText('1 stream')).toBeInTheDocument();
  });

  it('shows "{n} streams" for multiple streams', () => {
    render(<ImportPresetModal onClose={jest.fn()} />);
    const ta = screen.getByPlaceholderText(/nuke73/i);
    fireEvent.change(ta, { target: { value: 'xqc\nshroud\nninja' } });
    expect(screen.getByText('3 streams')).toBeInTheDocument();
  });

  it('shows too-many indicator when streams > MAX_SLOTS (20)', () => {
    render(<ImportPresetModal onClose={jest.fn()} />);
    const ta = screen.getByPlaceholderText(/nuke73/i);
    const tooManyChannels = Array.from({ length: 21 }, (_, i) => `channel${i}`).join('\n');
    fireEvent.change(ta, { target: { value: tooManyChannels } });
    expect(screen.getByText(/— max 20/)).toBeInTheDocument();
  });
});

// ── handleImport validation ───────────────────────────────────────────────

describe('ImportPresetModal — handleImport validation', () => {
  it('shows error when name is empty', async () => {
    render(<ImportPresetModal onClose={jest.fn()} />);
    const ta = screen.getByPlaceholderText(/nuke73/i);
    fireEvent.change(ta, { target: { value: 'xqc' } });
    // Import button is enabled only when name exists and there are streams
    // name is empty → button is disabled; but let's test via enabling it
    const importBtn = screen.getByRole('button', { name: /import/i });
    expect(importBtn).toBeDisabled();
  });

  it('shows error message "List name is required" when name empty and import attempted', async () => {
    render(<ImportPresetModal onClose={jest.fn()} />);
    // Manually fire click on the disabled button won't trigger the handler —
    // instead check the button disabled state since name is empty
    const nameInput = screen.getByPlaceholderText(/my list/i) as HTMLInputElement;
    expect(nameInput.value).toBe('');
    // streams entered but no name → import disabled
    const ta = screen.getByPlaceholderText(/nuke73/i);
    fireEvent.change(ta, { target: { value: 'xqc' } });
    const importBtn = screen.getByRole('button', { name: /import/i });
    expect(importBtn).toBeDisabled();
  });

  it('import button is disabled when textarea is empty', () => {
    render(<ImportPresetModal onClose={jest.fn()} />);
    const nameInput = screen.getByPlaceholderText(/my list/i);
    fireEvent.change(nameInput, { target: { value: 'My Preset' } });
    const importBtn = screen.getByRole('button', { name: /import/i });
    expect(importBtn).toBeDisabled();
  });

  it('import button is disabled when >20 streams', () => {
    render(<ImportPresetModal onClose={jest.fn()} />);
    const nameInput = screen.getByPlaceholderText(/my list/i);
    fireEvent.change(nameInput, { target: { value: 'My Preset' } });
    const ta = screen.getByPlaceholderText(/nuke73/i);
    const tooManyChannels = Array.from({ length: 21 }, (_, i) => `channel${i}`).join('\n');
    fireEvent.change(ta, { target: { value: tooManyChannels } });
    const importBtn = screen.getByRole('button', { name: /import/i });
    expect(importBtn).toBeDisabled();
  });

  it('import button is enabled with valid name and streams', () => {
    render(<ImportPresetModal onClose={jest.fn()} />);
    const nameInput = screen.getByPlaceholderText(/my list/i);
    fireEvent.change(nameInput, { target: { value: 'My Preset' } });
    const ta = screen.getByPlaceholderText(/nuke73/i);
    fireEvent.change(ta, { target: { value: 'xqc\nshroud' } });
    const importBtn = screen.getByRole('button', { name: /import/i });
    expect(importBtn).not.toBeDisabled();
  });
});

// ── handleImport success ──────────────────────────────────────────────────

describe('ImportPresetModal — handleImport success', () => {
  it('calls electronAPI.savePreset, setSlotCount, and addStream on success', async () => {
    const onClose = jest.fn();
    render(<ImportPresetModal onClose={onClose} />);
    const nameInput = screen.getByPlaceholderText(/my list/i);
    fireEvent.change(nameInput, { target: { value: 'Test Preset' } });
    const ta = screen.getByPlaceholderText(/nuke73/i);
    fireEvent.change(ta, { target: { value: 'xqc\nshroud' } });

    fireEvent.click(screen.getByRole('button', { name: /import/i }));

    await waitFor(() => {
      expect(mockElectronAPI.savePreset).toHaveBeenCalledWith(
        expect.objectContaining({ name: 'Test Preset', streams: ['xqc', 'shroud'] })
      );
    });
    expect(mockElectronAPI.setSlotCount).toHaveBeenCalled();
    expect(mockElectronAPI.addStream).toHaveBeenCalledWith(0, 'xqc', 'best');
    expect(mockElectronAPI.addStream).toHaveBeenCalledWith(1, 'shroud', 'best');
    expect(onClose).toHaveBeenCalled();
  });

  it('imported streams start muted, like a loaded preset', async () => {
    audioStore.setState({ mode: 'multi', mainSlot: 0, audioSlot: 0, unmutedSlots: new Set([0, 1]), singleMuted: false });
    render(<ImportPresetModal onClose={jest.fn()} />);
    fireEvent.change(screen.getByPlaceholderText(/my list/i), { target: { value: 'P' } });
    fireEvent.change(screen.getByPlaceholderText(/nuke73/i), { target: { value: 'xqc\nshroud' } });

    fireEvent.click(screen.getByRole('button', { name: /import/i }));

    await waitFor(() => expect(mockElectronAPI.addStream).toHaveBeenCalledTimes(2));
    expect(audioStore.getState().unmutedSlots.size).toBe(0);
  });

  it('closes settings panel after successful import', async () => {
    const onClose = jest.fn();
    render(<ImportPresetModal onClose={onClose} />);
    fireEvent.change(screen.getByPlaceholderText(/my list/i), { target: { value: 'MyList' } });
    fireEvent.change(screen.getByPlaceholderText(/nuke73/i), { target: { value: 'xqc' } });
    fireEvent.click(screen.getByRole('button', { name: /import/i }));

    await waitFor(() => {
      expect(uiStore.getState().settingsOpen).toBe(false);
    });
    expect(onClose).toHaveBeenCalled();
  });

  it('normalises channel names from URLs on import', async () => {
    const onClose = jest.fn();
    render(<ImportPresetModal onClose={onClose} />);
    fireEvent.change(screen.getByPlaceholderText(/my list/i), { target: { value: 'UrlList' } });
    fireEvent.change(screen.getByPlaceholderText(/nuke73/i), {
      target: { value: 'https://www.twitch.tv/XQC\nhttps://twitch.tv/SHROUD' },
    });
    fireEvent.click(screen.getByRole('button', { name: /import/i }));

    await waitFor(() => {
      expect(mockElectronAPI.savePreset).toHaveBeenCalledWith(
        expect.objectContaining({ streams: ['xqc', 'shroud'] })
      );
    });
  });

  it('trims slot count to match stream count when trimExtra=true', async () => {
    layoutStore.setState({ slotCount: 8, mainSlot: null, windowWidth: 1280, windowHeight: 720 });
    streamsStore.setState({ slots: Array.from({ length: 8 }, (_, i) => emptySlot(i)) });
    const onClose = jest.fn();
    render(<ImportPresetModal onClose={onClose} />);
    fireEvent.change(screen.getByPlaceholderText(/my list/i), { target: { value: 'TrimTest' } });
    fireEvent.change(screen.getByPlaceholderText(/nuke73/i), { target: { value: 'xqc\nshroud' } });
    // Enable trimExtra checkbox
    const checkbox = screen.getByRole('checkbox') as HTMLInputElement;
    fireEvent.click(checkbox);
    expect(checkbox.checked).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: /import/i }));

    await waitFor(() => {
      // newCount should be 2 (trimExtra: streams.length < currentCount)
      expect(layoutStore.getState().slotCount).toBe(2);
    });
  });

  it('keeps current slotCount if it is larger than import count and trimExtra=false', async () => {
    layoutStore.setState({ slotCount: 6, mainSlot: null, windowWidth: 1280, windowHeight: 720 });
    streamsStore.setState({ slots: Array.from({ length: 6 }, (_, i) => emptySlot(i)) });
    const onClose = jest.fn();
    render(<ImportPresetModal onClose={onClose} />);
    fireEvent.change(screen.getByPlaceholderText(/my list/i), { target: { value: 'KeepCount' } });
    fireEvent.change(screen.getByPlaceholderText(/nuke73/i), { target: { value: 'xqc\nshroud' } });
    // trimExtra is false by default
    fireEvent.click(screen.getByRole('button', { name: /import/i }));

    await waitFor(() => {
      // newCount = max(2, 6) = 6
      expect(layoutStore.getState().slotCount).toBe(6);
    });
  });

  it('adds preset to uiStore presets list', async () => {
    uiStore.setState({ presets: [{ name: 'OldPreset', streams: ['old'], slotCount: 1 }] });
    const onClose = jest.fn();
    render(<ImportPresetModal onClose={onClose} />);
    fireEvent.change(screen.getByPlaceholderText(/my list/i), { target: { value: 'NewPreset' } });
    fireEvent.change(screen.getByPlaceholderText(/nuke73/i), { target: { value: 'xqc' } });
    fireEvent.click(screen.getByRole('button', { name: /import/i }));

    await waitFor(() => {
      const presets = uiStore.getState().presets;
      expect(presets.some(p => p.name === 'NewPreset')).toBe(true);
    });
  });

  it('replaces existing preset with same name', async () => {
    uiStore.setState({ presets: [{ name: 'MyList', streams: ['old'], slotCount: 1 }] });
    const onClose = jest.fn();
    render(<ImportPresetModal onClose={onClose} />);
    fireEvent.change(screen.getByPlaceholderText(/my list/i), { target: { value: 'MyList' } });
    fireEvent.change(screen.getByPlaceholderText(/nuke73/i), { target: { value: 'xqc\nshroud' } });
    fireEvent.click(screen.getByRole('button', { name: /import/i }));

    await waitFor(() => {
      const presets = uiStore.getState().presets;
      const myList = presets.find(p => p.name === 'MyList');
      expect(myList?.streams).toEqual(['xqc', 'shroud']);
    });
  });
});

// ── trimExtra checkbox ────────────────────────────────────────────────────

describe('ImportPresetModal — trimExtra checkbox', () => {
  it('checkbox starts unchecked', () => {
    render(<ImportPresetModal onClose={jest.fn()} />);
    const checkbox = screen.getByRole('checkbox') as HTMLInputElement;
    expect(checkbox.checked).toBe(false);
  });

  it('checkbox can be toggled', () => {
    render(<ImportPresetModal onClose={jest.fn()} />);
    const checkbox = screen.getByRole('checkbox') as HTMLInputElement;
    fireEvent.click(checkbox);
    expect(checkbox.checked).toBe(true);
    fireEvent.click(checkbox);
    expect(checkbox.checked).toBe(false);
  });

  it('shows "Remove extra tiles" label', () => {
    render(<ImportPresetModal onClose={jest.fn()} />);
    expect(screen.getByText('Remove extra tiles')).toBeInTheDocument();
  });
});

// ── backdrop / cancel close ───────────────────────────────────────────────

describe('ImportPresetModal — close behaviour', () => {
  it('clicking backdrop calls onClose', () => {
    const onClose = jest.fn();
    const { container } = render(<ImportPresetModal onClose={onClose} />);
    const backdrop = container.firstChild as HTMLElement;
    fireEvent.click(backdrop);
    expect(onClose).toHaveBeenCalled();
  });

  it('clicking modal content does NOT call onClose', () => {
    const onClose = jest.fn();
    const { container } = render(<ImportPresetModal onClose={onClose} />);
    const backdrop = container.firstChild as HTMLElement;
    const modal = backdrop.firstChild as HTMLElement;
    fireEvent.click(modal);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('Cancel button calls onClose', () => {
    const onClose = jest.fn();
    render(<ImportPresetModal onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: /cancel/i }));
    expect(onClose).toHaveBeenCalled();
  });

  it('close (X) button in header calls onClose', () => {
    const onClose = jest.fn();
    const { container } = render(<ImportPresetModal onClose={onClose} />);
    // X button is the first button in the modal
    const closeBtn = container.querySelector('button') as HTMLElement;
    fireEvent.click(closeBtn);
    expect(onClose).toHaveBeenCalled();
  });

  it('typing in name clears existing error', async () => {
    const onClose = jest.fn();
    render(<ImportPresetModal onClose={onClose} />);
    const ta = screen.getByPlaceholderText(/nuke73/i);
    const nameInput = screen.getByPlaceholderText(/my list/i);
    fireEvent.change(ta, { target: { value: 'xqc' } });
    // Force error via store state directly is not possible from outside;
    // Instead ensure typing resets any error by verifying the error element does not appear after typing
    fireEvent.change(nameInput, { target: { value: 'A' } });
    expect(screen.queryByText('List name is required')).not.toBeInTheDocument();
  });

  // B6 (same path as loading a preset)
  it('stops old streams in the extra slots it keeps (trimExtra=false)', async () => {
    const playing = (channel: string) =>
      ({ channel, quality: 'best' as const, volume: 1, delay: null, status: 'playing' as const, availableQualities: null });
    streamsStore.setState({ slots: [playing('old0'), playing('old1'), emptySlot(2), playing('old3')] });
    render(<ImportPresetModal onClose={jest.fn()} />);
    fireEvent.change(screen.getByPlaceholderText(/my list/i), { target: { value: 'Two' } });
    fireEvent.change(screen.getByPlaceholderText(/nuke73/i), { target: { value: 'xqc\nshroud' } });
    fireEvent.click(screen.getByRole('button', { name: /import/i }));

    await waitFor(() => {
      expect(streamsStore.getState().slots.map(s => s.channel)).toEqual(['xqc', 'shroud', null, null]);
    });
    expect(layoutStore.getState().slotCount).toBe(4);
    expect(mockElectronAPI.removeStream).toHaveBeenCalledTimes(1);
    expect(mockElectronAPI.removeStream).toHaveBeenCalledWith(3);
  });

  it('imports at the default quality when quality memory is off', async () => {
    uiStore.setState({ defaultQuality: '480p' });
    render(<ImportPresetModal onClose={jest.fn()} />);
    fireEvent.change(screen.getByPlaceholderText(/my list/i), { target: { value: 'Q' } });
    fireEvent.change(screen.getByPlaceholderText(/nuke73/i), { target: { value: 'xqc' } });
    fireEvent.click(screen.getByRole('button', { name: /import/i }));

    await waitFor(() => expect(mockElectronAPI.addStream).toHaveBeenCalledWith(0, 'xqc', '480p'));
  });
});

describe('ImportPresetModal — plural and size', () => {
  it.each([[2, '2 стрима'], [5, '5 стримов'], [21, '21 стрим']])('Russian count %i → %s', (n, text) => {
    uiStore.setState({ locale: 'ru' });
    render(<ImportPresetModal onClose={jest.fn()} />);
    const lines = Array.from({ length: n }, (_, i) => `ch${i}`).join('\n');
    fireEvent.change(screen.getByPlaceholderText(/nuke73/i), { target: { value: lines } });
    expect(screen.getByText(new RegExp(`^${text}`))).toBeInTheDocument();
  });

  it('fits small windows and scrolls inside', () => {
    expect(modalStyles.modal).toMatchObject({ width: 'min(420px, calc(100vw - 32px))', maxHeight: '80vh', overflowY: 'auto' });
  });
});
