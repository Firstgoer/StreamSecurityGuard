import { app, BrowserWindow, WebContentsView, nativeImage, ipcMain, screen } from 'electron';
import './main/logger';
import log from 'electron-log';
import * as path from 'path';
import * as fs from 'fs';
import { autoUpdater } from 'electron-updater';
import { WebContentsManager } from './main/webcontents-manager';
import { StreamlinkManager } from './main/streamlink-manager';
import { StreamlinkResolver } from './main/streamlink-resolver';
import { UpdateChecker } from './main/update-checker';
import { AppUpdates, Updater } from './main/app-updates';
import { ChatManager } from './main/chat-manager';
import { SessionStore } from './main/session-store';
import { TwitchClient } from './main/twitch-client';
import { detectLocale } from './main/detect-locale';
import { registerIpcHandlers } from './main/ipc-handlers';
import { resolveWindowBounds } from './main/window-bounds';
import { isSmokeTest, runSmokeChecks, UI_READY, PLAYER_READY, CSP_PRESENT } from './main/smoke-test';
import { IPC } from './shared/ipc-channels';
import { toPublicAuth } from './shared/auth';

app.setName('StreamSecurityGuard');

const smokeTest = isSmokeTest();

function readHwPrefs(): boolean {
  try {
    const p = path.join(app.getPath('userData'), 'hw-prefs.json');
    const data = JSON.parse(fs.readFileSync(p, 'utf8')) as { hardwareAcceleration?: boolean };
    return data.hardwareAcceleration !== false;
  } catch {
    return true;
  }
}

const appliedHardwareAcceleration = readHwPrefs();

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

if (appliedHardwareAcceleration) {
  app.commandLine.appendSwitch('ignore-gpu-blacklist');
  app.commandLine.appendSwitch('enable-features', 'VaapiVideoDecoder'); // For Linux
  app.commandLine.appendSwitch('enable-gpu-rasterization');
  app.commandLine.appendSwitch('enable-accelerated-video-decode');
} else {
  app.disableHardwareAcceleration();
}

declare const MAIN_WINDOW_WEBPACK_ENTRY: string;
declare const MAIN_WINDOW_PRELOAD_WEBPACK_ENTRY: string;

let win: BrowserWindow | null = null;

function createWindow() {
  const iconPath = path.join(__dirname, '../../assets/icon.png');
  win = new BrowserWindow({
    title: 'StreamSecurityGuard', width: 1920, height: 1080, backgroundColor: '#0a0a12', show: false,
    icon: app.isPackaged ? undefined : iconPath,
    webPreferences: {
      zoomFactor: 1.0
    }
  });

  if (!app.isPackaged && process.platform === 'darwin') {
    app.dock?.setIcon(nativeImage.createFromPath(iconPath));
  }

  const store = new SessionStore();
  // "Updated to vX" in Settings > About on the first launch after an update (null otherwise).
  const updatedTo = smokeTest ? null : store.recordRunVersion(app.getVersion());
  if (!store.getPreferences().locale) {
    // First launch: follow the OS language list. app.getLocale() is Chromium's UI locale,
    // which on macOS often reports en-US even when the system language is Russian.
    store.setLocale(detectLocale([...app.getPreferredSystemLanguages(), app.getLocale()]));
  }
  // Same level as the top bar's pin button (IPC.SET_ALWAYS_ON_TOP).
  if (store.getPreferences().alwaysOnTop) win.setAlwaysOnTop(true, 'floating');
  const slm = new StreamlinkManager();

  // Saved bounds may point at a monitor that is gone; resolveWindowBounds falls back to the
  // primary display then. Maximizing waits until the window is shown (maximize() would show it).
  const restored = resolveWindowBounds(
    store.getWindowBounds(),
    screen.getAllDisplays().map(d => d.workArea),
    screen.getPrimaryDisplay().workArea,
  );
  if (restored.bounds) win.setBounds(restored.bounds);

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
  const resolver = new StreamlinkResolver(app.getPath('userData'), uiShell.webContents);
  const chat = new ChatManager(win, uiShell, {
    load: () => store.getChatPopoutBounds(),
    save: (b) => store.saveChatPopoutBounds(b),
    workAreas: () => screen.getAllDisplays().map(d => d.workArea),
  });

  win.on('resize', () => {
    if (!win) return;
    const [w, h] = win.getContentSize();
    uiShell.setBounds({ x: 0, y: 0, width: w, height: h });
  });

  const twitch = new TwitchClient(store, uiShell.webContents);
  // Set below once streamlink is resolved; the manual check reports `unknown` until then.
  let streamlinkChecker: UpdateChecker | null = null;
  // electron-updater runs only in the packaged Windows build (releases ship only the Windows
  // installer). Elsewhere "Check for updates" compares with the latest GitHub release instead.
  const appUpdates = new AppUpdates(uiShell.webContents, {
    currentVersion: app.getVersion(),
    updater: app.isPackaged && process.platform === 'win32' ? autoUpdater as unknown as Updater : null,
    checkStreamlink: () => streamlinkChecker ? streamlinkChecker.check() : Promise.resolve('unknown'),
    logger: log,
  });
  // Once an update has downloaded, a restart the user asks for (hardware acceleration) installs
  // it and starts the new version instead of relaunching the old one while the installer runs
  // on quit. Either way it is a normal quit, so bounds and session are saved.
  const restartApp = () => {
    if (!appUpdates.install()) { app.relaunch(); app.quit(); }
  };
  registerIpcHandlers(uiShell.webContents, wcm, slm, store, twitch, chat, restartApp, () => resolver.status, () => updatedTo);
  if (!smokeTest) chat.init(); // installs 7TV from the Chrome Web Store (network)

  if (smokeTest) {
    // Packaged-build check (CI): no window, no network (updater, streamlink), then exit.
    const player = wcm.createView(0);
    runSmokeChecks([
      { name: 'UI rendered', webContents: uiShell.webContents, expression: UI_READY },
      { name: 'stream player loaded', webContents: player.webContents, expression: PLAYER_READY },
      { name: 'UI has CSP', webContents: uiShell.webContents, expression: CSP_PRESENT },
      { name: 'stream player has CSP', webContents: player.webContents, expression: CSP_PRESENT },
    ]).then(failed => {
      console.log(failed.length ? `[smoke-test] FAILED: ${failed.join(', ')}` : '[smoke-test] passed');
      app.exit(failed.length ? 1 : 0);
    });
    return;
  }

  uiShell.webContents.once('did-finish-load', () => {
    if (restored.maximized) win?.maximize();
    win?.show();
    uiShell.webContents.send(IPC.PREFS_INIT, store.getPreferences(), store.getPresets(), store.getStreamQualities(), app.getVersion(), appliedHardwareAcceleration, store.getChannelVolumes());
    const auth = store.getAuth();
    if (auth) {
      uiShell.webContents.send(IPC.AUTH_CHANGED, toPublicAuth(auth));
      twitch.startTokenCheck();
      // Validate stored token in background; refresh silently if expired.
      void twitch.validateAndRefresh();
    }
    appUpdates.start();
    appUpdates.registerIpc();

    // "Check again" in the missing-streamlink banner, e.g. after `brew install streamlink`.
    ipcMain.handle(IPC.STREAMLINK_RECHECK, async () => {
      const binaryPath = await resolver.resolve();
      slm.setBinaryPath(binaryPath);
      return resolver.streamlinkVersion !== null;
    });

    // Resolve streamlink binary in background; update checker starts after resolution.
    resolver.resolve().then(binaryPath => {
      slm.setBinaryPath(binaryPath);
      // The copy the app downloaded (Windows) is updated in the background; new stream starts
      // pick up the new binary, streams already playing are not interrupted.
      const autoUpdate = resolver.isManaged()
        ? () => { resolver.update().then(p => { if (p) slm.setBinaryPath(p); }); }
        : undefined;
      streamlinkChecker = new UpdateChecker(() => resolver.streamlinkVersion, uiShell.webContents, autoUpdate);
      streamlinkChecker.start();
    }).catch((err: unknown) => {
      console.error('[resolver] streamlink resolution failed:', err);
      slm.setBinaryPath('streamlink'); // unblock queued stream starts
    });
  });

  win.on('close', () => {
    if (!win) return;
    // The popped-out chat goes with the main window (else it would keep the app running).
    chat.closePopout();
    // Normal bounds, so un-maximizing after a restart returns to the user's own size. Fullscreen
    // (macOS green button) is not restored: the window reopens at its normal or maximized size.
    const b = win.getNormalBounds();
    store.saveWindowBounds({ x: b.x, y: b.y, width: b.width, height: b.height, isMaximized: win.isMaximized() });
  });

  app.on('before-quit', () => {
    wcm.destroyAll();
    slm.killAll();
  });
}

// One app per profile: a second launch focuses the running window instead of opening another
// one that would fight over the same settings file. The lock is per userData directory, so the
// smoke test (own --user-data-dir) still runs alongside a normal instance.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!win || win.isDestroyed()) return;
    if (win.isMinimized()) win.restore();
    win.focus();
  });
  app.whenReady().then(createWindow);
}
// Single-window app: closing the window quits on every platform (macOS included), so there is
// never a running app without a window and a dock icon that does nothing.
app.on('window-all-closed', () => { app.quit(); });
