import { execFile, spawn } from 'child_process';
import * as https from 'https';
import * as fs from 'fs';
import * as path from 'path';
import { WebContents } from 'electron';
import { IPC } from '../shared/ipc-channels';
import type { StreamlinkStatus } from '../shared/types';
import { isNewerVersion, normalizeVersion } from './version';
import { getJson } from './http';

interface GithubRelease {
  tag_name?: string;
  assets: Array<{ name: string; browser_download_url: string }>;
}

interface WindowsBuild {
  version: string;
  url: string;
}

// Points at the streamlink.exe in use, so a leftover older build folder is never picked by mistake.
const ACTIVE_FILE = 'active.json';

const EXTENDED_ENV = (() => {
  const isWin = process.platform === 'win32';
  const sep = isWin ? ';' : ':';
  const extra = isWin ? [] : ['/opt/homebrew/bin', '/usr/local/bin'];
  return {
    ...process.env,
    PATH: [process.env.PATH, ...extra].filter(Boolean).join(sep),
  };
})();

export class StreamlinkResolver {
  private readonly cacheDir: string;
  private readonly ui: WebContents;
  public streamlinkVersion: string | null = null;
  /** The last status pushed to the UI (null before the first), for the UI to pull on load. */
  public status: StreamlinkStatus | null = null;
  // True when the binary is the copy this app downloaded (Windows), so the app may replace it.
  // A streamlink the user installed themselves (on PATH) is never touched.
  private managed = false;
  private updateInFlight: Promise<string | null> | null = null;
  private resolveInFlight: Promise<string> | null = null;

  constructor(userData: string, ui: WebContents) {
    this.cacheDir = path.join(userData, 'streamlink');
    this.ui = ui;
  }

  /**
   * Finds streamlink (on PATH, else on Windows the app's own copy, downloaded if needed) and
   * pushes its status. Run at launch and again by "Check again" in the missing-streamlink banner;
   * a call while one is running shares it.
   */
  resolve(): Promise<string> {
    this.resolveInFlight ??= this.doResolve().finally(() => { this.resolveInFlight = null; });
    return this.resolveInFlight;
  }

  private async doResolve(): Promise<string> {
    this.push({ available: false, checking: true });
    const version = await this.tryBinary('streamlink');
    if (version) {
      this.streamlinkVersion = version;
      this.push({ available: true, version });
      return 'streamlink';
    }

    if (process.platform !== 'win32') {
      this.push({ available: false });
      return 'streamlink';
    }

    // Windows: check cached binary first
    const cachedBin = this.readActive() ?? this.findExe(this.cacheDir);
    if (cachedBin && fs.existsSync(cachedBin)) {
      const cachedVersion = await this.tryBinary(cachedBin);
      if (cachedVersion) {
        this.streamlinkVersion = cachedVersion;
        this.managed = true;
        this.removeOtherBuilds(cachedBin);
        this.push({ available: true, version: cachedVersion });
        return cachedBin;
      }
    }

    return this.downloadAndCache();
  }

  isManaged(): boolean {
    return this.managed;
  }

  /**
   * Replaces the app-managed streamlink with the latest Windows build, in the background.
   * Resolves to the new binary path, or null when there is nothing newer, the copy is not
   * managed by the app, or the update failed (the current copy then stays in use).
   */
  update(): Promise<string | null> {
    if (!this.managed) return Promise.resolve(null);
    this.updateInFlight ??= this.doUpdate().finally(() => { this.updateInFlight = null; });
    return this.updateInFlight;
  }

  private async doUpdate(): Promise<string | null> {
    const current = this.streamlinkVersion;
    try {
      const build = await this.fetchLatestBuild();
      // The streamlink release can be out before its Windows build: only act on the build.
      if (!current || !isNewerVersion(build.version, current)) return null;

      const push = (progress: number) => this.push({ available: true, version: current, updating: true, progress });
      push(0);
      const { exe, version } = await this.installBuild(build, (phase, p) =>
        push(phase === 'download' ? Math.round(p * 0.9) : 90 + Math.round(p * 0.1)));
      this.streamlinkVersion = version;
      this.push({ available: true, version });
      return exe;
    } catch (err) {
      console.error('[streamlink-resolver] update failed:', err);
      this.push({ available: true, version: current ?? undefined });
      return null;
    }
  }

  private push(status: StreamlinkStatus): void {
    this.status = status;
    try { this.ui.send(IPC.STREAMLINK_STATUS, status); } catch { /* renderer may not be ready */ }
  }

  private tryBinary(bin: string): Promise<string | null> {
    return new Promise(resolve => {
      execFile(bin, ['--version'], { timeout: 8000, env: EXTENDED_ENV }, (err, stdout) => {
        if (err) return resolve(null);
        const match = stdout.trim().match(/streamlink\s+([\d.]+)/i);
        resolve(match ? match[1] : (stdout.trim().split('\n')[0].trim() || 'unknown'));
      });
    });
  }

  private async downloadAndCache(): Promise<string> {
    try {
      const build = await this.fetchLatestBuild();
      const { exe, version } = await this.installBuild(build, (phase, progress) =>
        this.push(phase === 'download'
          ? { available: false, downloading: true, progress }
          : { available: false, extracting: true, progress }));
      this.streamlinkVersion = version;
      this.managed = true;
      this.push({ available: true, version });
      return exe;
    } catch (err) {
      console.error('[streamlink-resolver] download failed:', err);
      this.push({ available: false });
      return 'streamlink';
    }
  }

  private async fetchLatestBuild(): Promise<WindowsBuild> {
    const release = await this.fetchJson<GithubRelease>('https://api.github.com/repos/streamlink/windows-builds/releases/latest');
    const assets = release.assets ?? [];
    const asset =
      assets.find(a => /streamlink-.*windows.*x86_64.*\.zip$/i.test(a.name)) ??
      assets.find(a => /streamlink-.*x86_64.*\.zip$/i.test(a.name)) ??
      assets.find(a => /streamlink-.*windows.*\.zip$/i.test(a.name)) ??
      assets.find(a => /streamlink-.*\.zip$/i.test(a.name) && !a.name.toLowerCase().includes('source'));

    if (!asset) {
      console.error('[streamlink-resolver] available assets:', assets.map(a => a.name));
      throw new Error('No Windows zip asset found in release');
    }
    return { version: normalizeVersion(release.tag_name ?? ''), url: asset.browser_download_url };
  }

  /**
   * Downloads and unpacks a build into its own new folder, checks that it runs, then makes it
   * the active copy and removes the others. The current copy is untouched until the new one works.
   */
  private async installBuild(
    build: WindowsBuild,
    onProgress: (phase: 'download' | 'extract', progress: number) => void,
  ): Promise<{ exe: string; version: string }> {
    // A fresh folder each time: an older build may still be locked by a running streamlink.exe.
    const dir = path.join(this.cacheDir, `build-${Date.now()}`);
    fs.mkdirSync(dir, { recursive: true });
    const zipPath = path.join(dir, 'streamlink.zip');

    onProgress('download', 0);
    await this.downloadFile(build.url, zipPath, p => onProgress('download', p));

    onProgress('extract', 0);
    await this.extractZip(zipPath, dir, p => onProgress('extract', p));
    try { fs.unlinkSync(zipPath); } catch { /* ignore */ }

    const exe = this.findExe(dir);
    if (!exe) throw new Error('streamlink.exe not found after extraction');
    const version = await this.tryBinary(exe);
    if (!version) throw new Error('downloaded streamlink.exe does not run');

    fs.writeFileSync(path.join(this.cacheDir, ACTIVE_FILE), JSON.stringify({ exe }));
    this.removeOtherBuilds(exe);
    return { exe, version };
  }

  private readActive(): string | null {
    try {
      const { exe } = JSON.parse(fs.readFileSync(path.join(this.cacheDir, ACTIVE_FILE), 'utf8'));
      return typeof exe === 'string' ? exe : null;
    } catch {
      return null;
    }
  }

  /**
   * Best effort: anything still locked is retried on the next start. While the active copy is
   * a pre-1.1.1 download (unpacked straight into the cache folder, layout unknown), only
   * `build-*` leftovers are removed; once a `build-*` copy is active, everything else goes.
   */
  private removeOtherBuilds(activeExe: string): void {
    const keep = path.relative(this.cacheDir, activeExe).split(/[\\/]/)[0];
    const activeIsBuild = /^build-\d+$/.test(keep);
    try {
      for (const name of fs.readdirSync(this.cacheDir)) {
        if (name === keep || name === ACTIVE_FILE) continue;
        if (!activeIsBuild && !/^build-\d+$/.test(name)) continue;
        try { fs.rmSync(path.join(this.cacheDir, name), { recursive: true, force: true }); } catch { /* in use */ }
      }
    } catch { /* cache dir unreadable */ }
  }

  private fetchJson<T>(url: string): Promise<T> {
    return getJson<T>(url, { headers: { 'User-Agent': 'StreamSecurityGuard' } });
  }

  private downloadFile(url: string, dest: string, onProgress: (p: number) => void): Promise<void> {
    return new Promise((resolve, reject) => {
      const follow = (u: string) => {
        https.get(u, { headers: { 'User-Agent': 'StreamSecurityGuard' } }, res => {
          if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
            return follow(res.headers.location);
          }
          const total = parseInt(res.headers['content-length'] ?? '0', 10);
          let received = 0;
          const out = fs.createWriteStream(dest);
          res.on('data', (chunk: Buffer) => {
            received += chunk.length;
            if (total > 0) onProgress(Math.round((received / total) * 100));
            out.write(chunk);
          });
          res.on('end', () => out.end(resolve));
          res.on('error', reject);
        }).on('error', reject);
      };
      follow(url);
    });
  }

  private extractZip(zipPath: string, destDir: string, onProgress: (p: number) => void): Promise<void> {
    return new Promise((resolve, reject) => {
      const zp = zipPath.replace(/'/g, "''");
      const dd = destDir.replace(/'/g, "''");
      const ps = spawn('powershell.exe', [
        '-NoProfile', '-Command',
        `Add-Type -Assembly System.IO.Compression.FileSystem;` +
        `$z=[System.IO.Compression.ZipFile]::OpenRead('${zp}');` +
        `$n=$z.Entries.Count;$i=0;` +
        `foreach($e in $z.Entries){` +
          `$d=[System.IO.Path]::Combine('${dd}',$e.FullName);` +
          `$p=[System.IO.Path]::GetDirectoryName($d);` +
          `if(!(Test-Path $p)){New-Item -ItemType Directory -Path $p -Force|Out-Null}` +
          `if($e.Name -ne ''){[System.IO.Compression.ZipFileExtensions]::ExtractToFile($e,$d,$true)}` +
          `$i++;Write-Output "$i/$n"` +
        `};$z.Dispose()`
      ]);
      ps.stdout.on('data', (chunk: Buffer) => {
        for (const line of chunk.toString().split('\n')) {
          const m = line.trim().match(/^(\d+)\/(\d+)$/);
          if (m) onProgress(Math.round(parseInt(m[1]) / parseInt(m[2]) * 100));
        }
      });
      ps.on('close', code => { if (code !== 0) reject(new Error(`powershell exit ${code}`)); else resolve(); });
      ps.on('error', reject);
    });
  }

  private findExe(dir: string): string | null {
    const queue = [dir];
    while (queue.length > 0) {
      const current = queue.shift();
      if (current === undefined) break;
      try {
        for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
          const full = path.join(current, entry.name);
          if (entry.isDirectory()) { queue.push(full); continue; }
          if (entry.name.toLowerCase() === 'streamlink.exe') return full;
        }
      } catch { /* ignore unreadable dirs */ }
    }
    return null;
  }
}
