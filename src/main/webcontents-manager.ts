import { WebContentsView, BrowserWindow } from 'electron';
import { SlotBounds } from '../shared/types';
import { IPC } from '../shared/ipc-channels';

declare const STREAM_VIEW_WEBPACK_ENTRY: string;
declare const STREAM_VIEW_PRELOAD_WEBPACK_ENTRY: string;

export class WebContentsManager {
  private views = new Map<number, WebContentsView>();
  private win: BrowserWindow;

  constructor(win: BrowserWindow) {
    this.win = win;
  }

  createView(slotIndex: number): WebContentsView {
    const view = new WebContentsView({
      webPreferences: {
        preload: STREAM_VIEW_PRELOAD_WEBPACK_ENTRY,
        nodeIntegration: false,
        contextIsolation: true,
      },
    });
    // Insert before the last child (UI shell is always last, highest z-order)
    const children = this.win.contentView.children;
    this.win.contentView.addChildView(view, Math.max(0, children.length - 1));
    view.webContents.loadURL(STREAM_VIEW_WEBPACK_ENTRY);
    this.views.set(slotIndex, view);
    return view;
  }

  destroyView(slotIndex: number): void {
    const view = this.views.get(slotIndex);
    if (!view) return;
    this.win.contentView.removeChildView(view);
    this.views.delete(slotIndex);
  }

  setBounds(slotIndex: number, bounds: SlotBounds): void {
    const view = this.views.get(slotIndex);
    if (!view) return;
    view.setBounds({
      x: Math.round(bounds.x),
      y: Math.round(bounds.y),
      width: Math.round(bounds.width),
      height: Math.round(bounds.height),
    });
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

  destroyAll(): void {
    for (const [idx] of [...this.views]) this.destroyView(idx);
  }
}
