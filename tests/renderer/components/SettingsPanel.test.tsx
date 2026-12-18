/**
 * @jest-environment jsdom
 */
import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SettingsPanel from '../../../src/renderer/components/SettingsPanel';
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
  uiStore.setState({
    presets:                     [],
    auth:                        null,
    deviceLogin:                 null,
    loginFailed:                 false,
    lowLatency:                  false,
    savePauseState:              true,
    saveQualityState:            true,
    streamQualities:             {},
    defaultQuality:              'best',
    hardwareAcceleration:        true,
    appliedHardwareAcceleration: true,
    statsOpen:                   false,
    settingsOpen:                true,
    chatOpen:                    false,
    editMode:                    false,
    locale:                      'en',
  });
  layoutStore.setState({ slotCount: 4, mainSlot: null, windowWidth: 1280, windowHeight: 720 });
  streamsStore.setState({ slots: Array.from({ length: 4 }, (_, i) => emptySlot(i)) });
  audioStore.setState({ mode: 'multi', mainSlot: 0, audioSlot: 0, unmutedSlots: new Set([0]), singleMuted: false });
  mockElectronAPI.loadPreset.mockResolvedValue(null);
  mockElectronAPI.savePreset.mockResolvedValue(undefined);
  mockElectronAPI.deletePreset.mockResolvedValue(undefined);
  mockElectronAPI.setSlotCount.mockResolvedValue(undefined);
  mockElectronAPI.addStream.mockResolvedValue(undefined);
  mockElectronAPI.removeStream.mockResolvedValue(undefined);
  mockElectronAPI.setMute.mockResolvedValue(undefined);
  mockElectronAPI.setAudioMode.mockResolvedValue(undefined);
  mockElectronAPI.setLowLatency.mockResolvedValue(undefined);
  mockElectronAPI.setHardwareAcceleration.mockResolvedValue(undefined);
  mockElectronAPI.setDefaultQuality.mockResolvedValue(undefined);
  mockElectronAPI.clearStreamQualities.mockResolvedValue(undefined);
  mockElectronAPI.setSavePauseState.mockResolvedValue(undefined);
  mockElectronAPI.setSaveQualityState.mockResolvedValue(undefined);
  mockElectronAPI.setLocale.mockResolvedValue(undefined);
  mockElectronAPI.login.mockResolvedValue(null);
  mockElectronAPI.cancelLogin.mockResolvedValue(undefined);
  mockElectronAPI.copyText.mockResolvedValue(undefined);
  mockElectronAPI.logout.mockResolvedValue(undefined);
  mockElectronAPI.refreshStream.mockResolvedValue(undefined);
  mockElectronAPI.enterEditMode.mockResolvedValue(undefined);
  mockElectronAPI.restartApp.mockResolvedValue(undefined);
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

  it('pressing Enter in preset name input calls savePreset', async () => {
    const user = userEvent.setup();
    render(<SettingsPanel />);

    const input = screen.getByPlaceholderText(/list name/i);
    await user.type(input, 'Evening{Enter}');

    await waitFor(() => {
      expect(mockElectronAPI.savePreset).toHaveBeenCalledWith(expect.objectContaining({ name: 'Evening' }));
    });
  });

  it('loadPreset with streams adds those streams', async () => {
    const user = userEvent.setup();
    uiStore.setState({ presets: [{ name: 'P', streams: ['xqc', null, null, null], slotCount: 4 }] });
    mockElectronAPI.loadPreset.mockResolvedValueOnce({ name: 'P', streams: ['xqc', null, null, null], slotCount: 4 });
    render(<SettingsPanel />);

    await user.click(await screen.findByText('P'));
    const loadBtn = await screen.findByRole('button', { name: /^load$/i });
    await user.click(loadBtn);

    await waitFor(() => {
      expect(mockElectronAPI.addStream).toHaveBeenCalledWith(0, 'xqc', expect.any(String));
    });
  });

  it('loadPreset null is a no-op', async () => {
    const user = userEvent.setup();
    uiStore.setState({ presets: [{ name: 'Q', streams: [], slotCount: 4 }] });
    mockElectronAPI.loadPreset.mockResolvedValueOnce(null);
    render(<SettingsPanel />);

    await user.click(await screen.findByText('Q'));
    const loadBtn = await screen.findByRole('button', { name: /^load$/i });
    await user.click(loadBtn);

    await waitFor(() => {
      expect(mockElectronAPI.setSlotCount).not.toHaveBeenCalled();
    });
  });

  it('clicking X in confirm bar cancels load', async () => {
    const user = userEvent.setup();
    uiStore.setState({ presets: [{ name: 'C', streams: [], slotCount: 4 }] });
    render(<SettingsPanel />);

    await user.click(await screen.findByText('C'));
    // confirm bar visible
    expect(await screen.findByRole('button', { name: /^load$/i })).toBeInTheDocument();

    // click X to cancel
    // Find the X button in the confirm bar area
    const confirmBar = screen.getByRole('button', { name: /^load$/i }).closest('div')!;
    const xBtn = Array.from(confirmBar.querySelectorAll('button')).pop()!;
    await user.click(xBtn);

    expect(screen.queryByRole('button', { name: /^load$/i })).not.toBeInTheDocument();
  });

  it('update preset (Save icon) calls electronAPI.savePreset with current streams', async () => {
    const user = userEvent.setup();
    // slotCount differs from preset so isCurrent=false and Save icon is shown
    uiStore.setState({ presets: [{ name: 'ToUpdate', streams: ['ch'], slotCount: 2 }] });
    render(<SettingsPanel />);

    const presetNameBtn = await screen.findByText('ToUpdate');
    const presetRow = presetNameBtn.closest('div')!;
    const buttons = Array.from(presetRow.querySelectorAll('button'));
    // Buttons: [name, pencil, save, trash] — Save is the 3rd
    const saveIconBtn = buttons[2] as HTMLElement;
    await user.click(saveIconBtn);

    await waitFor(() => {
      expect(mockElectronAPI.savePreset).toHaveBeenCalledWith(expect.objectContaining({ name: 'ToUpdate' }));
    });
  });

  it('pencil click enters rename mode, Enter confirms rename', async () => {
    const user = userEvent.setup();
    uiStore.setState({ presets: [{ name: 'Orig', streams: [], slotCount: 4 }] });
    mockElectronAPI.savePreset.mockResolvedValue(undefined);
    mockElectronAPI.deletePreset.mockResolvedValue(undefined);
    render(<SettingsPanel />);

    const presetNameBtn = await screen.findByText('Orig');
    const presetRow = presetNameBtn.closest('div')!;
    const pencilBtn = presetRow.querySelectorAll('button')[1] as HTMLElement;
    await user.click(pencilBtn);

    // Rename input appears
    const renameInput = await screen.findByDisplayValue('Orig');
    await user.clear(renameInput);
    await user.type(renameInput, 'NewName{Enter}');

    await waitFor(() => {
      expect(mockElectronAPI.savePreset).toHaveBeenCalledWith(expect.objectContaining({ name: 'NewName' }));
      expect(mockElectronAPI.deletePreset).toHaveBeenCalledWith('Orig');
    });
  });

  it('Escape in rename input cancels rename without saving', async () => {
    const user = userEvent.setup();
    uiStore.setState({ presets: [{ name: 'Preset', streams: [], slotCount: 4 }] });
    render(<SettingsPanel />);

    const presetNameBtn = await screen.findByText('Preset');
    const presetRow = presetNameBtn.closest('div')!;
    const pencilBtn = presetRow.querySelectorAll('button')[1] as HTMLElement;
    await user.click(pencilBtn);

    const renameInput = await screen.findByDisplayValue('Preset');
    await user.type(renameInput, '{Escape}');

    await waitFor(() => {
      expect(screen.queryByDisplayValue('Preset')).not.toBeInTheDocument();
    });
    expect(mockElectronAPI.savePreset).not.toHaveBeenCalled();
  });

  it('rename with empty name cancels without saving', async () => {
    const user = userEvent.setup();
    uiStore.setState({ presets: [{ name: 'Same', streams: [], slotCount: 4 }] });
    render(<SettingsPanel />);

    const presetNameBtn = await screen.findByText('Same');
    const presetRow = presetNameBtn.closest('div')!;
    const pencilBtn = presetRow.querySelectorAll('button')[1] as HTMLElement;
    await user.click(pencilBtn);

    const renameInput = await screen.findByDisplayValue('Same');
    await user.clear(renameInput);
    // click check button with empty name
    const checkBtn = renameInput.parentElement!.querySelectorAll('button')[0] as HTMLElement;
    await user.click(checkBtn);

    expect(mockElectronAPI.savePreset).not.toHaveBeenCalled();
  });

  it('rename with same name cancels without saving', async () => {
    const user = userEvent.setup();
    uiStore.setState({ presets: [{ name: 'Same', streams: [], slotCount: 4 }] });
    render(<SettingsPanel />);

    const presetNameBtn = await screen.findByText('Same');
    const presetRow = presetNameBtn.closest('div')!;
    const pencilBtn = presetRow.querySelectorAll('button')[1] as HTMLElement;
    await user.click(pencilBtn);

    const renameInput = await screen.findByDisplayValue('Same');
    // click check without changing name
    const checkBtn = renameInput.parentElement!.querySelectorAll('button')[0] as HTMLElement;
    await user.click(checkBtn);

    expect(mockElectronAPI.savePreset).not.toHaveBeenCalled();
  });

  it('clicking EN locale button calls setLocale', async () => {
    const user = userEvent.setup();
    uiStore.setState({ locale: 'ru' } as any);
    render(<SettingsPanel />);

    await user.click(screen.getByRole('button', { name: 'EN' }));

    await waitFor(() => {
      expect(mockElectronAPI.setLocale).toHaveBeenCalledWith('en');
    });
  });

  it('clicking RU locale button calls setLocale', async () => {
    const user = userEvent.setup();
    render(<SettingsPanel />);

    await user.click(screen.getByRole('button', { name: 'RU' }));

    await waitFor(() => {
      expect(mockElectronAPI.setLocale).toHaveBeenCalledWith('ru');
    });
  });

  it('clicking Edit Streams calls electronAPI.enterEditMode', async () => {
    const user = userEvent.setup();
    render(<SettingsPanel />);

    // Find "Edit streams" button (localized text)
    const editBtn = screen.getByRole('button', { name: /edit streams/i });
    await user.click(editBtn);

    expect(mockElectronAPI.enterEditMode).toHaveBeenCalledTimes(1);
  });

  it('clicking Import button shows ImportPresetModal', async () => {
    const user = userEvent.setup();
    render(<SettingsPanel />);

    await user.click(screen.getByRole('button', { name: /import/i }));

    // ImportPresetModal is rendered inside SettingsPanel
    await waitFor(() => {
      // The modal renders an input for URL
      expect(screen.getByPlaceholderText(/https?:\/\//i)).toBeInTheDocument();
    });
  });

  it('clicking Single audio mode button calls setAudioMode', async () => {
    const user = userEvent.setup();
    render(<SettingsPanel />);

    await user.click(screen.getByRole('button', { name: /single/i }));

    await waitFor(() => {
      expect(mockElectronAPI.setAudioMode).toHaveBeenCalledWith('single');
    });
  });

  it('clicking Multi audio mode button calls setAudioMode', async () => {
    const user = userEvent.setup();
    audioStore.setState({ mode: 'single', mainSlot: 0, audioSlot: 0, unmutedSlots: new Set([0]), singleMuted: false });
    render(<SettingsPanel />);

    await user.click(screen.getByRole('button', { name: /multi/i }));

    await waitFor(() => {
      expect(mockElectronAPI.setAudioMode).toHaveBeenCalledWith('multi');
    });
  });

  it('toggling low latency switch calls setLowLatency', async () => {
    const user = userEvent.setup();
    render(<SettingsPanel />);

    // Find the low latency row and click its switch
    const lowLatencyLabel = screen.getByText(/low latency/i);
    const row = lowLatencyLabel.closest('div')!;
    const switchEl = row.querySelector('div[style]') as HTMLElement;
    await user.click(switchEl);

    await waitFor(() => {
      expect(mockElectronAPI.setLowLatency).toHaveBeenCalledWith(true);
    });
  });

  it('toggling hardware acceleration switch calls setHardwareAcceleration', async () => {
    const user = userEvent.setup();
    render(<SettingsPanel />);

    const hwLabel = screen.getByText(/hardware accel/i);
    const row = hwLabel.closest('div')!;
    const switchEl = row.querySelector('div[style]') as HTMLElement;
    await user.click(switchEl);

    await waitFor(() => {
      expect(mockElectronAPI.setHardwareAcceleration).toHaveBeenCalledWith(false);
    });
  });

  it('shows restart button when hardware accel differs from applied and clicking it calls restartApp', async () => {
    const user = userEvent.setup();
    uiStore.setState({ hardwareAcceleration: false, appliedHardwareAcceleration: true });
    render(<SettingsPanel />);

    const restartBtn = await screen.findByRole('button', { name: /restart now/i });
    await user.click(restartBtn);

    await waitFor(() => {
      expect(mockElectronAPI.restartApp).toHaveBeenCalledTimes(1);
    });
  });

  it('toggling stats switch updates statsOpen', async () => {
    const user = userEvent.setup();
    render(<SettingsPanel />);

    const statsLabel = screen.getByText(/stats/i);
    const row = statsLabel.closest('div')!;
    const switchEl = row.querySelector('div[style]') as HTMLElement;
    await user.click(switchEl);

    expect(uiStore.getState().statsOpen).toBe(true);
  });

  it('clear qualities button calls clearStreamQualities when qualityCount > 0', async () => {
    const user = userEvent.setup();
    uiStore.setState({ streamQualities: { xqc: '720p60' as const } });
    render(<SettingsPanel />);

    const clearBtn = await screen.findByRole('button', { name: /clear all/i });
    await user.click(clearBtn);

    await waitFor(() => {
      expect(mockElectronAPI.clearStreamQualities).toHaveBeenCalledTimes(1);
    });
  });

  it('clear qualities button refreshes active streams', async () => {
    const user = userEvent.setup();
    uiStore.setState({ streamQualities: { xqc: '720p60' as const } });
    streamsStore.setState({
      slots: [
        { channel: 'xqc', quality: 'best', volume: 1, delay: null, status: 'playing', availableQualities: null },
        emptySlot(1), emptySlot(2), emptySlot(3),
      ],
    });
    render(<SettingsPanel />);

    const clearBtn = await screen.findByRole('button', { name: /clear all/i });
    await user.click(clearBtn);

    await waitFor(() => {
      expect(mockElectronAPI.refreshStream).toHaveBeenCalledWith(0, 'xqc', expect.any(String));
    });
  });

  it('toggling savePauseState switch calls setSavePauseState', async () => {
    const user = userEvent.setup();
    render(<SettingsPanel />);

    const pauseLabel = screen.getByText(/save pause/i);
    const row = pauseLabel.closest('div')!;
    const switchEl = row.querySelector('div[style]') as HTMLElement;
    await user.click(switchEl);

    await waitFor(() => {
      expect(mockElectronAPI.setSavePauseState).toHaveBeenCalledWith(false);
    });
  });

  it('toggling saveQualityState switch calls setSaveQualityState', async () => {
    const user = userEvent.setup();
    render(<SettingsPanel />);

    const qualLabel = screen.getByText(/save quality/i);
    const row = qualLabel.closest('div')!;
    const switchEl = row.querySelector('div[style]') as HTMLElement;
    await user.click(switchEl);

    await waitFor(() => {
      expect(mockElectronAPI.setSaveQualityState).toHaveBeenCalledWith(false);
    });
  });

  it('clicking login button calls electronAPI.login', async () => {
    const user = userEvent.setup();
    render(<SettingsPanel />);

    await user.click(screen.getByRole('button', { name: /connect twitch/i }));

    await waitFor(() => {
      expect(mockElectronAPI.login).toHaveBeenCalledTimes(1);
    });
  });

  it('shows the device code after login starts, and cancel clears it', async () => {
    const user = userEvent.setup();
    mockElectronAPI.login.mockResolvedValueOnce({ userCode: 'WXYZ1234', verificationUri: 'https://www.twitch.tv/activate?public=true&device-code=WXYZ1234', expiresIn: 1800 });
    render(<SettingsPanel />);

    await user.click(screen.getByRole('button', { name: /connect twitch/i }));
    expect(await screen.findByTestId('device-code')).toHaveTextContent('WXYZ1234');

    await user.click(screen.getByRole('button', { name: /twitch\.tv\/activate/i }));
    expect(mockElectronAPI.openExternal).toHaveBeenCalledWith('https://www.twitch.tv/activate?public=true&device-code=WXYZ1234');

    await user.click(screen.getByRole('button', { name: /copy code/i }));
    expect(mockElectronAPI.copyText).toHaveBeenCalledWith('WXYZ1234');
    expect(await screen.findByTitle(/copied/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /copy link/i }));
    expect(mockElectronAPI.copyText).toHaveBeenLastCalledWith('https://www.twitch.tv/activate?public=true&device-code=WXYZ1234');

    await user.click(screen.getByRole('button', { name: /cancel/i }));
    await waitFor(() => expect(screen.queryByTestId('device-code')).not.toBeInTheDocument());
    expect(mockElectronAPI.cancelLogin).toHaveBeenCalledTimes(1);
  });

  it('shows an error when login cannot start', async () => {
    const user = userEvent.setup();
    render(<SettingsPanel />);
    await user.click(screen.getByRole('button', { name: /connect twitch/i }));
    expect(await screen.findByText(/login failed/i)).toBeInTheDocument();
  });

  it('renders username and logout button when auth is set', async () => {
    uiStore.setState({ auth: { twitchToken: 't', refreshToken: 'r', username: 'TestUser', avatar: '' } });
    render(<SettingsPanel />);

    expect(screen.getByText('TestUser')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /logout/i })).toBeInTheDocument();
  });

  it('clicking logout button calls electronAPI.logout and clears auth', async () => {
    const user = userEvent.setup();
    uiStore.setState({ auth: { twitchToken: 't', refreshToken: 'r', username: 'TestUser', avatar: '' } });
    render(<SettingsPanel />);

    await user.click(screen.getByRole('button', { name: /logout/i }));

    await waitFor(() => {
      expect(mockElectronAPI.logout).toHaveBeenCalledTimes(1);
    });
    expect(uiStore.getState().auth).toBeNull();
  });

  it('clicking X in rename form cancels rename (covers line 321 setEditingPreset(null))', async () => {
    const user = userEvent.setup();
    uiStore.setState({ presets: [{ name: 'Alpha', streams: [], slotCount: 4 }] });
    render(<SettingsPanel />);

    const presetNameBtn = await screen.findByText('Alpha');
    const presetRow = presetNameBtn.closest('div')!;
    const pencilBtn = presetRow.querySelectorAll('button')[1] as HTMLElement;
    await user.click(pencilBtn);

    const renameInput = await screen.findByDisplayValue('Alpha');
    // button[0] = check (confirm), button[1] = X (cancel)
    const cancelBtn = renameInput.parentElement!.querySelectorAll('button')[1] as HTMLElement;
    await user.click(cancelBtn);

    expect(screen.queryByDisplayValue('Alpha')).not.toBeInTheDocument();
    expect(mockElectronAPI.savePreset).not.toHaveBeenCalled();
  });

  it('ImportPresetModal Cancel button triggers onClose (covers line 339 setImportOpen(false))', async () => {
    const user = userEvent.setup();
    render(<SettingsPanel />);

    await user.click(screen.getByRole('button', { name: /import/i }));
    // Modal is open — Cancel button calls onClose
    const cancelBtn = await screen.findByRole('button', { name: /^cancel$/i });
    await user.click(cancelBtn);

    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /^cancel$/i })).not.toBeInTheDocument();
    });
  });

  it('update preset with 2 presets keeps the non-updated one (covers line 94 map false branch)', async () => {
    const user = userEvent.setup();
    uiStore.setState({
      presets: [
        { name: 'First', streams: [], slotCount: 2 },
        { name: 'Second', streams: [], slotCount: 2 },
      ],
    });
    render(<SettingsPanel />);

    const firstBtn = await screen.findByText('First');
    const firstRow = firstBtn.closest('div')!;
    // isCurrent=false (slotCount 2 vs 4) → [name, pencil, save, trash]
    const saveIconBtn = firstRow.querySelectorAll('button')[2] as HTMLElement;
    await user.click(saveIconBtn);

    await waitFor(() => {
      expect(mockElectronAPI.savePreset).toHaveBeenCalledWith(expect.objectContaining({ name: 'First' }));
    });
    expect(uiStore.getState().presets.find(p => p.name === 'Second')).toBeTruthy();
  });

  it('delete preset with 2 presets keeps the non-deleted one (covers line 99 filter true branch)', async () => {
    const user = userEvent.setup();
    uiStore.setState({
      presets: [
        { name: 'KeepMe', streams: [], slotCount: 2 },
        { name: 'DeleteMe', streams: [], slotCount: 2 },
      ],
    });
    render(<SettingsPanel />);

    const deleteTarget = await screen.findByText('DeleteMe');
    const deleteRow = deleteTarget.closest('div')!;
    const buttons = Array.from(deleteRow.querySelectorAll('button'));
    await user.click(buttons[buttons.length - 1] as HTMLElement);

    await waitFor(() => {
      expect(mockElectronAPI.deletePreset).toHaveBeenCalledWith('DeleteMe');
    });
    expect(uiStore.getState().presets.find(p => p.name === 'KeepMe')).toBeTruthy();
    expect(uiStore.getState().presets.find(p => p.name === 'DeleteMe')).toBeUndefined();
  });

  it('rename preset with 2 presets keeps the non-renamed one (covers line 116 map false branch)', async () => {
    const user = userEvent.setup();
    uiStore.setState({
      presets: [
        { name: 'RenameMe', streams: [], slotCount: 4 },
        { name: 'StayMe', streams: [], slotCount: 4 },
      ],
    });
    render(<SettingsPanel />);

    const presetBtn = await screen.findByText('RenameMe');
    const presetRow = presetBtn.closest('div')!;
    await user.click(presetRow.querySelectorAll('button')[1] as HTMLElement);

    const renameInput = await screen.findByDisplayValue('RenameMe');
    await user.clear(renameInput);
    await user.type(renameInput, 'RenameMe2{Enter}');

    await waitFor(() => {
      expect(mockElectronAPI.savePreset).toHaveBeenCalledWith(expect.objectContaining({ name: 'RenameMe2' }));
    });
    expect(uiStore.getState().presets.find(p => p.name === 'StayMe')).toBeTruthy();
  });

  it('presetMatchesCurrent covers null-channel and out-of-bounds stream branches (line 122)', () => {
    // streams[0..3]=null match empty slots; streams[4]='xqc' forces slots[4]?.channel (undefined)
    uiStore.setState({
      presets: [{ name: 'Extra', streams: [null, null, null, null, 'xqc'], slotCount: 4 }],
    });
    render(<SettingsPanel />);
    expect(screen.getByText('Extra')).toBeInTheDocument();
  });

  it('clicking close button calls setSettingsOpen(false)', async () => {
    const user = userEvent.setup();
    render(<SettingsPanel />);

    // X close button in header
    const closeBtns = screen.getAllByRole('button');
    const closeBtn = closeBtns[0]; // first button is the close X
    await user.click(closeBtn);

    expect(uiStore.getState().settingsOpen).toBe(false);
  });

  it('clicking backdrop closes settings', () => {
    const { container } = render(<SettingsPanel />);

    // The backdrop is the outermost div — fire click directly on it
    const backdrop = container.firstChild as HTMLElement;
    fireEvent.click(backdrop);

    expect(uiStore.getState().settingsOpen).toBe(false);
  });

  it('changing default quality select calls setDefaultQuality', async () => {
    const user = userEvent.setup();
    render(<SettingsPanel />);

    const select = screen.getByRole('combobox') as HTMLSelectElement;
    await user.selectOptions(select, '720p60');

    await waitFor(() => {
      expect(mockElectronAPI.setDefaultQuality).toHaveBeenCalledWith('720p60');
    });
  });

  // B1
  it('default quality select shows and updates the store value', async () => {
    const user = userEvent.setup();
    uiStore.setState({ defaultQuality: '480p' });
    render(<SettingsPanel />);

    const select = screen.getByRole('combobox') as HTMLSelectElement;
    expect(select.value).toBe('480p');
    await user.selectOptions(select, '720p60');

    expect(uiStore.getState().defaultQuality).toBe('720p60');
    expect(select.value).toBe('720p60');
    expect(mockElectronAPI.setDefaultQuality).toHaveBeenCalledWith('720p60');
  });

  it('clear all reloads streams at the default quality', async () => {
    const user = userEvent.setup();
    uiStore.setState({ streamQualities: { xqc: '720p60' as const }, defaultQuality: '360p' });
    streamsStore.setState({
      slots: [
        { channel: 'xqc', quality: '720p60', volume: 1, delay: null, status: 'playing', availableQualities: null },
        emptySlot(1), emptySlot(2), emptySlot(3),
      ],
    });
    render(<SettingsPanel />);

    await user.click(await screen.findByRole('button', { name: /clear all/i }));

    await waitFor(() => {
      expect(mockElectronAPI.refreshStream).toHaveBeenCalledWith(0, 'xqc', '360p');
    });
    expect(streamsStore.getState().slots[0].quality).toBe('360p');
  });

  it('loading a preset uses the default quality for channels without a saved one', async () => {
    const user = userEvent.setup();
    uiStore.setState({
      defaultQuality: '480p',
      streamQualities: { xqc: '720p60' as const },
      presets: [{ name: 'P', streams: ['xqc', 'shroud'], slotCount: 2 }],
    });
    mockElectronAPI.loadPreset.mockResolvedValueOnce({ name: 'P', streams: ['xqc', 'shroud'], slotCount: 2 });
    render(<SettingsPanel />);

    await user.click(await screen.findByText('P'));
    await user.click(await screen.findByRole('button', { name: /^load$/i }));

    await waitFor(() => {
      expect(mockElectronAPI.addStream).toHaveBeenCalledWith(1, 'shroud', '480p');
    });
    expect(mockElectronAPI.addStream).toHaveBeenCalledWith(0, 'xqc', '720p60');
  });

  // B6
  it('loading a preset stops streams in the slots it leaves empty', async () => {
    const user = userEvent.setup();
    streamsStore.setState({
      slots: [
        { channel: 'old0', quality: 'best', volume: 1, delay: null, status: 'playing', availableQualities: null },
        { channel: 'old1', quality: 'best', volume: 1, delay: null, status: 'playing', availableQualities: null },
        emptySlot(2),
        { channel: 'old3', quality: 'best', volume: 1, delay: null, status: 'playing', availableQualities: null },
      ],
    });
    // Shorter streams array than slotCount: slot 3 has no entry at all.
    const preset = { name: 'P', streams: ['xqc', null, null], slotCount: 4 };
    uiStore.setState({ presets: [preset] });
    mockElectronAPI.loadPreset.mockResolvedValueOnce(preset);
    render(<SettingsPanel />);

    await user.click(await screen.findByText('P'));
    await user.click(await screen.findByRole('button', { name: /^load$/i }));

    await waitFor(() => {
      expect(streamsStore.getState().slots.map(s => s.channel)).toEqual(['xqc', null, null, null]);
    });
    expect(mockElectronAPI.removeStream).toHaveBeenCalledWith(1);
    expect(mockElectronAPI.removeStream).toHaveBeenCalledWith(3);
    // Slot 2 was already empty; slot 0 is replaced by addStream.
    expect(mockElectronAPI.removeStream).toHaveBeenCalledTimes(2);
  });
});
