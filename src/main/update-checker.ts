import { WebContents } from 'electron';
import { IPC } from '../shared/ipc-channels';
import type { AvailableUpdates, StreamlinkUpdateCheck } from '../shared/types';
import { isNewerVersion } from './version';
import { getJson } from './http';

/** How often the app and Streamlink look for updates (both checks use it). */
export const UPDATE_CHECK_INTERVAL_MS = 30 * 60 * 1000;

export interface GithubRelease { tag_name: string; html_url: string }

/**
 * The latest published release of `owner/repo` (drafts and pre-releases are not "latest"), or
 * null when offline, rate limited (HTTP >= 400) or the body is not JSON.
 */
export function fetchLatestRelease(repo: string): Promise<GithubRelease | null> {
  return getJson<GithubRelease>(
    `https://api.github.com/repos/${repo}/releases/latest`,
    { headers: { 'User-Agent': 'StreamSecurityGuard' } },
  ).catch(() => null);
}

export class UpdateChecker {
  private readonly getVersion: () => string | null;
  private readonly ui: WebContents;
  private readonly autoUpdate?: () => void;
  private inFlight: Promise<StreamlinkUpdateCheck> | null = null;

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
    void this.check();
    setInterval(() => { void this.check(); }, UPDATE_CHECK_INTERVAL_MS);
  }

  /**
   * Looks for a newer streamlink now. A check already running is shared (the manual "Check for
   * updates" and the periodic one never run twice at once). Never rejects: a failed check is
   * reported as `failed` and otherwise stays quiet.
   */
  check(): Promise<StreamlinkUpdateCheck> {
    this.inFlight ??= this.doCheck().finally(() => { this.inFlight = null; });
    return this.inFlight;
  }

  private async doCheck(): Promise<StreamlinkUpdateCheck> {
    const current = this.getVersion();
    if (!current) return 'unknown';
    const slRelease = await fetchLatestRelease('streamlink/streamlink');
    if (typeof slRelease?.tag_name !== 'string') return 'failed';
    if (!isNewerVersion(slRelease.tag_name, current)) return 'upToDate';
    if (this.autoUpdate) { this.autoUpdate(); return 'updating'; }
    try {
      const updates: AvailableUpdates = {
        streamlink: {
          latestVersion: slRelease.tag_name.replace(/^v/, ''),
          releaseUrl: slRelease.html_url,
        },
      };
      this.ui.send(IPC.UPDATE_AVAILABLE, updates);
    } catch { /* renderer closed */ }
    return 'available';
  }
}
