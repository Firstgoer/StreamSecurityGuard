/**
 * @jest-environment jsdom
 */
import React from 'react';
import { render, screen, waitFor, fireEvent, act, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SettingsPanel from '../../../src/renderer/components/SettingsPanel';
import { mockElectronAPI } from '../../__mocks__/window-electron-api';
import { uiStore } from '../../../src/renderer/store/ui-store';
import { layoutStore } from '../../../src/renderer/store/layout-store';
import { streamsStore } from '../../../src/renderer/store/streams-store';
import { audioStore } from '../../../src/renderer/store/audio-store';
import { en } from '../../../src/shared/i18n/en';
import type { UpdateCheckResult } from '../../../src/shared/types';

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
    catchUp:                     true,
    minAutoQuality:              'any',
    savePauseState:              true,
    saveQualityState:            true,
    streamQualities:             {},
    channelVolumes:              {},
    defaultQuality:              'best',
    hardwareAcceleration:        true,
    appliedHardwareAcceleration: true,
    statsOpen:                   false,
    settingsOpen:                true,
    chatOpen:                    false,
    editMode:                    false,
    locale:                      'en',
    updateInfo:                  null,
    updateReady:                 false,
    updateProgress:              null,
    updateFailed:                false,
    manualUpdateCheck:           null,
    installingUpdate:            null,
    updatedTo:                   null,
  });
  layoutStore.setState({ slotCount: 4, mainSlot: null, windowWidth: 1280, windowHeight: 720 });
  streamsStore.setState({ slots: Array.from({ length: 4 }, (_, i) => emptySlot(i)) });
  audioStore.setState({ mode: 'multi', mainSlot: 0, audioSlot: 0, unmutedSlots: new Set([0]), singleMuted: false });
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
  mockElectronAPI.clearChannelVolumes.mockResolvedValue(undefined);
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
    expect(screen.getByPlaceholderText(/save current streams as/i)).toBeInTheDocument();
  });

  it('save preset with empty name is a no-op — savePreset not called', async () => {
    const user = userEvent.setup();
    render(<SettingsPanel />);

    await user.click(screen.getByRole('button', { name: /^save$/i }));

    expect(mockElectronAPI.savePreset).not.toHaveBeenCalled();
    await user.type(screen.getByPlaceholderText(/save current streams as/i), '{Enter}');
    expect(mockElectronAPI.savePreset).not.toHaveBeenCalled();
  });

  it('save preset with a name calls electronAPI.savePreset', async () => {
    const user = userEvent.setup();
    render(<SettingsPanel />);

    await user.type(screen.getByPlaceholderText(/save current streams as/i), 'Morning');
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

  it('clicking a preset name loads it right away and closes settings', async () => {
    const user = userEvent.setup();
    uiStore.setState({ presets: [{ name: 'TestPreset', streams: [], slotCount: 4 }], settingsOpen: true });
    render(<SettingsPanel />);

    // One click loads: no confirmation step.
    await user.click(await screen.findByText('TestPreset'));

    await waitFor(() => {
      expect(mockElectronAPI.setSlotCount).toHaveBeenCalledWith(expect.any(Object), []);
    });
    expect(uiStore.getState().settingsOpen).toBe(false);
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
    await user.click(screen.getByRole('button', { name: 'Yes' }));

    await waitFor(() => {
      expect(mockElectronAPI.deletePreset).toHaveBeenCalledWith('OldPreset');
    });
  });

  // Document known issue
  test.todo('preset name input allows whitespace-only strings to pass trim check — add stricter validation');

  it('pressing Enter in preset name input calls savePreset', async () => {
    const user = userEvent.setup();
    render(<SettingsPanel />);

    const input = screen.getByPlaceholderText(/save current streams as/i);
    await user.type(input, 'Evening{Enter}');

    await waitFor(() => {
      expect(mockElectronAPI.savePreset).toHaveBeenCalledWith(expect.objectContaining({ name: 'Evening' }));
    });
  });

  it('loading a preset with streams adds those streams', async () => {
    const user = userEvent.setup();
    uiStore.setState({ presets: [{ name: 'P', streams: ['xqc', null, null, null], slotCount: 4 }] });
    render(<SettingsPanel />);

    await user.click(await screen.findByText('P'));

    await waitFor(() => {
      expect(mockElectronAPI.addStream).toHaveBeenCalledWith(0, 'xqc', expect.any(String));
    });
  });

  it('delete asks inline on the row; No keeps the list', async () => {
    const user = userEvent.setup();
    uiStore.setState({ presets: [{ name: 'C', streams: [], slotCount: 4 }] });
    render(<SettingsPanel />);

    await user.click(screen.getByRole('button', { name: 'Delete list' }));
    expect(mockElectronAPI.deletePreset).not.toHaveBeenCalled();
    expect(screen.getByText('Delete?')).toBeInTheDocument();
    // The list name stays visible on the confirming row.
    expect(screen.getByText('C')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'No' }));
    expect(screen.queryByText('Delete?')).not.toBeInTheDocument();
    expect(mockElectronAPI.deletePreset).not.toHaveBeenCalled();
    expect(uiStore.getState().presets).toHaveLength(1);
  });

  it('there is no load confirmation bar', async () => {
    const user = userEvent.setup();
    uiStore.setState({ presets: [{ name: 'C', streams: [], slotCount: 4 }] });
    render(<SettingsPanel />);
    await user.click(await screen.findByText('C'));
    expect(screen.queryByRole('button', { name: /^load$/i })).not.toBeInTheDocument();
    expect(mockElectronAPI.setSlotCount).toHaveBeenCalled();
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

  it('Import list opens the Add streams panel on its Paste list tab; Settings stays open under it', async () => {
    const user = userEvent.setup();
    uiStore.setState({ addStreams: null });
    render(<SettingsPanel />);

    await user.click(screen.getByRole('button', { name: /import list/i }));

    expect(uiStore.getState().addStreams).toEqual({ slot: null, tab: 'paste' });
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

  it('catch-up switch is on by default, with its hint, and turning it off calls setCatchUp(false)', async () => {
    const user = userEvent.setup();
    render(<SettingsPanel />);
    const sw = screen.getByRole('switch', { name: 'Catch up to live' });
    expect(sw).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByText('Plays slightly faster after a stall until the stream is back near live')).toBeInTheDocument();
    await user.click(sw);
    expect(uiStore.getState().catchUp).toBe(false);
    expect(mockElectronAPI.setCatchUp).toHaveBeenCalledWith(false);
    expect(screen.getByRole('switch', { name: 'Catch up to live' })).toHaveAttribute('aria-checked', 'false');
    await user.click(screen.getByRole('switch', { name: 'Catch up to live' }));
    expect(mockElectronAPI.setCatchUp).toHaveBeenLastCalledWith(true);
  });

  it('lowest auto quality: Any by default, picking 480p stores and sends it', async () => {
    const user = userEvent.setup();
    render(<SettingsPanel />);
    const group = screen.getByRole('group', { name: 'Lowest auto quality' });
    expect(within(group).getByRole('button', { name: 'Any' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(within(group).getByRole('button', { name: '480p' }));
    expect(uiStore.getState().minAutoQuality).toBe('480p');
    expect(mockElectronAPI.setMinAutoQuality).toHaveBeenCalledWith('480p');
    expect(within(group).getByRole('button', { name: '480p' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('lowest auto quality in Russian', () => {
    uiStore.setState({ locale: 'ru' } as any);
    render(<SettingsPanel />);
    const group = screen.getByRole('group', { name: 'Минимальное авто-качество' });
    expect(within(group).getByRole('button', { name: 'Любое' })).toBeInTheDocument();
  });

  it('catch-up switch in Russian', () => {
    uiStore.setState({ locale: 'ru', catchUp: false } as any);
    render(<SettingsPanel />);
    expect(screen.getByRole('switch', { name: 'Догонять эфир' })).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByText('После подвисания стрим идёт чуть быстрее, пока не вернётся к эфиру')).toBeInTheDocument();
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

  it('with an update downloaded, "Restart now" installs it and shows the installing card', async () => {
    const user = userEvent.setup();
    uiStore.setState({
      hardwareAcceleration: false, appliedHardwareAcceleration: true, updateReady: true,
      updateInfo: { app: { latestVersion: '1.3.0', releaseUrl: 'u' } },
    });
    render(<SettingsPanel />);
    await user.click(screen.getByRole('button', { name: /restart now/i }));
    expect(mockElectronAPI.installUpdate).toHaveBeenCalledTimes(1);
    expect(mockElectronAPI.restartApp).not.toHaveBeenCalled();
    expect(uiStore.getState().installingUpdate).toBe('1.3.0');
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

    const clearBtn = await screen.findByRole('button', { name: 'Clear all' });
    await user.click(clearBtn);

    await waitFor(() => {
      expect(mockElectronAPI.clearStreamQualities).toHaveBeenCalledTimes(1);
    });
  });

  it('saved-quality row: the count and Clear all never wrap (the label may); counted per locale', () => {
    uiStore.setState({ streamQualities: { xqc: '720p60' as const } });
    const { unmount } = render(<SettingsPanel />);
    const count = screen.getByText('1 saved');
    const clear = screen.getByRole('button', { name: 'Clear all' });
    for (const el of [count, clear]) {
      expect(el.style.whiteSpace).toBe('nowrap');
      expect(el.style.flexShrink).toBe('0');
    }
    expect(screen.getByText('Saved quality').style.minWidth).toBe('0');
    unmount();

    // Russian: a short counted string instead of "Сохранено: N", so the row fits the 300 px drawer.
    uiStore.setState({ locale: 'ru', streamQualities: { a: 'best' as const, b: 'best' as const, c: 'best' as const, d: 'best' as const, e: 'best' as const } });
    render(<SettingsPanel />);
    expect(screen.getByText('5 стримов').style.whiteSpace).toBe('nowrap');
    expect(screen.getByRole('button', { name: 'Очистить всё' }).style.whiteSpace).toBe('nowrap');
  });

  it('clear all forgets saved qualities but never restarts playing streams', async () => {
    const user = userEvent.setup();
    uiStore.setState({ streamQualities: { xqc: '720p60' as const }, defaultQuality: '360p' });
    streamsStore.setState({
      slots: [
        { channel: 'xqc', quality: '720p60', volume: 1, delay: null, status: 'playing', availableQualities: null },
        emptySlot(1), emptySlot(2), emptySlot(3),
      ],
    });
    render(<SettingsPanel />);
    expect(screen.getAllByText('Applies to newly opened streams')).toHaveLength(2);

    await user.click(await screen.findByRole('button', { name: 'Clear all' }));

    await waitFor(() => expect(mockElectronAPI.clearStreamQualities).toHaveBeenCalledTimes(1));
    expect(uiStore.getState().streamQualities).toEqual({});
    expect(mockElectronAPI.refreshStream).not.toHaveBeenCalled();
    expect(streamsStore.getState().slots[0].quality).toBe('720p60');
    expect(streamsStore.getState().slots[0].status).toBe('playing');
  });

  it('saved-volume row under Audio: counts the remembered channels per locale', () => {
    uiStore.setState({ channelVolumes: { xqc: 0.5 } });
    const { unmount } = render(<SettingsPanel />);
    expect(screen.getByText('Saved volume')).toBeInTheDocument();
    const clear = screen.getByRole('button', { name: 'Clear all saved volumes' });
    expect(clear).toHaveTextContent('Clear all');
    expect(clear).toHaveAttribute('title', 'Clear all saved volumes');
    expect(clear).not.toBeDisabled();
    expect(clear.style.whiteSpace).toBe('nowrap');
    // The quality row (nothing saved) shows its own count.
    expect(screen.getByText('0 saved')).toBeInTheDocument();
    expect(screen.getByText('1 saved')).toBeInTheDocument();
    unmount();

    uiStore.setState({ locale: 'ru', channelVolumes: { a: 1, b: 0.2 } });
    render(<SettingsPanel />);
    expect(screen.getByText('Сохранённая громкость')).toBeInTheDocument();
    expect(screen.getByText('2 стрима')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Очистить всю сохранённую громкость' })).toHaveTextContent('Очистить всё');
  });

  it('saved-volume Clear all is disabled with nothing saved', () => {
    render(<SettingsPanel />);
    expect(screen.getByRole('button', { name: 'Clear all saved volumes' })).toBeDisabled();
  });

  it('saved-volume Clear all forgets volumes only; playing streams keep theirs', async () => {
    const user = userEvent.setup();
    uiStore.setState({ channelVolumes: { xqc: 0.3 }, streamQualities: { xqc: '720p60' as const } });
    streamsStore.setState({
      slots: [
        { channel: 'xqc', quality: '720p60', volume: 0.3, delay: null, status: 'playing', availableQualities: null },
        emptySlot(1), emptySlot(2), emptySlot(3),
      ],
    });
    render(<SettingsPanel />);
    await user.click(screen.getByRole('button', { name: 'Clear all saved volumes' }));

    await waitFor(() => expect(uiStore.getState().channelVolumes).toEqual({}));
    expect(mockElectronAPI.clearChannelVolumes).toHaveBeenCalledTimes(1);
    expect(mockElectronAPI.clearStreamQualities).not.toHaveBeenCalled();
    expect(uiStore.getState().streamQualities).toEqual({ xqc: '720p60' });
    expect(mockElectronAPI.setVolume).not.toHaveBeenCalled();
    expect(mockElectronAPI.refreshStream).not.toHaveBeenCalled();
    expect(streamsStore.getState().slots[0].volume).toBe(0.3);
    expect(streamsStore.getState().slots[0].status).toBe('playing');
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

    const qualLabel = screen.getByText(/remember quality/i);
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
    uiStore.setState({ auth: { username: 'TestUser', avatar: '' } });
    render(<SettingsPanel />);

    expect(screen.getByText('TestUser')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /logout/i })).toBeInTheDocument();
  });

  it('clicking logout button calls electronAPI.logout and clears auth', async () => {
    const user = userEvent.setup();
    uiStore.setState({ auth: { username: 'TestUser', avatar: '' } });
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
    await user.click(screen.getByRole('button', { name: 'Yes' }));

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

  it('default quality offers Auto and Match tile size first, in both locales', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<SettingsPanel />);
    let options = Array.from((screen.getByRole('combobox') as HTMLSelectElement).options).map(o => o.textContent);
    expect(options.slice(0, 3)).toEqual(['Auto', 'Match tile size', 'Best']);
    expect(screen.getByText(/Changing quality does not restart the stream/)).toBeInTheDocument();
    await user.selectOptions(screen.getByRole('combobox'), 'match');
    expect(mockElectronAPI.setDefaultQuality).toHaveBeenCalledWith('match');
    unmount();
    uiStore.setState({ locale: 'ru' });
    render(<SettingsPanel />);
    options = Array.from((screen.getByRole('combobox') as HTMLSelectElement).options).map(o => o.textContent);
    expect(options.slice(0, 3)).toEqual(['Авто', 'По размеру окна', 'Лучшее']);
  });

  it('a default quality saved by an older version stays listed and selected', () => {
    uiStore.setState({ defaultQuality: '720p30' });
    render(<SettingsPanel />);
    const select = screen.getByRole('combobox') as HTMLSelectElement;
    expect(select.value).toBe('720p30');
  });

  it('loading a preset uses the default quality for channels without a saved one', async () => {
    const user = userEvent.setup();
    uiStore.setState({
      defaultQuality: '480p',
      streamQualities: { xqc: '720p60' as const },
      presets: [{ name: 'P', streams: ['xqc', 'shroud'], slotCount: 2 }],
    });
    render(<SettingsPanel />);

    await user.click(await screen.findByText('P'));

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
    render(<SettingsPanel />);

    await user.click(await screen.findByText('P'));

    await waitFor(() => {
      expect(streamsStore.getState().slots.map(s => s.channel)).toEqual(['xqc', null, null, null]);
    });
    expect(mockElectronAPI.removeStream).toHaveBeenCalledWith(1);
    expect(mockElectronAPI.removeStream).toHaveBeenCalledWith(3);
    // Slot 2 was already empty; slot 0 is replaced by addStream.
    expect(mockElectronAPI.removeStream).toHaveBeenCalledTimes(2);
  });

  describe('lists (U5)', () => {
    afterEach(() => jest.useRealTimers());

    it('Save is disabled while the name is empty or blank', async () => {
      const user = userEvent.setup();
      render(<SettingsPanel />);
      const save = screen.getByRole('button', { name: /^save$/i });
      expect(save).toBeDisabled();
      await user.type(screen.getByPlaceholderText(/save current streams as/i), '   ');
      expect(save).toBeDisabled();
      await user.type(screen.getByPlaceholderText(/save current streams as/i), 'x');
      expect(save).toBeEnabled();
    });

    it('saving under an existing name asks inline first; Yes replaces it', async () => {
      const user = userEvent.setup();
      uiStore.setState({ presets: [{ name: 'Night', streams: ['old'], slotCount: 2 }] });
      render(<SettingsPanel />);

      await user.type(screen.getByPlaceholderText(/save current streams as/i), 'Night{Enter}');
      expect(mockElectronAPI.savePreset).not.toHaveBeenCalled();
      expect(screen.getByText('Replace "Night"?')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Yes' }));
      await waitFor(() => expect(mockElectronAPI.savePreset).toHaveBeenCalledWith(expect.objectContaining({ name: 'Night', slotCount: 4 })));
      expect(uiStore.getState().presets).toHaveLength(1);
      expect(uiStore.getState().presets[0].slotCount).toBe(4);
      expect(screen.queryByText('Replace "Night"?')).not.toBeInTheDocument();
    });

    it('No keeps the existing list; editing the name drops the question', async () => {
      const user = userEvent.setup();
      uiStore.setState({ presets: [{ name: 'Night', streams: [], slotCount: 2 }] });
      render(<SettingsPanel />);
      const input = screen.getByPlaceholderText(/save current streams as/i);

      await user.type(input, 'Night');
      await user.click(screen.getByRole('button', { name: /^save$/i }));
      await user.click(screen.getByRole('button', { name: 'No' }));
      expect(screen.queryByText('Replace "Night"?')).not.toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: /^save$/i }));
      expect(screen.getByText('Replace "Night"?')).toBeInTheDocument();
      await user.type(input, '2');
      expect(screen.queryByText('Replace "Night"?')).not.toBeInTheDocument();
      expect(mockElectronAPI.savePreset).not.toHaveBeenCalled();
    });

    it('Replace with current streams shows a brief checkmark', async () => {
      jest.useFakeTimers();
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
      uiStore.setState({ presets: [{ name: 'R', streams: [], slotCount: 2 }] });
      render(<SettingsPanel />);

      await user.click(screen.getByRole('button', { name: 'Replace list with current streams' }));
      expect(await screen.findByRole('status', { name: 'Replaced' })).toBeInTheDocument();
      act(() => { jest.advanceTimersByTime(1500); });
      expect(screen.queryByRole('status', { name: 'Replaced' })).not.toBeInTheDocument();
    });

    it('the checkmark timer of a list does not clear another list\'s checkmark', async () => {
      jest.useFakeTimers();
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
      uiStore.setState({ presets: [{ name: 'A', streams: [], slotCount: 2 }, { name: 'B', streams: [], slotCount: 2 }] });
      render(<SettingsPanel />);

      const [replaceA] = screen.getAllByRole('button', { name: 'Replace list with current streams' });
      await user.click(replaceA);
      act(() => { jest.advanceTimersByTime(1000); });
      // A now matches the current streams, so only B still has the button.
      await user.click(screen.getByRole('button', { name: 'Replace list with current streams' }));
      act(() => { jest.advanceTimersByTime(600); });
      expect(screen.getByRole('status', { name: 'Replaced' })).toBeInTheDocument();
    });
  });

  describe('layout (U13) and About (U18)', () => {
    it('shows the sections in the agreed order', () => {
      const { container } = render(<SettingsPanel />);
      const titles = Array.from(container.querySelectorAll('section')).map(sec => sec.firstElementChild!.textContent);
      expect(titles).toEqual([
        en.settings_streams, en.settings_presets, en.settings_quality, en.settings_audio, en.settings_playback,
        en.settings_onRestart, en.settings_account, en.settings_language, en.settings_about,
      ]);
    });

    it('Streams has Edit streams and Import list', () => {
      render(<SettingsPanel />);
      expect(screen.getByRole('button', { name: /edit streams/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Import list' })).toBeInTheDocument();
    });

    it('explains the audio mode in one line', async () => {
      const user = userEvent.setup();
      render(<SettingsPanel />);
      expect(screen.getByText(/any number of streams/)).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Single' }));
      expect(screen.getByText(/one stream plays sound/)).toBeInTheDocument();
    });

    it('About shows the app and streamlink versions', () => {
      uiStore.setState({ appVersion: '1.2.3', streamlinkStatus: { available: true, version: '7.1.0' }, updateInfo: null });
      render(<SettingsPanel />);
      expect(screen.getByText('v1.2.3')).toBeInTheDocument();
      expect(screen.getByText('7.1.0')).toBeInTheDocument();
      expect(screen.queryByText(/available/)).not.toBeInTheDocument();
    });

    it('About shows placeholders before the versions are known, and Not found without streamlink', () => {
      uiStore.setState({ appVersion: null, streamlinkStatus: null, updateInfo: null });
      const { unmount } = render(<SettingsPanel />);
      expect(screen.getAllByText('…')).toHaveLength(2);
      unmount();
      uiStore.setState({ streamlinkStatus: { available: false } });
      render(<SettingsPanel />);
      expect(screen.getByText('Not found')).toBeInTheDocument();
    });

    it('About links to the release pages of available updates and shows streamlink update progress', async () => {
      const user = userEvent.setup();
      uiStore.setState({
        appVersion: '1.0.0',
        streamlinkStatus: { available: true, version: '7.0.0', updating: true, progress: 30 },
        updateInfo: {
          app: { latestVersion: '1.1.0', releaseUrl: 'https://example.com/app' },
          streamlink: { latestVersion: '7.1.0', releaseUrl: 'https://example.com/sl' },
        },
      });
      render(<SettingsPanel />);
      expect(screen.getByText('Updating Streamlink… 30%')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'v1.1.0 available' }));
      expect(mockElectronAPI.openExternal).toHaveBeenCalledWith('https://example.com/app');
      await user.click(screen.getByRole('button', { name: 'v7.1.0 available' }));
      expect(mockElectronAPI.openExternal).toHaveBeenCalledWith('https://example.com/sl');
    });

    describe('Check for updates', () => {
      const result = (r: Partial<UpdateCheckResult>): UpdateCheckResult => ({ app: { state: 'upToDate' }, streamlink: 'upToDate', ...r });

      it('shows "Checking…" while the check runs (button disabled), then "You\'re up to date"', async () => {
        let resolve!: (r: UpdateCheckResult) => void;
        mockElectronAPI.checkForUpdates.mockReturnValueOnce(new Promise(r => { resolve = r; }));
        render(<SettingsPanel />);
        const button = screen.getByRole('button', { name: 'Check for updates' });
        fireEvent.click(button);
        expect(await screen.findByText('Checking…')).toBeInTheDocument();
        expect(button).toBeDisabled();
        await act(async () => { resolve(result({})); });
        expect(screen.getByText("You're up to date")).toBeInTheDocument();
        expect(button).not.toBeDisabled();
        expect(mockElectronAPI.checkForUpdates).toHaveBeenCalledTimes(1);
      });

      it('says "Couldn\'t check for updates" when the app or streamlink check failed', async () => {
        mockElectronAPI.checkForUpdates.mockResolvedValueOnce(result({ app: { state: 'failed' } }));
        render(<SettingsPanel />);
        fireEvent.click(screen.getByRole('button', { name: 'Check for updates' }));
        expect(await screen.findByText("Couldn't check for updates")).toBeInTheDocument();
      });

      it('shows download progress from the pushes after a check found an update', async () => {
        mockElectronAPI.checkForUpdates.mockResolvedValueOnce(result({ app: { state: 'downloading', version: '1.3.0', percent: 0 } }));
        render(<SettingsPanel />);
        fireEvent.click(screen.getByRole('button', { name: 'Check for updates' }));
        expect(await screen.findByText('Downloading v1.3.0… 0%')).toBeInTheDocument();
        act(() => {
          uiStore.getState().setUpdateInfo({ app: { latestVersion: '1.3.0', releaseUrl: 'u' } });
          uiStore.getState().setUpdateProgress(57);
        });
        expect(screen.getByText('Downloading v1.3.0… 57%')).toBeInTheDocument();
        // The About link does not repeat it.
        expect(screen.queryByRole('button', { name: 'v1.3.0 available' })).not.toBeInTheDocument();
      });

      it('shows "v… is ready" with the restart action once downloaded (also without a manual check)', async () => {
        uiStore.setState({ updateReady: true, updateInfo: { app: { latestVersion: '1.3.0', releaseUrl: 'u' } } });
        render(<SettingsPanel />);
        expect(screen.getByText('v1.3.0 is ready')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Restart to update' }));
        expect(mockElectronAPI.installUpdate).toHaveBeenCalledTimes(1);
        await waitFor(() => expect(uiStore.getState().installingUpdate).toBe('1.3.0'));
      });

      it('links to a newer release where the app does not update itself (macOS, Linux)', async () => {
        mockElectronAPI.checkForUpdates.mockResolvedValueOnce(result({ app: { state: 'available', version: '1.3.0', releaseUrl: 'https://example.com/r' } }));
        render(<SettingsPanel />);
        fireEvent.click(screen.getByRole('button', { name: 'Check for updates' }));
        fireEvent.click(await screen.findByRole('button', { name: 'v1.3.0 available' }));
        expect(mockElectronAPI.openExternal).toHaveBeenCalledWith('https://example.com/r');
      });

      it('says a Streamlink update was found when only Streamlink has one', async () => {
        mockElectronAPI.checkForUpdates.mockResolvedValueOnce(result({ streamlink: 'available' }));
        render(<SettingsPanel />);
        fireEvent.click(screen.getByRole('button', { name: 'Check for updates' }));
        expect(await screen.findByText('Streamlink update found')).toBeInTheDocument();
      });

      it('notes "Updated to v…" on the first launch after an update', () => {
        uiStore.setState({ appVersion: '1.2.3', updatedTo: '1.2.3' });
        render(<SettingsPanel />);
        expect(screen.getByText('Updated to v1.2.3')).toBeInTheDocument();
      });

      it('in Russian', async () => {
        uiStore.setState({ locale: 'ru', appVersion: '1.2.3', updatedTo: '1.2.3' });
        mockElectronAPI.checkForUpdates.mockResolvedValueOnce(result({}));
        render(<SettingsPanel />);
        expect(screen.getByText('Обновлено до v1.2.3')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Проверить обновления' }));
        expect(await screen.findByText('Установлена последняя версия')).toBeInTheDocument();
        act(() => { uiStore.setState({ updateReady: true, updateInfo: { app: { latestVersion: '1.3.0', releaseUrl: 'u' } } }); });
        expect(screen.getByText('v1.3.0 готова к установке')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Перезапустить и обновить' })).toBeInTheDocument();
      });
    });

    it('About shows 0% before the first streamlink progress event', () => {
      uiStore.setState({ streamlinkStatus: { available: true, version: '7.0.0', updating: true }, updateInfo: null });
      render(<SettingsPanel />);
      expect(screen.getByText('Updating Streamlink… 0%')).toBeInTheDocument();
    });
  });
});
