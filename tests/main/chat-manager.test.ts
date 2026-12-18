import { ChatManager, lockDown } from '../../src/main/chat-manager';

jest.mock('../../src/main/extension-shims', () => ({ registerExtensionShims: jest.fn() }));
jest.mock('electron-chrome-web-store', () => ({
  installChromeWebStore: jest.fn(() => Promise.resolve()),
  installExtension: jest.fn(() => Promise.resolve()),
}));

// electron mock is auto-resolved via moduleNameMapper → tests/__mocks__/electron.ts
// We need WebContentsView to produce a trackable mock instance each time it's called.
import { WebContentsView } from 'electron';
import { installChromeWebStore, installExtension } from 'electron-chrome-web-store';
import { registerExtensionShims } from '../../src/main/extension-shims';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const electronMock = require('electron');

function makeMockView() {
  return {
    setBounds: jest.fn(),
    setBackgroundColor: jest.fn(),
    webContents: { loadURL: jest.fn(), close: jest.fn(), isDestroyed: jest.fn(() => false), setWindowOpenHandler: jest.fn(), on: jest.fn() },
  };
}

describe('ChatManager', () => {
  let mockWin: any;
  let mockContentView: any;
  let mockShell: any;
  let manager: ChatManager;

  beforeEach(() => {
    jest.clearAllMocks();

    mockContentView = {
      addChildView: jest.fn(),
      removeChildView: jest.fn(),
    };

    mockShell = { webContents: {} };

    mockWin = { contentView: mockContentView, isDestroyed: jest.fn(() => false) };

    // Make WebContentsView constructor return a fresh mock each call
    let callCount = 0;
    const viewInstances: ReturnType<typeof makeMockView>[] = [];
    (WebContentsView as unknown as jest.Mock).mockImplementation(() => {
      const v = makeMockView();
      viewInstances[callCount++] = v;
      return v;
    });
    (manager as any) = undefined;
    manager = new ChatManager(mockWin as any, mockShell as any);
  });

  // ─── update({ open: false }) ────────────────────────────────────────────────

  test('update({ open: false }) is a no-op when no view exists', () => {
    manager.update({ open: false, channel: null, x: 0, y: 0, width: 400, height: 600 });
    expect(mockContentView.removeChildView).not.toHaveBeenCalled();
  });

  // ─── update({ open: true }) creates a view ──────────────────────────────────

  test('update({ open: true }) creates view, sets bounds, loads URL', () => {
    manager.update({ open: true, channel: 'xqc', x: 10, y: 20, width: 400, height: 600 });

    expect(WebContentsView).toHaveBeenCalledTimes(1);
    expect(mockContentView.addChildView).toHaveBeenCalledTimes(1);

    const view = (WebContentsView as unknown as jest.Mock).mock.results[0].value;
    expect(view.setBackgroundColor).toHaveBeenCalledWith('#0d1117');
    expect(view.setBounds).toHaveBeenCalledWith({ x: 10, y: 20, width: 400, height: 600 });
    expect(view.webContents.loadURL).toHaveBeenCalledWith(
      'https://www.twitch.tv/popout/xqc/chat?popout=',
    );
  });

  // ─── second update same channel: no URL reload ─────────────────────────────

  test('second update with same channel sets bounds but does not reload URL', () => {
    manager.update({ open: true, channel: 'xqc', x: 0, y: 0, width: 400, height: 600 });
    const view = (WebContentsView as unknown as jest.Mock).mock.results[0].value;
    view.webContents.loadURL.mockClear();

    manager.update({ open: true, channel: 'xqc', x: 5, y: 5, width: 300, height: 500 });

    expect(view.setBounds).toHaveBeenLastCalledWith({ x: 5, y: 5, width: 300, height: 500 });
    expect(view.webContents.loadURL).not.toHaveBeenCalled();
    // No additional view created
    expect(WebContentsView).toHaveBeenCalledTimes(1);
  });

  // ─── second update different channel: reloads URL ──────────────────────────

  test('second update with different channel reloads URL', () => {
    manager.update({ open: true, channel: 'xqc', x: 0, y: 0, width: 400, height: 600 });
    const view = (WebContentsView as unknown as jest.Mock).mock.results[0].value;

    manager.update({ open: true, channel: 'pokimane', x: 0, y: 0, width: 400, height: 600 });

    expect(view.webContents.loadURL).toHaveBeenLastCalledWith(
      'https://www.twitch.tv/popout/pokimane/chat?popout=',
    );
    // Still only one view instance
    expect(WebContentsView).toHaveBeenCalledTimes(1);
  });

  // ─── update({ open: false }) after view exists removes it ──────────────────

  test('update({ open: false }) after view exists removes view from contentView', () => {
    manager.update({ open: true, channel: 'xqc', x: 0, y: 0, width: 400, height: 600 });
    const view = (WebContentsView as unknown as jest.Mock).mock.results[0].value;

    manager.update({ open: false, channel: null, x: 0, y: 0, width: 0, height: 0 });

    expect(mockContentView.removeChildView).toHaveBeenCalledWith(view);
  });

  test('closing chat closes the view webContents (frees its renderer process)', () => {
    manager.update({ open: true, channel: 'xqc', x: 0, y: 0, width: 400, height: 600 });
    const view = (WebContentsView as unknown as jest.Mock).mock.results[0].value;
    manager.update({ open: false, channel: null, x: 0, y: 0, width: 0, height: 0 });
    expect(view.webContents.close).toHaveBeenCalledTimes(1);
  });

  test('closing chat skips close() when webContents is already destroyed', () => {
    manager.update({ open: true, channel: 'xqc', x: 0, y: 0, width: 400, height: 600 });
    const view = (WebContentsView as unknown as jest.Mock).mock.results[0].value;
    view.webContents.isDestroyed.mockReturnValue(true);
    manager.update({ open: false, channel: null, x: 0, y: 0, width: 0, height: 0 });
    expect(view.webContents.close).not.toHaveBeenCalled();
  });

  test('closing chat skips removeChildView when the window is destroyed', () => {
    manager.update({ open: true, channel: 'xqc', x: 0, y: 0, width: 400, height: 600 });
    const view = (WebContentsView as unknown as jest.Mock).mock.results[0].value;
    mockWin.isDestroyed.mockReturnValue(true);
    manager.update({ open: false, channel: null, x: 0, y: 0, width: 0, height: 0 });
    expect(mockContentView.removeChildView).not.toHaveBeenCalled();
    expect(view.webContents.close).toHaveBeenCalledTimes(1);
  });

  // ─── setModalOpen ──────────────────────────────────────────────────────────

  test('setModalOpen is a no-op when no chat view exists', () => {
    manager.setModalOpen(true);
    manager.setModalOpen(false);
    expect(mockContentView.removeChildView).not.toHaveBeenCalled();
    expect(mockContentView.addChildView).not.toHaveBeenCalled();
  });

  test('setModalOpen(true) raises uiShell above chat (removes + re-adds uiShell)', () => {
    manager.update({ open: true, channel: 'xqc', x: 0, y: 0, width: 400, height: 600 });
    mockContentView.removeChildView.mockClear();
    mockContentView.addChildView.mockClear();

    manager.setModalOpen(true);

    expect(mockContentView.removeChildView).toHaveBeenCalledWith(mockShell);
    expect(mockContentView.addChildView).toHaveBeenCalledWith(mockShell);
  });

  test('setModalOpen(false) raises chat above uiShell (removes + re-adds chat view)', () => {
    manager.update({ open: true, channel: 'xqc', x: 0, y: 0, width: 400, height: 600 });
    const view = (WebContentsView as unknown as jest.Mock).mock.results[0].value;
    mockContentView.removeChildView.mockClear();
    mockContentView.addChildView.mockClear();

    manager.setModalOpen(false);

    expect(mockContentView.removeChildView).toHaveBeenCalledWith(view);
    expect(mockContentView.addChildView).toHaveBeenCalledWith(view);
  });

  test('a chat view created while a modal is open goes below uiShell', () => {
    // App.tsx: edit mode on, chat open but no main stream yet, so no view exists.
    manager.setModalOpen(true);
    manager.update({ open: true, channel: 'xqc', x: 0, y: 0, width: 400, height: 600 });
    const view = (WebContentsView as unknown as jest.Mock).mock.results[0].value;

    const adds = mockContentView.addChildView.mock.calls.map((c: unknown[]) => c[0]);
    expect(adds).toEqual([view, mockShell]);
    expect(mockContentView.removeChildView).toHaveBeenCalledWith(mockShell);
  });

  test('a chat view created after the modal closed stays on top', () => {
    manager.setModalOpen(true);
    manager.setModalOpen(false);
    manager.update({ open: true, channel: 'xqc', x: 0, y: 0, width: 400, height: 600 });
    const view = (WebContentsView as unknown as jest.Mock).mock.results[0].value;

    expect(mockContentView.addChildView.mock.calls.map((c: unknown[]) => c[0])).toEqual([view]);
    expect(mockContentView.removeChildView).not.toHaveBeenCalled();
  });

  test('reopening chat while a modal is open keeps uiShell on top of the new view', () => {
    manager.update({ open: true, channel: 'xqc', x: 0, y: 0, width: 400, height: 600 });
    manager.setModalOpen(true);
    manager.update({ open: false, channel: null, x: 0, y: 0, width: 0, height: 0 });
    mockContentView.addChildView.mockClear();

    manager.update({ open: true, channel: 'pokimane', x: 0, y: 0, width: 400, height: 600 });
    const second = (WebContentsView as unknown as jest.Mock).mock.results[1].value;

    expect(mockContentView.addChildView.mock.calls.map((c: unknown[]) => c[0])).toEqual([second, mockShell]);
  });

  // ─── init / ensure7TV ─────────────────────────────────────────────────────

  test('init registers extension shims, then installs 7TV into the chat session', async () => {
    const mockChatSession = { setPermissionRequestHandler: jest.fn() };
    (electronMock.session.fromPartition as jest.Mock).mockReturnValueOnce(mockChatSession);

    await manager.init();

    expect(electronMock.session.fromPartition).toHaveBeenCalledWith('persist:chat');
    expect(registerExtensionShims).toHaveBeenCalledWith(mockChatSession, expect.any(String));
    // The shim must exist before the extension's service worker is loaded.
    expect((registerExtensionShims as jest.Mock).mock.invocationCallOrder[0])
      .toBeLessThan((installChromeWebStore as jest.Mock).mock.invocationCallOrder[0]);
    expect(installChromeWebStore).toHaveBeenCalledWith({ session: mockChatSession });
    expect(installExtension).toHaveBeenCalledWith('lppmekppnliemjclknbagdhoocikieoi', { session: mockChatSession });
  });

  test('init does not throw when ensure7TV fails', async () => {
    (installChromeWebStore as jest.Mock).mockRejectedValueOnce(new Error('7TV unavailable'));
    await expect(manager.init()).resolves.toBeUndefined();
  });
});

describe('chat view lockdown', () => {
  type OpenHandler = (d: { url: string }) => { action: string; overrideBrowserWindowOptions?: unknown };
  function makeWc() {
    const events: Record<string, (...a: any[]) => void> = {};
    const wc = {
      setWindowOpenHandler: jest.fn(),
      on: jest.fn((name: string, fn: (...a: any[]) => void) => { events[name] = fn; }),
    };
    lockDown(wc as any);
    const open = wc.setWindowOpenHandler.mock.calls[0][0] as OpenHandler;
    return { wc, events, open };
  }

  beforeEach(() => jest.clearAllMocks());

  test('a chat view created by ChatManager is locked down', () => {
    const views: any[] = [];
    (WebContentsView as unknown as jest.Mock).mockImplementation(() => { const v = makeMockView(); views.push(v); return v; });
    const m = new ChatManager({ contentView: { addChildView: jest.fn() }, isDestroyed: () => false } as any, { webContents: {} } as any);
    m.update({ open: true, channel: 'xqc', x: 0, y: 0, width: 300, height: 600 });
    expect(views[0].webContents.setWindowOpenHandler).toHaveBeenCalledTimes(1);
    expect(views[0].webContents.on).toHaveBeenCalledWith('will-navigate', expect.any(Function));
  });

  test('popups are denied; https links open in the default browser instead', async () => {
    const { open } = makeWc();
    expect(open({ url: 'https://www.youtube.com/watch?v=x' })).toEqual({ action: 'deny' });
    await Promise.resolve();
    expect(electronMock.shell.openExternal).toHaveBeenCalledWith('https://www.youtube.com/watch?v=x');
  });

  test('non-https popups are denied and not opened anywhere', async () => {
    const { open } = makeWc();
    expect(open({ url: 'file:///etc/passwd' })).toEqual({ action: 'deny' });
    expect(open({ url: 'javascript:alert(1)' })).toEqual({ action: 'deny' });
    await Promise.resolve();
    expect(electronMock.shell.openExternal).not.toHaveBeenCalled();
  });

  test('Twitch login popups stay in the app, in a sandboxed window on the chat session', () => {
    const { open } = makeWc();
    const r = open({ url: 'https://www.twitch.tv/login?popup=true' });
    expect(r.action).toBe('allow');
    expect(r.overrideBrowserWindowOptions).toMatchObject({
      webPreferences: { partition: 'persist:chat', sandbox: true, nodeIntegration: false, contextIsolation: true },
    });
    expect(open({ url: 'https://passport.twitch.tv/x' }).action).toBe('allow');
    // Other Twitch pages (clips, channels) open in the browser like any link.
    expect(open({ url: 'https://www.twitch.tv/xqc/clip/abc' })).toEqual({ action: 'deny' });
  });

  test('windows the chat opens get the same rules', () => {
    const { events } = makeWc();
    const child = { webContents: { setWindowOpenHandler: jest.fn(), on: jest.fn() } };
    events['did-create-window'](child);
    expect(child.webContents.setWindowOpenHandler).toHaveBeenCalledTimes(1);
  });

  test('navigation stays on twitch.tv; anything else is blocked and opened in the browser', async () => {
    const { events } = makeWc();
    const stay = { preventDefault: jest.fn() };
    events['will-navigate'](stay, 'https://www.twitch.tv/popout/xqc/chat?popout=');
    expect(stay.preventDefault).not.toHaveBeenCalled();
    const leave = { preventDefault: jest.fn() };
    events['will-navigate'](leave, 'https://evil.example/phish');
    expect(leave.preventDefault).toHaveBeenCalledTimes(1);
    await Promise.resolve();
    expect(electronMock.shell.openExternal).toHaveBeenCalledWith('https://evil.example/phish');
    const http = { preventDefault: jest.fn() };
    events['will-navigate'](http, 'http://www.twitch.tv/');
    expect(http.preventDefault).toHaveBeenCalledTimes(1);
  });
});
