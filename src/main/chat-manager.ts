import { WebContentsView, BrowserWindow, session } from 'electron';
import { execFile } from 'child_process';
import * as https from 'https';
import * as fs from 'fs';
import * as path from 'path';

const CHAT_PARTITION = 'persist:chat';

export interface ChatUpdateArgs {
  open: boolean;
  channel: string | null;
  x: number;
  y: number;
  width: number;
  height: number;
}

export class ChatManager {
  private readonly win: BrowserWindow;
  private readonly extensionDir: string;
  private view: WebContentsView | null = null;
  private currentChannel: string | null = null;

  constructor(win: BrowserWindow, userData: string) {
    this.win = win;
    this.extensionDir = path.join(userData, 'extensions', '7tv');
  }

  async init(): Promise<void> {
    try {
      await this.ensure7TV();
    } catch (err) {
      console.warn('[chat] 7TV init failed:', err);
    }
  }

  update(args: ChatUpdateArgs): void {
    if (!args.open || !args.channel) {
      this.close();
      return;
    }
    const bounds = { x: Math.round(args.x), y: Math.round(args.y), width: Math.round(args.width), height: Math.round(args.height) };
    if (this.view) {
      this.view.setBounds(bounds);
      if (args.channel !== this.currentChannel) {
        this.currentChannel = args.channel;
        this.view.webContents.loadURL(chatUrl(args.channel));
      }
      return;
    }
    this.view = new WebContentsView({
      webPreferences: {
        partition: CHAT_PARTITION,
        nodeIntegration: false,
        contextIsolation: true,
      },
    });
    this.view.setBackgroundColor('#0d1117');
    // Add above all other views (last child = highest z-order)
    this.win.contentView.addChildView(this.view);
    this.view.setBounds(bounds);
    this.currentChannel = args.channel;
    this.view.webContents.loadURL(chatUrl(args.channel));
  }

  private close(): void {
    if (!this.view) return;
    this.win.contentView.removeChildView(this.view);
    this.view = null;
    this.currentChannel = null;
  }

  private async ensure7TV(): Promise<void> {
    const extRoot = this.findExtensionRoot(this.extensionDir);
    if (extRoot) {
      await this.loadExtension(extRoot);
      return;
    }
    await this.download7TV();
    const root = this.findExtensionRoot(this.extensionDir);
    if (root) await this.loadExtension(root);
  }

  private async loadExtension(extPath: string): Promise<void> {
    try {
      const chatSession = session.fromPartition(CHAT_PARTITION);
      await chatSession.loadExtension(extPath, { allowFileAccess: true });
      console.log('[chat] 7TV extension loaded from', extPath);
    } catch (err) {
      console.warn('[chat] Failed to load 7TV extension:', err);
    }
  }

  private findExtensionRoot(dir: string): string | null {
    if (!fs.existsSync(dir)) return null;
    if (fs.existsSync(path.join(dir, 'manifest.json'))) return dir;
    // Check one level deep (zip might extract into a subdirectory)
    try {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        const sub = path.join(dir, entry.name);
        if (fs.existsSync(path.join(sub, 'manifest.json'))) return sub;
      }
    } catch { /* ignore */ }
    return null;
  }

  private async download7TV(): Promise<void> {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const release: any = await this.fetchJson('https://api.github.com/repos/SevenTV/Extension/releases/latest');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const assets: Array<{ name: string; browser_download_url: string }> = release.assets ?? [];
    const asset =
      assets.find(a => /chrome.*\.zip$/i.test(a.name)) ??
      assets.find(a => /7tv.*\.zip$/i.test(a.name)) ??
      assets.find(a => a.name.endsWith('.zip'));

    if (!asset) throw new Error('No zip asset found in 7TV release');

    fs.mkdirSync(this.extensionDir, { recursive: true });
    const zipPath = path.join(this.extensionDir, '7tv.zip');
    await this.downloadFile(asset.browser_download_url, zipPath);
    await this.extractZip(zipPath, this.extensionDir);
    try { fs.unlinkSync(zipPath); } catch { /* ignore */ }
    console.log('[chat] 7TV extension downloaded and extracted');
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private fetchJson(url: string): Promise<any> {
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

  private downloadFile(url: string, dest: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const follow = (u: string) => {
        https.get(u, { headers: { 'User-Agent': 'StreamSecurityGuard' } }, res => {
          if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
            return follow(res.headers.location);
          }
          const out = fs.createWriteStream(dest);
          res.on('data', (c: Buffer) => out.write(c));
          res.on('end', () => out.end(resolve));
          res.on('error', reject);
        }).on('error', reject);
      };
      follow(url);
    });
  }

  private extractZip(zipPath: string, destDir: string): Promise<void> {
    return new Promise((resolve, reject) => {
      if (process.platform === 'win32') {
        execFile(
          'powershell.exe',
          ['-NoProfile', '-Command', `Expand-Archive -Path "${zipPath}" -DestinationPath "${destDir}" -Force`],
          { timeout: 60000 },
          err => { if (err) reject(err); else resolve(); }
        );
      } else {
        execFile('unzip', ['-o', zipPath, '-d', destDir], { timeout: 60000 }, err => {
          if (err) reject(err); else resolve();
        });
      }
    });
  }
}

function chatUrl(channel: string): string {
  return `https://www.twitch.tv/popout/${channel.toLowerCase()}/chat?popout=`;
}
