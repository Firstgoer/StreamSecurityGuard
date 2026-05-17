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
      const [localVersion, remoteVersion] = await Promise.all([
        Promise.resolve(this.getLocalVersion(extRoot)),
        this.fetchRemoteVersion(),
      ]);

      if (remoteVersion === null || localVersion === remoteVersion) {
        await this.loadExtension(extRoot);
        return;
      }

      console.log(`[chat] 7TV update: local=${localVersion ?? 'unknown'} remote=${remoteVersion} — redownloading`);
      fs.rmSync(this.extensionDir, { recursive: true, force: true });
    }

    await this.download7TV();
    const root = this.findExtensionRoot(this.extensionDir);
    if (root) await this.loadExtension(root);
  }

  private getLocalVersion(extRoot: string): string | null {
    try {
      const pkg = JSON.parse(fs.readFileSync(path.join(extRoot, 'package.json'), 'utf8'));
      return typeof pkg.version === 'string' ? pkg.version : null;
    } catch {
      return null;
    }
  }

  private fetchRemoteVersion(): Promise<string | null> {
    return new Promise(resolve => {
      https.get(
        'https://raw.githubusercontent.com/SevenTV/Extension/master/package.json',
        { headers: { 'User-Agent': 'StreamSecurityGuard' } },
        res => {
          const chunks: Buffer[] = [];
          res.on('data', (c: Buffer) => chunks.push(c));
          res.on('end', () => {
            try {
              if (res.statusCode && res.statusCode >= 400) return resolve(null);
              const pkg = JSON.parse(Buffer.concat(chunks).toString());
              resolve(typeof pkg.version === 'string' ? pkg.version : null);
            } catch { resolve(null); }
          });
        }
      ).on('error', () => resolve(null));
    });
  }

  private async loadExtension(extPath: string): Promise<void> {
    try {
      const chatSession = session.fromPartition(CHAT_PARTITION);
      await chatSession.extensions.loadExtension(extPath, { allowFileAccess: true });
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
    fs.mkdirSync(this.extensionDir, { recursive: true });
    const zipPath = path.join(this.extensionDir, '7tv.zip');
    await this.downloadFile("https://codeload.github.com/SevenTV/Extension/zip/refs/heads/master", zipPath);
    await this.extractZip(zipPath, this.extensionDir);
    try { fs.unlinkSync(zipPath); } catch { /* ignore */ }
    console.log('[chat] 7TV extension downloaded and extracted');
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
