import { WebContentsManager } from '../../src/main/webcontents-manager';
import { WebContentsView, BrowserWindow } from 'electron';
import { IPC } from '../../src/shared/ipc-channels';

(global as any).STREAM_VIEW_WEBPACK_ENTRY = 'stream://view';
(global as any).STREAM_VIEW_PRELOAD_WEBPACK_ENTRY = 'stream://preload';

let nextId = 10;

function fakeView(): WebContentsView {
  const id = nextId++;
  return {
    webContents: {
      id,
      isDestroyed: jest.fn().mockReturnValue(false),
      send: jest.fn(),
      on: jest.fn(),
      focus: jest.fn(),
      loadURL: jest.fn(),
      close: jest.fn(),
    },
    setBackgroundColor: jest.fn(),
    setBounds: jest.fn(),
  } as unknown as WebContentsView;
}

function fakeWindow(shell: WebContentsView): { win: BrowserWindow; children: WebContentsView[] } {
  const children: WebContentsView[] = [shell];
  const win = {
    contentView: {
      get children() { return children; },
      addChildView: jest.fn((v: WebContentsView, idx?: number) => {
        if (typeof idx === 'number') children.splice(idx, 0, v);
        else children.push(v);
      }),
      removeChildView: jest.fn((v: WebContentsView) => {
        const i = children.indexOf(v);
        if (i >= 0) children.splice(i, 1);
      }),
    },
    isDestroyed: jest.fn().mockReturnValue(false),
  } as unknown as BrowserWindow;
  return { win, children };
}

describe('WebContentsManager', () => {
  let uiShell: WebContentsView;
  let win: BrowserWindow;
  let children: WebContentsView[];
  let wcm: WebContentsManager;

  beforeEach(() => {
    nextId = 10;
    uiShell = fakeView();
    ({ win, children } = fakeWindow(uiShell));
    (WebContentsView as jest.MockedClass<typeof WebContentsView>).mockImplementation(() => fakeView());
    wcm = new WebContentsManager(win, uiShell);
  });

  test('createView inserts new view just before uiShell', () => {
    wcm.createView(0);
    expect(children.indexOf(uiShell)).toBe(1);
    expect(children.length).toBe(2);
  });

  test('createView stores the view under its slot index', () => {
    const view = wcm.createView(5);
    expect((wcm as any).views.get(5)).toBe(view);
  });

  test('destroyView removes view from children array and internal map', () => {
    wcm.createView(0);
    expect(children.length).toBe(2);
    wcm.destroyView(0);
    expect(children.length).toBe(1);
    expect((wcm as any).views.get(0)).toBeUndefined();
  });

  test('destroyView closes the view webContents (frees its renderer process)', () => {
    const view = wcm.createView(0);
    wcm.destroyView(0);
    expect(view.webContents.close).toHaveBeenCalledTimes(1);
  });

  test('destroyView skips close() when webContents is already destroyed', () => {
    const view = wcm.createView(0);
    (view.webContents.isDestroyed as jest.Mock).mockReturnValue(true);
    wcm.destroyView(0);
    expect(view.webContents.close).not.toHaveBeenCalled();
    expect((wcm as any).views.get(0)).toBeUndefined();
  });

  test('destroyAll closes every view webContents', () => {
    const v0 = wcm.createView(0);
    const v1 = wcm.createView(1);
    wcm.destroyAll();
    expect(v0.webContents.close).toHaveBeenCalledTimes(1);
    expect(v1.webContents.close).toHaveBeenCalledTimes(1);
  });

  test('destroyView is a no-op for unknown slot', () => {
    expect(() => wcm.destroyView(99)).not.toThrow();
  });

  test('sendToView forwards IPC message to view', () => {
    const view = wcm.createView(0);
    wcm.sendToView(0, 'test:channel', 'payload');
    expect(view.webContents.send).toHaveBeenCalledWith('test:channel', 'payload');
  });

  test('sendToView is a no-op when slot has no view', () => {
    expect(() => wcm.sendToView(99, 'ch')).not.toThrow();
  });

  test('updateAllBounds rounds float coords and applies to view', () => {
    const view = wcm.createView(0);
    wcm.updateAllBounds({ 0: { x: 1.6, y: 2.4, width: 100.9, height: 50.1 } });
    expect(view.setBounds).toHaveBeenCalledWith({ x: 2, y: 2, width: 101, height: 50 });
  });

  test('getSlotByWebContentsId returns slot index for known view', () => {
    const view = wcm.createView(3);
    expect(wcm.getSlotByWebContentsId(view.webContents.id)).toBe(3);
  });

  test('getSlotByWebContentsId returns null for unknown id', () => {
    expect(wcm.getSlotByWebContentsId(9999)).toBeNull();
  });

  test('magnify moves view to highest stream z-order (just before uiShell)', () => {
    wcm.createView(0);
    wcm.createView(1);
    const v1 = (wcm as any).views.get(1)!;
    wcm.magnify(1, { x: 10, y: 20, width: 640, height: 360 });
    expect(children.indexOf(v1)).toBe(children.indexOf(uiShell) - 1);
    expect(v1.setBounds).toHaveBeenLastCalledWith({ x: 10, y: 20, width: 640, height: 360 });
  });

  test('demagnify restores last known bounds', () => {
    const view = wcm.createView(0);
    wcm.updateAllBounds({ 0: { x: 50, y: 50, width: 400, height: 225 } });
    wcm.demagnify(0);
    expect(view.setBounds).toHaveBeenLastCalledWith({ x: 50, y: 50, width: 400, height: 225 });
  });

  test('sendToAll sends to every view', () => {
    const v0 = wcm.createView(0);
    const v1 = wcm.createView(1);
    wcm.sendToAll(IPC.PLAYER_CATCH_UP, false);
    expect(v0.webContents.send).toHaveBeenCalledWith(IPC.PLAYER_CATCH_UP, false);
    expect(v1.webContents.send).toHaveBeenCalledWith(IPC.PLAYER_CATCH_UP, false);
  });

  test('pauseAll sends PLAYER_PAUSE to all active views', () => {
    const v0 = wcm.createView(0);
    const v1 = wcm.createView(1);
    wcm.pauseAll();
    expect(v0.webContents.send).toHaveBeenCalledWith(IPC.PLAYER_PAUSE);
    expect(v1.webContents.send).toHaveBeenCalledWith(IPC.PLAYER_PAUSE);
  });

  test('resumeAll sends PLAYER_RESUME to all active views', () => {
    const v0 = wcm.createView(0);
    const v1 = wcm.createView(1);
    wcm.resumeAll();
    expect(v0.webContents.send).toHaveBeenCalledWith(IPC.PLAYER_RESUME);
    expect(v1.webContents.send).toHaveBeenCalledWith(IPC.PLAYER_RESUME);
  });

  test('resumeAll skips the given slots', () => {
    const v0 = wcm.createView(0);
    const v1 = wcm.createView(1);
    wcm.resumeAll(new Set([1]));
    expect(v0.webContents.send).toHaveBeenCalledWith(IPC.PLAYER_RESUME);
    expect(v1.webContents.send).not.toHaveBeenCalled();
  });

  test('destroyAll removes all views and clears internal map', () => {
    wcm.createView(0);
    wcm.createView(1);
    expect(children.length).toBe(3); // uiShell + 2 views
    wcm.destroyAll();
    expect((wcm as any).views.get(0)).toBeUndefined();
    expect((wcm as any).views.get(1)).toBeUndefined();
    expect(children.length).toBe(1); // only uiShell remains
  });

  test('destroyView skips removeChildView when window is already destroyed', () => {
    wcm.createView(0);
    (win.isDestroyed as jest.Mock).mockReturnValue(true);
    wcm.destroyView(0);
    expect(win.contentView.removeChildView).not.toHaveBeenCalled();
    expect((wcm as any).views.get(0)).toBeUndefined();
  });

  test('magnify is a no-op for unknown slot', () => {
    expect(() => wcm.magnify(99, { x: 0, y: 0, width: 100, height: 100 })).not.toThrow();
  });

  test('demagnify is a no-op when no known bounds', () => {
    const view = wcm.createView(0);
    // No setBounds called yet, so knownBounds is empty
    wcm.demagnify(0);
    expect(view.setBounds).not.toHaveBeenCalled();
  });

  test('createView applies pre-existing knownBounds to the new view', () => {
    wcm.setBounds(0, { x: 10, y: 20, width: 100, height: 50 });
    const view = wcm.createView(0);
    expect(view.setBounds).toHaveBeenCalledWith({ x: 10, y: 20, width: 100, height: 50 });
  });

  test('setBounds when no view exists for slot stores bounds without throwing', () => {
    expect(() => wcm.setBounds(99, { x: 0, y: 0, width: 100, height: 50 })).not.toThrow();
  });

  test('swapViews moves the views (not restarted) and gives each its new position', () => {
    const v0 = wcm.createView(0);
    const v2 = wcm.createView(2);
    wcm.updateAllBounds({ 0: { x: 0, y: 0, width: 800, height: 450 }, 2: { x: 800, y: 0, width: 400, height: 225 } });
    wcm.swapViews(0, 2);
    expect((wcm as any).views.get(0)).toBe(v2);
    expect((wcm as any).views.get(2)).toBe(v0);
    expect(v0.setBounds).toHaveBeenLastCalledWith({ x: 800, y: 0, width: 400, height: 225 });
    expect(v2.setBounds).toHaveBeenLastCalledWith({ x: 0, y: 0, width: 800, height: 450 });
    expect(v0.webContents.close).not.toHaveBeenCalled();
    expect(v0.webContents.loadURL).toHaveBeenCalledTimes(1);
    // Messages and reports follow the view to its new slot.
    expect(wcm.getSlotByWebContentsId(v0.webContents.id)).toBe(2);
    wcm.sendToView(0, 'x');
    expect(v2.webContents.send).toHaveBeenCalledWith('x');
  });

  test('swapViews with an empty slot moves the one view', () => {
    const v1 = wcm.createView(1);
    wcm.swapViews(1, 3);
    expect((wcm as any).views.has(1)).toBe(false);
    expect((wcm as any).views.get(3)).toBe(v1);
    // No known bounds for slot 3 yet: nothing to apply.
    expect(v1.setBounds).not.toHaveBeenCalled();
  });

  test('demagnify is a no-op for slot with no view', () => {
    expect(() => wcm.demagnify(99)).not.toThrow();
  });
});
