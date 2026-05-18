import { WebContentsView, BrowserWindow } from 'electron';
import { SlotBounds } from '../shared/types';
import { IPC } from '../shared/ipc-channels';

declare const STREAM_VIEW_WEBPACK_ENTRY: string;
declare const STREAM_VIEW_PRELOAD_WEBPACK_ENTRY: string;

export class WebContentsManager {
  private views = new Map<number, WebContentsView>();
  private knownBounds = new Map<number, { x: number; y: number; width: number; height: number }>();
  private win: BrowserWindow;
  private uiShell: WebContentsView;

  constructor(win: BrowserWindow, uiShell: WebContentsView) {
    this.win = win;
    this.uiShell = uiShell;
  }

  createView(slotIndex: number): WebContentsView {
    const view = new WebContentsView({
      webPreferences: {
        preload: STREAM_VIEW_PRELOAD_WEBPACK_ENTRY,
        nodeIntegration: false,
        contextIsolation: true,
        webSecurity: true,
      },
    });
    // Insert before the last child (UI shell is always last, highest z-order)
    const children = this.win.contentView.children;
    this.win.contentView.addChildView(view, Math.max(0, children.length - 1));
    view.setBackgroundColor('#000000');
    const known = this.knownBounds.get(slotIndex);
    if (known) view.setBounds(known);
    view.webContents.on('console-message', (e) => {
      if (e.message.startsWith('[player]')) console.log(`[slot:${slotIndex}]`, e.message);
    });
    // Stream views must never hold keyboard focus — redirect it to the UI shell.
    view.webContents.on('focus', () => { this.uiShell.webContents.focus(); });
    view.webContents.loadURL(STREAM_VIEW_WEBPACK_ENTRY);
    this.uiShell.webContents.focus();
    this.views.set(slotIndex, view);
    return view;
  }

  destroyView(slotIndex: number): void {
    const view = this.views.get(slotIndex);
    if (!view) return;
    if (!this.win.isDestroyed()) {
      this.win.contentView.removeChildView(view);
    }
    this.views.delete(slotIndex);
  }

  setBounds(slotIndex: number, bounds: SlotBounds): void {
    const b = {
      x: Math.round(bounds.x),
      y: Math.round(bounds.y),
      width: Math.round(bounds.width),
      height: Math.round(bounds.height),
    };
    this.knownBounds.set(slotIndex, b);
    const view = this.views.get(slotIndex);
    if (!view) return;
    view.setBounds(b);
  }

  updateAllBounds(boundsMap: Record<number, SlotBounds>): void {
    for (const [idx, bounds] of Object.entries(boundsMap)) {
      this.setBounds(Number(idx), bounds);
    }
  }

  sendToView(slotIndex: number, channel: string, ...args: unknown[]): void {
    const view = this.views.get(slotIndex);
    if (view && !view.webContents.isDestroyed()) {
      view.webContents.send(channel, ...args);
    }
  }

  pauseAll(): void {
    for (const [idx] of this.views) this.sendToView(idx, IPC.PLAYER_PAUSE);
  }

  resumeAll(): void {
    for (const [idx] of this.views) this.sendToView(idx, IPC.PLAYER_RESUME);
  }

  getView(slotIndex: number): WebContentsView | undefined {
    return this.views.get(slotIndex);
  }

  getSlotByWebContentsId(id: number): number | null {
    for (const [idx, view] of this.views) {
      if (view.webContents.id === id) return idx;
    }
    return null;
  }

  magnify(slotIndex: number, bounds: { x: number; y: number; width: number; height: number }): void {
    const view = this.views.get(slotIndex);
    if (!view) return;
    // Move view to highest z-order among stream views (just before uiShell).
    this.win.contentView.removeChildView(view);
    const count = this.win.contentView.children.length;
    this.win.contentView.addChildView(view, Math.max(0, count - 1));
    view.setBounds(bounds);
  }

  demagnify(slotIndex: number): void {
    const view = this.views.get(slotIndex);
    if (!view) return;
    const known = this.knownBounds.get(slotIndex);
    if (known) view.setBounds(known);
  }

  destroyAll(): void {
    for (const [idx] of [...this.views]) this.destroyView(idx);
  }
}
