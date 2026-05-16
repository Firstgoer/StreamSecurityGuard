import { app, BrowserWindow, WebContentsView } from 'electron';
import { WebContentsManager } from './main/webcontents-manager';
import { StreamlinkManager } from './main/streamlink-manager';
import { SessionStore } from './main/session-store';
import { TwitchClient } from './main/twitch-client';
import { registerIpcHandlers } from './main/ipc-handlers';

if (require('electron-squirrel-startup')) {
  app.quit();
}

declare const MAIN_WINDOW_WEBPACK_ENTRY: string;
declare const MAIN_WINDOW_PRELOAD_WEBPACK_ENTRY: string;

let win: BrowserWindow | null = null;

function createWindow() {
  win = new BrowserWindow({ width: 1920, height: 1080, backgroundColor: '#0a0a12', show: false });

  const store = new SessionStore();
  const slm = new StreamlinkManager();
  const wcm = new WebContentsManager(win);
  const twitch = new TwitchClient(store, win);

  const uiShell = new WebContentsView({
    webPreferences: {
      preload: MAIN_WINDOW_PRELOAD_WEBPACK_ENTRY,
      nodeIntegration: false,
      contextIsolation: true,
    },
  });
  const { width, height } = win.getBounds();
  uiShell.setBounds({ x: 0, y: 0, width, height });
  win.contentView.addChildView(uiShell);
  uiShell.webContents.loadURL(MAIN_WINDOW_WEBPACK_ENTRY);

  win.on('resize', () => {
    const [w, h] = win!.getContentSize();
    uiShell.setBounds({ x: 0, y: 0, width: w, height: h });
  });

  // Redirect win.webContents to the UI shell so IPC handlers reach the renderer
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  Object.defineProperty(win, 'webContents', { get: () => uiShell.webContents });

  registerIpcHandlers(win, wcm, slm, store, twitch);

  uiShell.webContents.once('did-finish-load', () => {
    win!.show();
    const last = store.getLastSession();
    if (last) uiShell.webContents.send('session:restore', last);
    uiShell.webContents.send('prefs:init', store.getPreferences(), store.getPresets());
  });

  app.on('before-quit', () => {
    wcm.destroyAll();
    slm.killAll();
  });
}

app.whenReady().then(createWindow);
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('activate', () => { if (!win) createWindow(); });

app.setAsDefaultProtocolClient('streamguard');
