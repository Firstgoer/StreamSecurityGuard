import { WebContentsView, BrowserWindow, session, app } from 'electron';
import {installChromeWebStore, installExtension} from "electron-chrome-web-store";
import { registerExtensionShims } from './extension-shims';
import type { ChatUpdateArgs, SlotBounds } from '../shared/types';
import { isAllowedChatUrl, isTwitchLoginUrl, openExternalSafe } from './url-policy';
import { isUsableOnDisplays } from './window-bounds';

const CHAT_PARTITION = 'persist:chat';
const SEVEN_TV_EXT_ID = 'lppmekppnliemjclknbagdhoocikieoi';
/** Size of the popped-out chat window the first time (or when its saved place is off every display). */
export const POPOUT_DEFAULT_SIZE = { width: 380, height: 720 };
const TWITCH_LOGIN = /^[a-zA-Z0-9_]{1,25}$/;

/** Where the popped-out chat window was, and the displays it may come back on. */
export interface PopoutPlaces {
  load(): SlotBounds | null;
  save(bounds: SlotBounds): void;
  workAreas(): SlotBounds[];
}

export class ChatManager {
  private readonly win: BrowserWindow;
  private readonly uiShell: WebContentsView;
  private view: WebContentsView | null = null;
  private currentChannel: string | null = null;
  // Last value from setModalOpen. Kept even while there is no chat view, so a view created
  // later (e.g. a main stream picked while edit mode is on) does not cover the open modal.
  private modalOpen = false;
  // The popped-out chat window (one at most) and the channel it shows. It stays on that channel:
  // the panel follows the main stream, the pop-out is the user's "keep this chat" choice.
  private popout: BrowserWindow | null = null;
  private popoutChannel: string | null = null;
  private readonly places: PopoutPlaces | null;

  constructor(win: BrowserWindow, uiShell: WebContentsView, places: PopoutPlaces | null = null) {
    this.win = win;
    this.uiShell = uiShell;
    this.places = places;
  }

  /**
   * Open `channel`'s chat in its own window on the chat session (login and 7TV carry over), with
   * the panel's lockDown rules. An open pop-out is reused: switched to `channel` and focused.
   * Only ever called from the chat header's button: it never opens on its own.
   */
  popOut(channel: string): void {
    if (typeof channel !== 'string' || !TWITCH_LOGIN.test(channel)) return;
    if (this.popout && !this.popout.isDestroyed()) {
      if (channel !== this.popoutChannel) {
        this.popoutChannel = channel;
        void this.popout.webContents.loadURL(chatUrl(channel));
      }
      this.popout.focus();
      return;
    }
    const saved = this.places?.load() ?? null;
    const place = saved && isUsableOnDisplays(saved, this.places!.workAreas()) ? saved : POPOUT_DEFAULT_SIZE;
    const popout = new BrowserWindow({
      ...place,
      minWidth: 260,
      minHeight: 300,
      title: channel,
      backgroundColor: '#0d1117',
      autoHideMenuBar: true,
      webPreferences: { partition: CHAT_PARTITION, nodeIntegration: false, contextIsolation: true },
    });
    this.popout = popout;
    this.popoutChannel = channel;
    lockDown(popout.webContents);
    popout.on('close', () => {
      const b = popout.getNormalBounds();
      this.places?.save({ x: b.x, y: b.y, width: b.width, height: b.height });
    });
    popout.on('closed', () => {
      if (this.popout !== popout) return;
      this.popout = null;
      this.popoutChannel = null;
    });
    void popout.webContents.loadURL(chatUrl(channel));
  }

  /** Close the pop-out (the main window is closing: it must not keep the app running). */
  closePopout(): void {
    if (this.popout && !this.popout.isDestroyed()) this.popout.close();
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
      // Put chat just below uiShell so modals (settings, help, etc.) are visible. uiShell itself is
      // never moved: it may hold a pointer capture (the chat edge being dragged) that a move would end.
      this.win.contentView.removeChildView(this.view);
      const shellIdx = this.win.contentView.children.indexOf(this.uiShell);
      this.win.contentView.addChildView(this.view, Math.max(0, shellIdx));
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
