import { app, BrowserWindow, WebContentsView } from 'electron';
import { WebContentsManager } from './main/webcontents-manager';
import { StreamlinkManager } from './main/streamlink-manager';
import { SessionStore } from './main/session-store';
import { TwitchClient } from './main/twitch-client';
import { registerIpcHandlers } from './main/ipc-handlers';

if (require('electron-squirrel-startup')) {
  app.quit();
}

app.setName('StreamSecurityGuard');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
// Hardware video decode uses CoreAnimation/Metal overlays that don't composite
// correctly into secondary WebContentsViews on macOS — force software decode.
app.commandLine.appendSwitch('disable-features', 'HardwareVideoDecoding');

declare const MAIN_WINDOW_WEBPACK_ENTRY: string;
declare const MAIN_WINDOW_PRELOAD_WEBPACK_ENTRY: string;

let win: BrowserWindow | null = null;

function createWindow() {
  win = new BrowserWindow({ title: 'StreamSecurityGuard', width: 1920, height: 1080, backgroundColor: '#0a0a12', show: false });

  const store = new SessionStore();
  if (!store.getPreferences().locale) {
    const detected = app.getLocale().startsWith('ru') ? 'ru' : 'en';
    store.setLocale(detected);
  }
  const slm = new StreamlinkManager();
  slm.setToken(store.getAuth()?.twitchToken ?? '');

  const savedBounds = store.getWindowBounds();
  if (savedBounds) {
    win.setBounds(savedBounds);
  }

  const uiShell = new WebContentsView({
    webPreferences: {
      preload: MAIN_WINDOW_PRELOAD_WEBPACK_ENTRY,
      nodeIntegration: false,
      contextIsolation: true,
    },
  });
  const [width, height] = win.getContentSize();
  uiShell.setBounds({ x: 0, y: 0, width, height });
  win.contentView.addChildView(uiShell);
  uiShell.setBackgroundColor('#00000000');
  uiShell.webContents.loadURL(MAIN_WINDOW_WEBPACK_ENTRY);

  const wcm = new WebContentsManager(win, uiShell);

  win.on('resize', () => {
    const [w, h] = win!.getContentSize();
    uiShell.setBounds({ x: 0, y: 0, width: w, height: h });
  });

  const twitch = new TwitchClient(store, uiShell.webContents);
  registerIpcHandlers(uiShell.webContents, wcm, slm, store, twitch);

  uiShell.webContents.once('did-finish-load', () => {
    win!.show();
    uiShell.webContents.send('prefs:init', store.getPreferences(), store.getPresets(), store.getStreamQualities());
    const auth = store.getAuth();
    if (auth) {
      uiShell.webContents.send('auth:changed', auth);
      twitch.startFollowingPoll();
      // Validate stored token in background; refresh silently if expired.
      twitch.validateAndRefresh().then(token => slm.setToken(token));
    }
  });

  win.on('close', () => {
    const b = win!.getBounds();
    store.saveWindowBounds({ x: b.x, y: b.y, width: b.width, height: b.height });
  });

  app.on('before-quit', () => {
    wcm.destroyAll();
    slm.killAll();
  });
}

app.whenReady().then(createWindow);
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('activate', () => { if (!win) createWindow(); });
