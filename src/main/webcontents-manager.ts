import { WebContentsView, BrowserWindow } from 'electron';
import { SlotBounds } from '../shared/types';
import { IPC } from '../shared/ipc-channels';

declare const STREAM_VIEW_WEBPACK_ENTRY: string;
declare const STREAM_VIEW_PRELOAD_WEBPACK_ENTRY: string;

export class WebContentsManager {
  private views = new Map<number, WebContentsView>();
  private knownBounds = new Map<number, SlotBounds>();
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
    this.placeBelowUiShell(view);
    view.setBackgroundColor('#000000');
    const known = this.knownBounds.get(slotIndex);
    if (known) view.setBounds(known);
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
    // Detaching alone keeps the renderer process alive; close it to free it.
    if (!view.webContents.isDestroyed()) view.webContents.close();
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

  /**
   * Move the views of slots `a` and `b` into each other's place (edit mode reorder). The views
   * and their players keep running; each just takes the other slot's known bounds.
   * Bounds belong to the position, so `knownBounds` stays as it is.
   */
  swapViews(a: number, b: number): void {
    const va = this.views.get(a);
    const vb = this.views.get(b);
    this.views.delete(a);
    this.views.delete(b);
    if (vb) this.views.set(a, vb);
    if (va) this.views.set(b, va);
    for (const idx of [a, b]) {
      const view = this.views.get(idx);
      const known = this.knownBounds.get(idx);
      if (view && known) view.setBounds(known);
    }
  }

  sendToView(slotIndex: number, channel: string, ...args: unknown[]): void {
    const view = this.views.get(slotIndex);
    if (view && !view.webContents.isDestroyed()) {
      view.webContents.send(channel, ...args);
    }
  }

  /** Sends to every slot's view. */
  sendToAll(channel: string, ...args: unknown[]): void {
    for (const [idx] of this.views) this.sendToView(idx, channel, ...args);
  }

  pauseAll(): void {
    for (const [idx] of this.views) this.sendToView(idx, IPC.PLAYER_PAUSE);
  }

  /** Resumes every view except `skip` (slots the user paused themselves stay paused). */
  resumeAll(skip: ReadonlySet<number> = new Set()): void {
    for (const [idx] of this.views) {
      if (!skip.has(idx)) this.sendToView(idx, IPC.PLAYER_RESUME);
    }
  }

  getSlotByWebContentsId(id: number): number | null {
    for (const [idx, view] of this.views) {
      if (view.webContents.id === id) return idx;
    }
    return null;
  }

  magnify(slotIndex: number, bounds: SlotBounds): void {
    const view = this.views.get(slotIndex);
    if (!view) return;
    // Move view to highest z-order among stream views (just before uiShell).
    this.win.contentView.removeChildView(view);
    this.placeBelowUiShell(view);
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

  /**
   * Insert `view` just before the uiShell, so streams always stay below it regardless
   * of what other views (chat) may have been added above uiShell.
   */
  private placeBelowUiShell(view: WebContentsView): void {
    const uiShellIdx = this.win.contentView.children.indexOf(this.uiShell);
    this.win.contentView.addChildView(view, Math.max(0, uiShellIdx));
  }
}
