/**
 * @jest-environment jsdom
 */
import React from 'react';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';
import AddStreamsDialog from '../../../src/renderer/components/add-streams/AddStreamsDialog';
import { mockElectronAPI } from '../../__mocks__/window-electron-api';
import { streamsStore } from '../../../src/renderer/store/streams-store';
import { layoutStore } from '../../../src/renderer/store/layout-store';
import { uiStore, AddStreamsTab } from '../../../src/renderer/store/ui-store';
import { MAX_SLOTS } from '../../../src/shared/types';
import { ADD_STREAMS_SIZE, styles } from '../../../src/renderer/components/add-streams/styles';
import { modalBoxStyle } from '../../../src/renderer/components/ui';

function slot(channel: string | null) {
  return {
    channel, quality: 'best' as const, volume: 1, delay: null,
    status: channel ? 'playing' as const : 'empty' as const, availableQualities: null,
  };
}

function setTiles(channels: (string | null)[]) {
  streamsStore.setState({ slots: channels.map(slot) });
  layoutStore.setState({ slotCount: channels.length });
}

function open(slotIdx: number | null = null, tab: AddStreamsTab = 'channel') {
  uiStore.setState({ addStreams: { slot: slotIdx, tab } });
  return render(<AddStreamsDialog />);
}

/** The element's nearest ancestor (up to the dialog) that scrolls, or null. */
function scroller(el: HTMLElement): HTMLElement | null {
  for (let p = el.parentElement; p && p.getAttribute('role') !== 'dialog'; p = p.parentElement) {
    if (p.style.overflowY === 'auto') return p;
  }
  return null;
}

const LIVE = [
  { login: 'alpha', title: 'Alpha stream', viewers: 12_345, game: 'Chess' },
  { login: 'beta', title: 'Beta stream', viewers: 1, game: '' },
  { login: 'gamma', title: 'Gamma stream', viewers: 50, game: 'Art' },
];

beforeEach(() => {
  (window as any).electronAPI = mockElectronAPI; // eslint-disable-line @typescript-eslint/no-explicit-any
  jest.clearAllMocks();
  mockElectronAPI.setSlotCount.mockResolvedValue(undefined);
  mockElectronAPI.savePreset.mockResolvedValue(undefined);
  mockElectronAPI.getFollowing.mockResolvedValue({ live: LIVE, offline: [] });
  layoutStore.setState({ slotCount: 4, mainSlot: 0, windowWidth: 1280, windowHeight: 720 });
  setTiles(['xqc', null, null, null]);
  uiStore.setState({
    addStreams: null, auth: null, locale: 'en', settingsOpen: false, presets: [], chatOpen: false,
    saveQualityState: true, streamQualities: {}, defaultQuality: 'best',
  });
});

describe('AddStreamsDialog — tabs and focus', () => {
  it('is a labelled dialog with three tabs, opening on the requested one', () => {
    open(null, 'paste');
    expect(screen.getByRole('dialog', { name: 'Add streams' })).toBeInTheDocument();
    expect(screen.getByRole('tablist', { name: 'How to add' })).toBeInTheDocument();
    const tabs = screen.getAllByRole('tab');
    expect(tabs.map(t => t.textContent)).toEqual(['Channel', 'Following live', 'Paste list']);
    expect(tabs[2]).toHaveAttribute('aria-selected', 'true');
    expect(tabs[2]).toHaveAttribute('tabIndex', '0');
    expect(tabs[0]).toHaveAttribute('tabIndex', '-1');
    const panel = screen.getByRole('tabpanel');
    expect(panel).toHaveAttribute('aria-labelledby', tabs[2].id);
    expect(tabs[2]).toHaveAttribute('aria-controls', panel.id);
    // Starts in the list field.
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: /one per line/i }));
  });

  it('is sized as a centred dialog with its own scroll, not the whole window', () => {
    // jsdom drops min() from inline styles, so check the style objects.
    expect(modalBoxStyle(ADD_STREAMS_SIZE)).toMatchObject({ width: 'min(520px, calc(100vw - 32px))', maxHeight: 'min(640px, calc(100vh - 32px))' });
    // The tab panel itself does not scroll: its body does, and the action row stays pinned under it.
    expect(styles.panel).toMatchObject({ minHeight: 0, display: 'flex', flexDirection: 'column' });
    expect(styles.panel.overflowY).toBeUndefined();
    expect(styles.panelBody).toMatchObject({ overflowY: 'auto', minHeight: 0, flex: '1 1 auto' });
    expect(styles.panelFooter).toMatchObject({ flexShrink: 0 });
    expect(styles.panelFooter.overflowY).toBeUndefined();
    open();
    expect(screen.getByRole('tabpanel').style.overflowY).toBe('');
    expect((screen.getByRole('tabpanel').firstElementChild as HTMLElement).style.overflowY).toBe('auto');
  });

  it('Paste list: the Load button sits in the pinned footer, outside the scrolling area', () => {
    open(null, 'paste');
    const load = screen.getByRole('button', { name: 'Load' });
    expect(scroller(load)).toBeNull();
    expect(load.closest('[data-testid="add-streams-footer"]')).not.toBeNull();
    expect(scroller(screen.getByRole('textbox', { name: 'List name (optional)' }))).not.toBeNull();
  });

  it('switches tabs by click and by arrow keys, Home and End, keeping typed text', () => {
    open();
    const input = screen.getByRole('textbox', { name: 'Channel name or Twitch link' });
    expect(document.activeElement).toBe(input);
    fireEvent.change(input, { target: { value: 'typed' } });

    fireEvent.click(screen.getByRole('tab', { name: 'Paste list' }));
    expect(screen.getByRole('tab', { name: 'Paste list' })).toHaveAttribute('aria-selected', 'true');
    expect(input).not.toBeVisible();

    const tablist = screen.getByRole('tablist');
    fireEvent.keyDown(tablist, { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { name: 'Channel' })).toHaveAttribute('aria-selected', 'true');
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'Channel' }));
    fireEvent.keyDown(tablist, { key: 'ArrowLeft' });
    expect(screen.getByRole('tab', { name: 'Paste list' })).toHaveAttribute('aria-selected', 'true');
    fireEvent.keyDown(tablist, { key: 'Home' });
    expect(screen.getByRole('tab', { name: 'Channel' })).toHaveAttribute('aria-selected', 'true');
    fireEvent.keyDown(tablist, { key: 'End' });
    expect(screen.getByRole('tab', { name: 'Paste list' })).toHaveAttribute('aria-selected', 'true');
    fireEvent.keyDown(tablist, { key: 'x' });
    expect(screen.getByRole('tab', { name: 'Paste list' })).toHaveAttribute('aria-selected', 'true');
    fireEvent.keyDown(tablist, { key: 'Home' });
    expect((screen.getByRole('textbox', { name: 'Channel name or Twitch link' }) as HTMLInputElement).value).toBe('typed');
  });

  it('Following tab has no field: focus starts on its tab', () => {
    open(null, 'following');
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'Following live' }));
  });

  it('closing puts focus back on what opened it', () => {
    const opener = document.createElement('button');
    document.body.appendChild(opener);
    opener.focus();
    const { unmount } = open(1);
    expect(document.activeElement).not.toBe(opener);
    unmount();
    expect(document.activeElement).toBe(opener);
    opener.remove();
  });

  it('with no opener left, focus goes to the tile it was opened for', () => {
    const tile = document.createElement('div');
    tile.tabIndex = 0;
    tile.dataset.slotIndex = '2';
    document.body.appendChild(tile);
    (document.activeElement as HTMLElement | null)?.blur();
    const { unmount } = open(2);
    unmount();
    expect(document.activeElement).toBe(tile);
    tile.remove();
  });

  it('backdrop click closes, a click inside does not', () => {
    open();
    fireEvent.click(screen.getByRole('dialog'));
    expect(uiStore.getState().addStreams).not.toBeNull();
    fireEvent.click(screen.getByRole('dialog').parentElement!);
    expect(uiStore.getState().addStreams).toBeNull();
  });

  it('shows the Connect Twitch line when logged out (not on the Following tab, which has its own)', () => {
    open();
    const line = 'Following someone? Connect Twitch in Settings to pick live channels';
    expect(screen.getByText(line)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Following live' }));
    expect(screen.queryByText(line)).toBeNull();
    expect(screen.getByText('Connect Twitch in Settings to see followed channels')).toBeInTheDocument();
    // Never starts a login.
    expect(mockElectronAPI.login).not.toHaveBeenCalled();
    expect(mockElectronAPI.getFollowing).not.toHaveBeenCalled();
  });

  it('shows no Connect Twitch line when logged in', async () => {
    uiStore.setState({ auth: { username: 'me', avatar: '' } });
    open();
    expect(screen.queryByText(/Connect Twitch/)).toBeNull();
    await act(async () => { await Promise.resolve(); });
  });
});

describe('AddStreamsDialog — Channel tab', () => {
  function type(value: string) {
    const input = screen.getByRole('textbox', { name: 'Channel name or Twitch link' });
    fireEvent.change(input, { target: { value } });
    return input;
  }

  it('adds a typed name to the tile it was opened for, muted, and closes', () => {
    open(2);
    const input = type('NewCh');
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(mockElectronAPI.addStream).toHaveBeenCalledWith(2, 'newch', 'best');
    expect(streamsStore.getState().slots[2].channel).toBe('newch');
    expect(layoutStore.getState().mainSlot).toBe(0);
    expect(uiStore.getState().addStreams).toBeNull();
  });

  it('takes the channel from a pasted Twitch link and uses the first free tile without a target', () => {
    open(null);
    type('https://www.twitch.tv/shroud');
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(mockElectronAPI.addStream).toHaveBeenCalledWith(1, 'shroud', 'best');
  });

  it('shows inline errors for an empty, invalid or already shown name, cleared by typing', () => {
    open(1);
    const add = screen.getByRole('button', { name: 'Add' });
    fireEvent.click(add);
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a channel name or paste a Twitch link');
    const input = screen.getByRole('textbox', { name: 'Channel name or Twitch link' });
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAttribute('aria-describedby', screen.getByRole('alert').id);

    type('two words');
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.click(add);
    expect(screen.getByRole('alert')).toHaveTextContent("That doesn't look like a Twitch channel name");

    type('XQC');
    fireEvent.click(add);
    expect(screen.getByRole('alert')).toHaveTextContent('xqc is already on screen');
    expect(mockElectronAPI.addStream).not.toHaveBeenCalled();
    expect(uiStore.getState().addStreams).not.toBeNull();
  });

  it('with no free tile offers one more tile; after adding it the channel goes there', async () => {
    setTiles(['a', 'b']);
    open(null);
    type('newch');
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(screen.getByRole('status')).toHaveTextContent('No free tiles.');
    expect(scroller(screen.getByRole('status'))).toBeNull();
    expect(screen.getByRole('status').closest('[data-testid="add-streams-footer"]')).not.toBeNull();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Add 1 more tile' })); });
    expect(layoutStore.getState().slotCount).toBe(3);
    expect(document.querySelector('#add-streams-panel-channel [data-testid="add-streams-footer"]')).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Add' })));
    expect(screen.queryByRole('status')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(mockElectronAPI.addStream).toHaveBeenCalledWith(2, 'newch', 'best');
  });

  it('says so when every tile is in use and no more can be added', () => {
    setTiles(Array.from({ length: MAX_SLOTS }, (_, i) => `ch${i}`));
    open(null);
    type('newch');
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(screen.getByRole('status')).toHaveTextContent(`No free tiles.All ${MAX_SLOTS} tiles are in use.`);
    expect(screen.queryByRole('button', { name: /more tile/ })).toBeNull();
  });
});

describe('AddStreamsDialog — Following live tab', () => {
  beforeEach(() => { uiStore.setState({ auth: { username: 'me', avatar: '' } }); });

  async function openFollowing(slotIdx: number | null = null) {
    open(slotIdx, 'following');
    await screen.findByText('alpha');
  }

  it('shows Loading until the list arrives', async () => {
    let resolve!: (v: { live: typeof LIVE; offline: string[] }) => void;
    mockElectronAPI.getFollowing.mockReturnValue(new Promise(r => { resolve = r; }));
    open(null, 'following');
    expect(screen.getByText('Loading…')).toBeInTheDocument();
    await act(async () => { resolve({ live: LIVE, offline: [] }); });
    expect(screen.getByText('alpha')).toBeInTheDocument();
  });

  it('says when nobody is live, also when the request fails', async () => {
    mockElectronAPI.getFollowing.mockResolvedValue({ live: [], offline: ['x'] });
    const { unmount } = open(null, 'following');
    expect(await screen.findByText('None of the channels you follow are live')).toBeInTheDocument();
    unmount();
    mockElectronAPI.getFollowing.mockRejectedValue(new Error('net'));
    open(null, 'following');
    expect(await screen.findByText('None of the channels you follow are live')).toBeInTheDocument();
  });

  it('ignores a list that arrives after the panel closed', async () => {
    let resolve!: (v: { live: typeof LIVE; offline: string[] }) => void;
    let reject!: (e: unknown) => void;
    mockElectronAPI.getFollowing.mockReturnValueOnce(new Promise(r => { resolve = r; }));
    const first = open(null, 'following');
    first.unmount();
    await act(async () => { resolve({ live: LIVE, offline: [] }); });
    mockElectronAPI.getFollowing.mockReturnValueOnce(new Promise((_r, j) => { reject = j; }));
    const second = open(null, 'following');
    second.unmount();
    await act(async () => { reject(new Error('late')); });
    mockElectronAPI.getFollowing.mockResolvedValueOnce(null as never);
    open(null, 'following');
    expect(await screen.findByText('None of the channels you follow are live')).toBeInTheDocument();
  });

  it('lists live channels with category and viewers, and marks the ones on screen', async () => {
    setTiles(['beta', null, null, null]);
    await openFollowing();
    expect(screen.getByText('Chess · 12.3K viewers')).toBeInTheDocument();
    expect(screen.getByText('1 viewer')).toBeInTheDocument();
    const beta = screen.getByRole('checkbox', { name: /beta/ });
    expect(beta).toBeDisabled();
    expect(beta).toBeChecked();
    expect(screen.getByText('on screen')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: /alpha/ })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Add 0 streams' })).toBeDisabled();
  });

  it('marks on-screen channels in Russian', async () => {
    uiStore.setState({ locale: 'ru' });
    setTiles(['beta', null]);
    open(null, 'following');
    expect(await screen.findByText('на экране')).toBeInTheDocument();
  });

  it('adds the ticked channels, the tile it was opened for first, and closes', async () => {
    await openFollowing(3);
    fireEvent.click(screen.getByRole('checkbox', { name: /gamma/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: /alpha/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: /beta/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: /beta/ })); // unticked again
    fireEvent.click(screen.getByRole('button', { name: 'Add 2 streams' }));
    expect(mockElectronAPI.addStream.mock.calls).toEqual([[3, 'gamma', 'best'], [1, 'alpha', 'best']]);
    expect(uiStore.getState().addStreams).toBeNull();
  });

  it('with more ticked than free tiles offers the missing tiles, then adds them all', async () => {
    setTiles(['xqc', null]);
    await openFollowing();
    LIVE.forEach(ch => fireEvent.click(screen.getByRole('checkbox', { name: new RegExp(ch.login) })));
    expect(screen.getByRole('status')).toHaveTextContent('Only 1 free tile.');
    const add = screen.getByRole('button', { name: 'Add 3 streams' });
    expect(add).toBeDisabled();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Add 2 more tiles' })); });
    expect(layoutStore.getState().slotCount).toBe(4);
    expect(mockElectronAPI.setSlotCount).toHaveBeenCalledWith(expect.any(Object), []);
    expect(add).toBeEnabled();
    await waitFor(() => expect(document.activeElement).toBe(add));
    fireEvent.click(add);
    expect(mockElectronAPI.addStream).toHaveBeenCalledTimes(3);
  });

  it('a long list scrolls on its own; the grow notice and Add button stay pinned below it', async () => {
    const many = Array.from({ length: 14 }, (_, i) => ({ login: `ch${i}`, title: '', viewers: 10, game: 'Just Chatting' }));
    mockElectronAPI.getFollowing.mockResolvedValue({ live: many, offline: [] });
    setTiles(['xqc']);
    open(null, 'following');
    await screen.findByText('ch13');
    fireEvent.click(screen.getByRole('checkbox', { name: /ch0/ }));
    const list = scroller(screen.getByRole('checkbox', { name: /ch13/ }));
    expect(list).not.toBeNull();
    const add = screen.getByRole('button', { name: 'Add 1 stream' });
    const notice = screen.getByRole('status');
    expect(notice).toHaveTextContent('No free tiles.');
    for (const el of [add, notice]) {
      expect(scroller(el)).toBeNull();
      expect(list!.contains(el)).toBe(false);
      expect(el.closest('[data-testid="add-streams-footer"]')).not.toBeNull();
    }
  });

  it('pluralises the free-tile notice in Russian', async () => {
    uiStore.setState({ locale: 'ru' });
    setTiles(['xqc', null, null, 'q']);
    open(null, 'following');
    await screen.findByText('alpha');
    LIVE.forEach(ch => fireEvent.click(screen.getByRole('checkbox', { name: new RegExp(ch.login) })));
    expect(screen.getByRole('status')).toHaveTextContent('Свободно только 2 места.');
    expect(screen.getByRole('button', { name: 'Добавить ещё 1 место' })).toBeInTheDocument();
  });
});

describe('AddStreamsDialog — Paste list tab', () => {
  function paste(text: string) {
    fireEvent.change(screen.getByRole('textbox', { name: /one per line/i }), { target: { value: text } });
  }
  const nameField = () => screen.getByRole('textbox', { name: 'List name (optional)' });

  it('without a name the button is "Load": it loads the streams and saves nothing', async () => {
    uiStore.setState({ settingsOpen: true });
    open(null, 'paste');
    expect(screen.getByText('Add at least one stream')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Load' })).toBeDisabled();
    paste('One\nhttps://www.twitch.tv/Two\n\n');
    expect(screen.getByText('2 streams')).toBeInTheDocument();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Load' })); });
    expect(mockElectronAPI.savePreset).not.toHaveBeenCalled();
    expect(uiStore.getState().presets).toEqual([]);
    // Keeps the 4 tiles; the pasted streams go first.
    expect(layoutStore.getState().slotCount).toBe(4);
    expect(streamsStore.getState().slots.map(s => s.channel)).toEqual(['one', 'two', null, null]);
    expect(uiStore.getState().settingsOpen).toBe(false);
    expect(uiStore.getState().addStreams).toBeNull();
  });

  it('with a name the button is "Save & load": it also saves the list, replacing one of that name', async () => {
    uiStore.setState({ presets: [{ name: 'Mine', streams: ['old'], slotCount: 1 }, { name: 'Other', streams: ['o'], slotCount: 1 }] });
    open(null, 'paste');
    paste('a\nb\nc');
    fireEvent.change(nameField(), { target: { value: '  Mine ' } });
    fireEvent.click(screen.getByRole('checkbox', { name: /remove extra tiles/i }));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Save & load' })); });
    const preset = { name: 'Mine', streams: ['a', 'b', 'c'], slotCount: 3 };
    expect(mockElectronAPI.savePreset).toHaveBeenCalledWith(preset);
    expect(uiStore.getState().presets).toEqual([{ name: 'Other', streams: ['o'], slotCount: 1 }, preset]);
    expect(layoutStore.getState().slotCount).toBe(3); // extra tiles removed
  });

  it('flags lines that are not channel names and too many streams', () => {
    open(null, 'paste');
    paste('good\nbad name\nalso-bad');
    expect(screen.getByRole('alert')).toHaveTextContent('Not channel names: bad name, also-bad');
    expect(screen.getByRole('button', { name: 'Load' })).toBeDisabled();
    paste('good\nbad name');
    expect(screen.getByRole('alert')).toHaveTextContent('Not a channel name: bad name');
    paste(Array.from({ length: MAX_SLOTS + 1 }, (_, i) => `ch${i}`).join('\n'));
    expect(screen.getByText(`${MAX_SLOTS + 1} streams — max ${MAX_SLOTS}`)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Load' })).toBeDisabled();
  });

  it('Russian labels', () => {
    uiStore.setState({ locale: 'ru' });
    open(null, 'paste');
    expect(screen.getByRole('button', { name: 'Загрузить' })).toBeInTheDocument();
    fireEvent.change(screen.getByRole('textbox', { name: 'Название списка (необязательно)' }), { target: { value: 'x' } });
    expect(screen.getByRole('button', { name: 'Сохранить и загрузить' })).toBeInTheDocument();
  });
});

describe('AddStreamsDialog — recent channels (Channel tab)', () => {
  test('offers up to 10 recent channels not on screen; a click adds it like typing', async () => {
    const recent = ['xqc', 'shroud', 'bad name!', ...Array.from({ length: 12 }, (_, i) => `ch${i}`)];
    mockElectronAPI.getRecentChannels.mockResolvedValue(recent);
    open(1);
    const group = await screen.findByRole('group', { name: 'Recent' });
    const chips = Array.from(group.querySelectorAll('button')).map(b => b.textContent);
    expect(chips).toHaveLength(10);
    expect(chips[0]).toBe('shroud');
    expect(chips).not.toContain('xqc');
    expect(chips).not.toContain('bad name!');
    fireEvent.click(screen.getByTitle('Add shroud'));
    expect(mockElectronAPI.addStream).toHaveBeenCalledWith(1, 'shroud', 'best');
    expect(uiStore.getState().addStreams).toBeNull();
  });

  test('no recent list (or a failed read) shows no quick picks', async () => {
    mockElectronAPI.getRecentChannels.mockRejectedValueOnce(new Error('x'));
    const { unmount } = open();
    await act(async () => { await Promise.resolve(); });
    expect(screen.queryByRole('group', { name: 'Recent' })).toBeNull();
    unmount();
    mockElectronAPI.getRecentChannels.mockResolvedValueOnce(undefined as never);
    open();
    await act(async () => { await Promise.resolve(); });
    expect(screen.queryByRole('group', { name: 'Recent' })).toBeNull();
  });

  test('a reply after the panel closed is dropped', async () => {
    let resolve!: (v: string[]) => void;
    mockElectronAPI.getRecentChannels.mockReturnValueOnce(new Promise(r => { resolve = r; }));
    const { unmount } = open();
    unmount();
    await act(async () => { resolve(['shroud']); await Promise.resolve(); });
    expect(screen.queryByRole('group', { name: 'Recent' })).toBeNull();
  });
});

describe('AddStreamsDialog — live previews (Following live tab)', () => {
  const THUMB = 'https://static-cdn.jtvnw.net/previews-ttv/live_user_alpha-{width}x{height}.jpg';
  beforeEach(() => {
    uiStore.setState({ auth: { username: 'me', avatar: '' } });
    mockElectronAPI.getFollowing.mockResolvedValue({ live: [{ ...LIVE[0], thumbnail: THUMB }, LIVE[1], { ...LIVE[2], thumbnail: 'https://evil.example/{width}x{height}.jpg' }], offline: [] });
  });

  test('hovering a row shows its 320x180 preview; leaving hides it', async () => {
    open(null, 'following');
    const row = (await screen.findByText('alpha')).closest('label')!;
    expect(screen.queryByTestId('following-preview')).toBeNull();
    fireEvent.mouseEnter(row);
    const img = screen.getByTestId('following-preview') as HTMLImageElement;
    expect(img.src).toBe('https://static-cdn.jtvnw.net/previews-ttv/live_user_alpha-320x180.jpg');
    expect(img.alt).toBe('Preview of alpha');
    fireEvent.mouseLeave(row);
    expect(screen.queryByTestId('following-preview')).toBeNull();
  });

  test('keyboard focus shows it too; scrolling or a broken image hides it', async () => {
    open(null, 'following');
    const row = (await screen.findByText('alpha')).closest('label')!;
    fireEvent.focus(row.querySelector('input')!);
    expect(screen.getByTestId('following-preview')).toBeInTheDocument();
    fireEvent.scroll(scroller(row)!);
    expect(screen.queryByTestId('following-preview')).toBeNull();
    fireEvent.focus(row.querySelector('input')!);
    fireEvent.error(screen.getByTestId('following-preview'));
    expect(screen.queryByTestId('following-preview')).toBeNull();
  });

  test('rows without a Twitch CDN thumbnail show none; leaving another row keeps the current preview', async () => {
    open(null, 'following');
    fireEvent.mouseEnter((await screen.findByText('beta')).closest('label')!);
    fireEvent.mouseEnter(screen.getByText('gamma').closest('label')!);
    expect(screen.queryByTestId('following-preview')).toBeNull();
    fireEvent.mouseEnter(screen.getByText('alpha').closest('label')!);
    fireEvent.mouseLeave(screen.getByText('beta').closest('label')!);
    expect(screen.getByTestId('following-preview')).toBeInTheDocument();
  });
});
