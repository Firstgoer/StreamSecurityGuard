import { execFile, spawn } from 'child_process';
import * as https from 'https';
import * as fs from 'fs';
import * as path from 'path';
import { WebContents } from 'electron';
import { IPC } from '../shared/ipc-channels';

interface GithubRelease {
  assets: Array<{ name: string; browser_download_url: string }>;
}

export interface StreamlinkStatus {
  available: boolean;
  version?: string;
  checking?: boolean;
  downloading?: boolean;
  progress?: number;
  extracting?: boolean;
}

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

  constructor(userData: string, ui: WebContents) {
    this.cacheDir = path.join(userData, 'streamlink');
    this.ui = ui;
  }

  async resolve(): Promise<string> {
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
    const cachedBin = this.findExe(this.cacheDir);
    if (cachedBin && fs.existsSync(cachedBin)) {
      const cachedVersion = await this.tryBinary(cachedBin);
      if (cachedVersion) {
        this.streamlinkVersion = cachedVersion;
        this.push({ available: true, version: cachedVersion });
        return cachedBin;
      }
    }

    return this.downloadAndCache();
  }

  private push(status: StreamlinkStatus): void {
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

      fs.mkdirSync(this.cacheDir, { recursive: true });
      const zipPath = path.join(this.cacheDir, 'streamlink.zip');

      this.push({ available: false, downloading: true, progress: 0 });
      await this.downloadFile(asset.browser_download_url, zipPath, progress => {
        this.push({ available: false, downloading: true, progress });
      });

      this.push({ available: false, extracting: true, progress: 0 });
      await this.extractZip(zipPath, this.cacheDir, progress => {
        this.push({ available: false, extracting: true, progress });
      });
      try { fs.unlinkSync(zipPath); } catch { /* ignore */ }

      const exePath = this.findExe(this.cacheDir);
      if (!exePath) throw new Error('streamlink.exe not found after extraction');

      const version = await this.tryBinary(exePath);
      this.streamlinkVersion = version;
      this.push({ available: true, version: version ?? undefined });
      return exePath;
    } catch (err) {
      console.error('[streamlink-resolver] download failed:', err);
      this.push({ available: false });
      return 'streamlink';
    }
  }

  private fetchJson<T>(url: string): Promise<T> {
    return new Promise((resolve, reject) => {
      https.get(url, { headers: { 'User-Agent': 'StreamSecurityGuard' } }, res => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => {
          try { resolve(JSON.parse(Buffer.concat(chunks).toString())); }
          catch (e) { reject(e); }
        });
      }).on('error', reject);
    });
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
