import { WebContentsView, BrowserWindow, session } from 'electron';
import {installChromeWebStore, installExtension} from "electron-chrome-web-store";

const CHAT_PARTITION = 'persist:chat';
const SEVEN_TV_EXT_ID = 'ammjkodgmmoknidbanneddgankgfejfh';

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
  private view: WebContentsView | null = null;
  private currentChannel: string | null = null;

  constructor(win: BrowserWindow) {
    this.win = win;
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

  private async ensure7TV() {
    const chatSession = session.fromPartition(CHAT_PARTITION);
    await installChromeWebStore({
      session: chatSession
    });
    return installExtension(SEVEN_TV_EXT_ID, {
      session: chatSession
    });
  }
}

function chatUrl(channel: string): string {
  return `https://www.twitch.tv/popout/${channel.toLowerCase()}/chat?popout=`;
}
