import { ipcMain, WebContents } from 'electron';
import { IPC } from '../shared/ipc-channels';
import type { AppUpdateCheck, StreamlinkUpdateCheck, UpdateCheckResult } from '../shared/types';
import { fetchLatestRelease, UPDATE_CHECK_INTERVAL_MS } from './update-checker';
import { isNewerVersion } from './version';

const OWNER = 'Firstgoer';
const REPO = 'StreamSecurityGuard';
const releaseUrl = (version: string) => `https://github.com/${OWNER}/${REPO}/releases/tag/v${version}`;

/**
 * How long the "Installing update" card stays up before the app quits, so it is seen. The
 * installer then takes over (a progress window, see assets/installer.nsh).
 */
export const INSTALL_DELAY_MS = 1500;

/** The part of electron-updater's `autoUpdater` used here (injected, so tests can fake it). */
export interface Updater {
  logger: unknown;
  autoDownload: boolean;
  autoInstallOnAppQuit: boolean;
  autoRunAppAfterInstall: boolean;
  setFeedURL(options: { provider: 'github'; owner: string; repo: string }): void;
  on(event: 'update-available', cb: (info: { version: string }) => void): unknown;
  on(event: 'download-progress', cb: (p: { percent: number }) => void): unknown;
  on(event: 'update-downloaded', cb: (info: { version: string }) => void): unknown;
  on(event: 'error', cb: (err: Error) => void): unknown;
  checkForUpdates(): Promise<{ isUpdateAvailable: boolean; updateInfo: { version: string } } | null>;
  quitAndInstall(isSilent?: boolean, isForceRunAfter?: boolean): void;
}

export interface AppUpdatesOptions {
  /** The running app version. */
  currentVersion: string;
  /**
   * electron-updater's autoUpdater where it runs (the packaged Windows build), else null: the
   * app then only compares its version with the latest GitHub release and links to it.
   */
  updater: Updater | null;
  /** Streamlink's check (UpdateChecker.check), or `unknown` while streamlink is not resolved. */
  checkStreamlink: () => Promise<StreamlinkUpdateCheck>;
  logger?: unknown;
}

/**
 * App updates: the background download (electron-updater) and the manual "Check for updates" in
 * Settings > About. Updates never interrupt viewing: they download in the background and the
 * app restarts only when the user clicks "Restart to update".
 */
export class AppUpdates {
  private readonly ui: WebContents;
  private readonly opts: AppUpdatesOptions;
  /** Version electron-updater is downloading (or has downloaded). */
  private availableVersion: string | null = null;
  private percent = 0;
  private downloadedVersion: string | null = null;
  private inFlight: Promise<UpdateCheckResult> | null = null;
  private installing = false;

  constructor(ui: WebContents, opts: AppUpdatesOptions) {
    this.ui = ui;
    this.opts = opts;
  }

  /** True once an update has downloaded and waits for a restart. */
  get downloaded(): boolean {
    return this.downloadedVersion !== null;
  }

  private send(channel: string, ...args: unknown[]): void {
    try { this.ui.send(channel, ...args); } catch { /* renderer closed */ }
  }

  /** Sets up the background updater (where it runs) and checks now and every 30 minutes. */
  start(): void {
    const u = this.opts.updater;
    if (u) {
      u.logger = this.opts.logger ?? null;
      // Updates download in the background; the app restarts only when the user clicks
      // "Restart to update". If they just quit instead, the update installs silently on quit
      // (the app is not reopened) and the next launch is the new version.
      u.autoDownload = true;
      u.autoInstallOnAppQuit = true;
      // A non-silent quitAndInstall passes --force-run from this (not from its own argument):
      // assets/installer.nsh then starts the app once the update is installed.
      u.autoRunAppAfterInstall = true;
      // Set feed URL explicitly — `--prepackaged` skips the step that writes app-update.yml.
      // Must match `publish` in electron-builder.yml. Builds up to 1.0.25 read the old
      // StreamSecurityGuard-releases repo; its last release (1.0.26) moved them here.
      u.setFeedURL({ provider: 'github', owner: OWNER, repo: REPO });
      u.on('update-available', (info) => {
        this.availableVersion = info.version;
        this.percent = 0;
        this.send(IPC.UPDATE_AVAILABLE, { app: { latestVersion: info.version, releaseUrl: releaseUrl(info.version) } });
      });
      u.on('download-progress', (p) => {
        this.percent = Math.round(p.percent);
        this.send(IPC.UPDATE_PROGRESS, this.percent);
      });
      u.on('update-downloaded', (info) => {
        this.downloadedVersion = info.version ?? this.availableVersion;
        this.send(IPC.UPDATE_READY);
      });
      // Also fires for failed checks (offline); the UI only reacts once an update is known.
      // A failed download is retried by the next check, which must not report "downloading".
      u.on('error', () => {
        if (!this.downloadedVersion) this.availableVersion = null;
        // quitAndInstall could not start the installer: let the user try again.
        this.installing = false;
        this.send(IPC.UPDATE_FAILED);
      });
      void this.checkApp();
      setInterval(() => { void this.checkApp(); }, UPDATE_CHECK_INTERVAL_MS);
    }
    // Streamlink's own periodic check is UpdateChecker.start (main.ts), once it is resolved.
  }

  /**
   * The manual check: the app and streamlink, now. A check already running is shared, never
   * started twice. The download progress and "ready" keep coming from the usual pushes.
   */
  check(): Promise<UpdateCheckResult> {
    this.inFlight ??= Promise.all([this.checkApp(), this.checkStreamlink()])
      .then(([app, streamlink]) => ({ app, streamlink }))
      .finally(() => { this.inFlight = null; });
    return this.inFlight;
  }

  private checkStreamlink(): Promise<StreamlinkUpdateCheck> {
    return this.opts.checkStreamlink().catch((): StreamlinkUpdateCheck => 'failed');
  }

  private appInFlight: Promise<AppUpdateCheck> | null = null;

  /** The app's side of a check; the periodic check shares it too. Never rejects. */
  private checkApp(): Promise<AppUpdateCheck> {
    this.appInFlight ??= this.doCheckApp().finally(() => { this.appInFlight = null; });
    return this.appInFlight;
  }

  private async doCheckApp(): Promise<AppUpdateCheck> {
    const u = this.opts.updater;
    if (!u) return this.checkGithub();
    // Already downloaded or downloading: report that instead of checking again.
    if (this.downloadedVersion) return { state: 'ready', version: this.downloadedVersion };
    if (this.availableVersion) return { state: 'downloading', version: this.availableVersion, percent: this.percent };
    try {
      const result = await u.checkForUpdates();
      if (!result) return { state: 'failed' }; // updater inactive (not a packaged build)
      if (!result.isUpdateAvailable) return { state: 'upToDate' };
      return { state: 'downloading', version: result.updateInfo.version, percent: this.percent };
    } catch {
      return { state: 'failed' };
    }
  }

  /** Builds without the auto-updater: compare with the latest GitHub release. */
  private async checkGithub(): Promise<AppUpdateCheck> {
    const release = await fetchLatestRelease(`${OWNER}/${REPO}`);
    if (typeof release?.tag_name !== 'string') return { state: 'failed' };
    if (!isNewerVersion(release.tag_name, this.opts.currentVersion)) return { state: 'upToDate' };
    return { state: 'available', version: release.tag_name.replace(/^v/, ''), releaseUrl: release.html_url };
  }

  /**
   * "Restart to update": quits after a short beat (the UI shows "Installing update…" meanwhile)
   * through a normal quit, so the window bounds and the session are saved as on any quit, then
   * runs the installer and reopens the app. Does nothing when no update has downloaded.
   *
   * `quitAndInstall(false, true)` runs the installer visibly (`--updated --force-run`): from
   * the release built with assets/installer.nsh on, it shows only its progress window and needs
   * no clicks (no install-mode, folder or finish page when updating) and starts the app itself.
   */
  install(): boolean {
    const u = this.opts.updater;
    if (!u || !this.downloadedVersion) return false;
    if (this.installing) return true;
    this.installing = true;
    setTimeout(() => u.quitAndInstall(false, true), INSTALL_DELAY_MS);
    return true;
  }

  registerIpc(): void {
    ipcMain.handle(IPC.CHECK_FOR_UPDATES, () => this.check());
    ipcMain.handle(IPC.INSTALL_UPDATE, () => this.install());
  }
}
