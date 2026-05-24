import { WebContentsManager } from '../../src/main/webcontents-manager';
import { WebContentsView, BrowserWindow } from 'electron';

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

  test('createView stores view and getView retrieves it', () => {
    const view = wcm.createView(5);
    expect(wcm.getView(5)).toBe(view);
  });

  test('destroyView removes view from children array and internal map', () => {
    wcm.createView(0);
    expect(children.length).toBe(2);
    wcm.destroyView(0);
    expect(children.length).toBe(1);
    expect(wcm.getView(0)).toBeUndefined();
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
    const v1 = wcm.getView(1)!;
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
});
