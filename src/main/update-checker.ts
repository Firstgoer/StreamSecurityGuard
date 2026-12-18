import * as https from 'https';
import { WebContents } from 'electron';
import { IPC } from '../shared/ipc-channels';
import { isNewerVersion } from './version';

export interface UpdateInfo {
  latestVersion: string;
  releaseUrl: string;
}

const CHECK_INTERVAL_MS = 4 * 60 * 60 * 1000;

export class UpdateChecker {
  private readonly getVersion: () => string | null;
  private readonly ui: WebContents;
  private readonly autoUpdate?: () => void;
  private timer: ReturnType<typeof setInterval> | null = null;

  /**
   * @param streamlinkVersion installed version, or a getter when it can change (background updates)
   * @param autoUpdate when the app manages the streamlink copy itself, called instead of showing
   *   the "update available" link, which only makes sense for a user-installed streamlink
   */
  constructor(streamlinkVersion: string | null | (() => string | null), ui: WebContents, autoUpdate?: () => void) {
    this.getVersion = typeof streamlinkVersion === 'function' ? streamlinkVersion : () => streamlinkVersion;
    this.ui = ui;
    this.autoUpdate = autoUpdate;
  }

  start(): void {
    this.check();
    this.timer = setInterval(() => this.check(), CHECK_INTERVAL_MS);
  }

  stop(): void {
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
  }

  private async check(): Promise<void> {
    const current = this.getVersion();
    if (!current) return;
    try {
      const slRelease = await this.fetchLatest('streamlink/streamlink');
      if (slRelease && isNewerVersion(slRelease.tag_name, current)) {
        if (this.autoUpdate) { this.autoUpdate(); return; }
        try {
          this.ui.send(IPC.UPDATE_AVAILABLE, {
            streamlink: {
              latestVersion: slRelease.tag_name.replace(/^v/, ''),
              releaseUrl: slRelease.html_url,
            },
          });
        } catch { /* renderer closed */ }
      }
    } catch {
      // Silent failure — network down or rate limited
    }
  }

  private fetchLatest(repo: string): Promise<{ tag_name: string; html_url: string } | null> {
    return new Promise(resolve => {
      https.get(
        `https://api.github.com/repos/${repo}/releases/latest`,
        { headers: { 'User-Agent': 'StreamSecurityGuard' } },
        res => {
          const chunks: Buffer[] = [];
          res.on('data', (c: Buffer) => chunks.push(c));
          res.on('end', () => {
            try {
              if (res.statusCode && res.statusCode >= 400) return resolve(null);
              resolve(JSON.parse(Buffer.concat(chunks).toString()));
            } catch { resolve(null); }
          });
        }
      ).on('error', () => resolve(null));
    });
  }
}
