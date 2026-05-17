import * as https from 'https';
import { WebContents } from 'electron';
import { IPC } from '../shared/ipc-channels';

export interface UpdateInfo {
  latestVersion: string;
  releaseUrl: string;
}

const CHECK_INTERVAL_MS = 4 * 60 * 60 * 1000;
const APP_MANIFEST_URL = 'https://gist.githubusercontent.com/Firstgoer/7bddf4f9939ce5880dcd4c654756fa4a/raw/latest.json';

export class UpdateChecker {
  private readonly appVersion: string;
  private readonly streamlinkVersion: string | null;
  private readonly ui: WebContents;
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(appVersion: string, streamlinkVersion: string | null, ui: WebContents) {
    this.appVersion = appVersion;
    this.streamlinkVersion = streamlinkVersion;
    this.ui = ui;
  }

  start(): void {
    this.check();
    this.timer = setInterval(() => this.check(), CHECK_INTERVAL_MS);
  }

  stop(): void {
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
  }

  private async check(): Promise<void> {
    try {
      const [appManifest, slRelease] = await Promise.all([
        this.fetchAppManifest(),
        this.fetchLatest('streamlink/streamlink'),
      ]);

      const result: { app?: UpdateInfo; streamlink?: UpdateInfo } = {};

      if (appManifest && this.isNewer(appManifest.version, this.appVersion)) {
        result.app = {
          latestVersion: appManifest.version,
          releaseUrl: appManifest.url,
        };
      }
      if (slRelease && this.streamlinkVersion && this.isNewer(slRelease.tag_name, this.streamlinkVersion)) {
        result.streamlink = {
          latestVersion: slRelease.tag_name.replace(/^v/, ''),
          releaseUrl: slRelease.html_url,
        };
      }

      if (result.app || result.streamlink) {
        try { this.ui.send(IPC.UPDATE_AVAILABLE, result); } catch { /* renderer closed */ }
      }
    } catch {
      // Silent failure — network down or rate limited
    }
  }

  private fetchAppManifest(): Promise<{ version: string; url: string } | null> {
    return new Promise(resolve => {
      https.get(APP_MANIFEST_URL, { headers: { 'User-Agent': 'StreamSecurityGuard' } }, res => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => {
          try {
            if (res.statusCode && res.statusCode >= 400) return resolve(null);
            resolve(JSON.parse(Buffer.concat(chunks).toString()));
          } catch { resolve(null); }
        });
      }).on('error', () => resolve(null));
    });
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

  private isNewer(tagName: string, currentVersion: string): boolean {
    const parse = (v: string) => v.replace(/^v/, '').split('.').map(Number);
    const latest = parse(tagName);
    const current = parse(currentVersion);
    for (let i = 0; i < Math.max(latest.length, current.length); i++) {
      const l = latest[i] ?? 0;
      const c = current[i] ?? 0;
      if (l > c) return true;
      if (l < c) return false;
    }
    return false;
  }
}
