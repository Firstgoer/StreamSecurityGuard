import { WebContents } from 'electron';
import { IPC } from '../shared/ipc-channels';
import type { AvailableUpdates } from '../shared/types';
import { isNewerVersion } from './version';
import { getJson } from './http';

/** How often the app and Streamlink look for updates (both checks use it). */
export const UPDATE_CHECK_INTERVAL_MS = 30 * 60 * 1000;

export class UpdateChecker {
  private readonly getVersion: () => string | null;
  private readonly ui: WebContents;
  private readonly autoUpdate?: () => void;

  /**
   * @param getVersion returns the installed streamlink version (it can change after background updates)
   * @param autoUpdate when the app manages the streamlink copy itself, called instead of showing
   *   the "update available" link, which only makes sense for a user-installed streamlink
   */
  constructor(getVersion: () => string | null, ui: WebContents, autoUpdate?: () => void) {
    this.getVersion = getVersion;
    this.ui = ui;
    this.autoUpdate = autoUpdate;
  }

  start(): void {
    this.check();
    setInterval(() => this.check(), UPDATE_CHECK_INTERVAL_MS);
  }

  private async check(): Promise<void> {
    const current = this.getVersion();
    if (!current) return;
    try {
      const slRelease = await this.fetchLatest('streamlink/streamlink');
      if (slRelease && isNewerVersion(slRelease.tag_name, current)) {
        if (this.autoUpdate) { this.autoUpdate(); return; }
        try {
          const updates: AvailableUpdates = {
            streamlink: {
              latestVersion: slRelease.tag_name.replace(/^v/, ''),
              releaseUrl: slRelease.html_url,
            },
          };
          this.ui.send(IPC.UPDATE_AVAILABLE, updates);
        } catch { /* renderer closed */ }
      }
    } catch {
      // Silent failure — network down or rate limited
    }
  }

  /** The latest release, or null when offline, rate limited (HTTP >= 400) or the body is not JSON. */
  private fetchLatest(repo: string): Promise<{ tag_name: string; html_url: string } | null> {
    return getJson<{ tag_name: string; html_url: string }>(
      `https://api.github.com/repos/${repo}/releases/latest`,
      { headers: { 'User-Agent': 'StreamSecurityGuard' } },
    ).catch(() => null);
  }
}
