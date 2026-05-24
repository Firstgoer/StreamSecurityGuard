/**
 * @jest-environment jsdom
 */
import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SettingsPanel from '../../../src/renderer/components/SettingsPanel';
import { mockElectronAPI } from '../../__mocks__/window-electron-api';
import { uiStore } from '../../../src/renderer/store/ui-store';
import { layoutStore } from '../../../src/renderer/store/layout-store';
import { streamsStore } from '../../../src/renderer/store/streams-store';
import { audioStore } from '../../../src/renderer/store/audio-store';

function emptySlot(i: number) {
  return { index: i, channel: null, quality: 'best' as const, muted: true, volume: 1, delay: null, status: 'empty' as const, availableQualities: null };
}

beforeEach(() => {
  (window as any).electronAPI = mockElectronAPI;
  jest.clearAllMocks();
  uiStore.setState({
    presets:                     [],
    auth:                        null,
    lowLatency:                  false,
    savePauseState:              true,
    saveQualityState:            true,
    streamQualities:             {},
    hardwareAcceleration:        true,
    appliedHardwareAcceleration: true,
    statsOpen:                   false,
    settingsOpen:                true,
    chatOpen:                    false,
    editMode:                    false,
  });
  layoutStore.setState({ slotCount: 4, mainSlot: null, windowWidth: 1280, windowHeight: 720 });
  streamsStore.setState({ slots: Array.from({ length: 4 }, (_, i) => emptySlot(i)) });
  audioStore.setState({ mode: 'multi', mainSlot: 0, audioSlot: 0, unmutedSlots: new Set([0]), singleMuted: false });
  mockElectronAPI.loadPreset.mockResolvedValue(null);
  mockElectronAPI.savePreset.mockResolvedValue(undefined);
  mockElectronAPI.deletePreset.mockResolvedValue(undefined);
  mockElectronAPI.setSlotCount.mockResolvedValue(undefined);
});

describe('SettingsPanel', () => {
  it('renders the preset name input', () => {
    render(<SettingsPanel />);
    expect(screen.getByPlaceholderText(/list name/i)).toBeInTheDocument();
  });

  it('save preset with empty name is a no-op — savePreset not called', async () => {
    const user = userEvent.setup();
    render(<SettingsPanel />);

    await user.click(screen.getByRole('button', { name: /^save$/i }));

    expect(mockElectronAPI.savePreset).not.toHaveBeenCalled();
  });

  it('save preset with a name calls electronAPI.savePreset', async () => {
    const user = userEvent.setup();
    render(<SettingsPanel />);

    await user.type(screen.getByPlaceholderText(/list name/i), 'Morning');
    await user.click(screen.getByRole('button', { name: /^save$/i }));

    await waitFor(() => {
      expect(mockElectronAPI.savePreset).toHaveBeenCalledWith(
        expect.objectContaining({ name: 'Morning' })
      );
    });
  });

  it('renders preset names from the store', async () => {
    uiStore.setState({ presets: [{ name: 'Evening', streams: [], slotCount: 4 }] });
    render(<SettingsPanel />);
    expect(await screen.findByText('Evening')).toBeInTheDocument();
  });

  it('clicking preset name shows confirm bar, then clicking Load calls electronAPI.loadPreset', async () => {
    const user = userEvent.setup();
    uiStore.setState({ presets: [{ name: 'TestPreset', streams: [], slotCount: 4 }] });
    mockElectronAPI.loadPreset.mockResolvedValueOnce({ name: 'TestPreset', streams: [], slotCount: 4 });
    render(<SettingsPanel />);

    // Click the preset name button to show confirm bar
    await user.click(await screen.findByText('TestPreset'));
    // Confirm bar appears with a Load button
    const loadBtn = await screen.findByRole('button', { name: /^load$/i });
    await user.click(loadBtn);

    await waitFor(() => {
      expect(mockElectronAPI.loadPreset).toHaveBeenCalledWith('TestPreset');
    });
  });

  it('clicking delete (Trash2) calls electronAPI.deletePreset', async () => {
    const user = userEvent.setup();
    uiStore.setState({ presets: [{ name: 'OldPreset', streams: [], slotCount: 2 }] });
    render(<SettingsPanel />);

    // The preset name button is inside a flex row div containing: dot, name, pencil, (save), trash
    // isCurrent is false (slotCount 2 vs 4 in store), so Save icon IS shown
    const presetNameBtn = await screen.findByText('OldPreset');
    // Go up to the row div (button → div.presetRow)
    const presetRow = presetNameBtn.closest('div')!;
    const buttons = Array.from(presetRow.querySelectorAll('button'));
    // Last button in the row is the Trash2 (danger) icon
    const deleteBtn = buttons[buttons.length - 1] as HTMLElement;
    await user.click(deleteBtn);

    await waitFor(() => {
      expect(mockElectronAPI.deletePreset).toHaveBeenCalledWith('OldPreset');
    });
  });

  // Document known issue
  test.todo('preset name input allows whitespace-only strings to pass trim check — add stricter validation');
});
