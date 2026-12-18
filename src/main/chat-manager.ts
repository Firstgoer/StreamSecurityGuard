import { WebContentsView, BrowserWindow, session, app } from 'electron';
import {installChromeWebStore, installExtension} from "electron-chrome-web-store";
import { registerExtensionShims } from './extension-shims';
import { isAllowedChatUrl, isTwitchLoginUrl, openExternalSafe } from './url-policy';

const CHAT_PARTITION = 'persist:chat';
const SEVEN_TV_EXT_ID = 'lppmekppnliemjclknbagdhoocikieoi';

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
  private readonly uiShell: WebContentsView;
  private view: WebContentsView | null = null;
  private currentChannel: string | null = null;
  // Last value from setModalOpen. Kept even while there is no chat view, so a view created
  // later (e.g. a main stream picked while edit mode is on) does not cover the open modal.
  private modalOpen = false;

  constructor(win: BrowserWindow, uiShell: WebContentsView) {
    this.win = win;
    this.uiShell = uiShell;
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
    lockDown(this.view.webContents);
    // Add above all views including uiShell so chat is clickable by default.
    this.win.contentView.addChildView(this.view);
    // If a modal is open, uiShell must stay on top of the new view.
    if (this.modalOpen) this.applyZOrder();
    this.view.setBounds(bounds);
    this.currentChannel = args.channel;
    this.view.webContents.loadURL(chatUrl(args.channel));
  }

  setModalOpen(open: boolean): void {
    this.modalOpen = open;
    this.applyZOrder();
  }

  private applyZOrder(): void {
    if (!this.view) return;
    if (this.modalOpen) {
      // Raise uiShell above chat so modals (settings, help, etc.) are visible
      this.win.contentView.removeChildView(this.uiShell);
      this.win.contentView.addChildView(this.uiShell);
    } else {
      // Raise chat above uiShell so it receives mouse events again
      this.win.contentView.removeChildView(this.view);
      this.win.contentView.addChildView(this.view);
    }
  }

  private close(): void {
    if (!this.view) return;
    if (!this.win.isDestroyed()) this.win.contentView.removeChildView(this.view);
    // Detaching alone keeps the renderer process alive; close it to free it.
    if (!this.view.webContents.isDestroyed()) this.view.webContents.close();
    this.view = null;
    this.currentChannel = null;
  }

  private async ensure7TV() {
    const chatSession = session.fromPartition(CHAT_PARTITION);
    // Must be registered before installChromeWebStore loads the extension's service worker.
    registerExtensionShims(chatSession, app.getPath('userData'));
    await installChromeWebStore({
      session: chatSession
    });
    return installExtension(SEVEN_TV_EXT_ID, {
      session: chatSession
    });
  }
}

const LOGIN_WINDOW: Electron.BrowserWindowConstructorOptions = {
  width: 500,
  height: 750,
  autoHideMenuBar: true,
  webPreferences: { partition: CHAT_PARTITION, nodeIntegration: false, contextIsolation: true, sandbox: true },
};

/**
 * Keep a chat-session page on Twitch: links to other sites (and any popup but Twitch's login)
 * open in the default browser over https instead of in a bare window that shares the logged-in
 * chat session. Login popups get the same rules.
 */
export function lockDown(wc: Electron.WebContents): void {
  wc.setWindowOpenHandler(({ url }) => {
    if (isTwitchLoginUrl(url)) return { action: 'allow', overrideBrowserWindowOptions: LOGIN_WINDOW };
    void openExternalSafe(url);
    return { action: 'deny' };
  });
  wc.on('will-navigate', (event, url) => {
    if (isAllowedChatUrl(url)) return;
    event.preventDefault();
    void openExternalSafe(url);
  });
  wc.on('did-create-window', (child) => lockDown(child.webContents));
}

function chatUrl(channel: string): string {
  return `https://www.twitch.tv/popout/${channel.toLowerCase()}/chat?popout=`;
}
