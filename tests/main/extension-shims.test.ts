import * as fs from 'fs';
import * as vm from 'vm';
import { registerExtensionShims, EXTENSION_SHIM_ID, EXTENSION_SHIM_SOURCE } from '../../src/main/extension-shims';

jest.mock('fs');

function fakeSession(existing: { id: string }[] = []) {
  return { getPreloadScripts: jest.fn(() => existing), registerPreloadScript: jest.fn() };
}

// Runs the shim source as Electron would: require('electron') gives contextBridge, whose
// executeInMainWorld runs func against the given service-worker globals.
function runShim(globals: Record<string, unknown>) {
  const contextBridge = { executeInMainWorld: ({ func }: { func: () => void }) => vm.runInContext(`(${func.toString()})()`, ctx) };
  const ctx = vm.createContext({ ...globals, require: () => ({ contextBridge }) });
  ctx.self = ctx;
  vm.runInContext(EXTENSION_SHIM_SOURCE, ctx);
  return ctx;
}

describe('registerExtensionShims', () => {
  beforeEach(() => jest.clearAllMocks());

  test('writes the shim and registers it as a service-worker preload', () => {
    const ses = fakeSession();
    registerExtensionShims(ses as never, '/data');
    expect(fs.writeFileSync).toHaveBeenCalledWith(expect.stringMatching(/extension-shims\.js$/), EXTENSION_SHIM_SOURCE);
    expect(ses.registerPreloadScript).toHaveBeenCalledWith({
      id: EXTENSION_SHIM_ID, type: 'service-worker', filePath: expect.stringMatching(/extension-shims\.js$/),
    });
  });

  test('does not register twice', () => {
    const ses = fakeSession([{ id: EXTENSION_SHIM_ID }]);
    registerExtensionShims(ses as never, '/data');
    expect(ses.registerPreloadScript).not.toHaveBeenCalled();
    expect(fs.writeFileSync).not.toHaveBeenCalled();
  });
});

describe('shim source', () => {
  test('adds a no-op chrome.permissions in extension workers so onAdded.addListener does not throw', async () => {
    const ctx = runShim({ location: { protocol: 'chrome-extension:' }, chrome: {} });
    type Perms = {
      onAdded: { addListener(cb: () => void): void };
      onRemoved: { addListener(cb: () => void): void };
      contains(q: unknown): Promise<boolean>;
      getAll(): Promise<unknown>;
    };
    const permissions = (ctx.chrome as { permissions: Perms }).permissions;
    expect(() => permissions.onAdded.addListener(() => {})).not.toThrow();
    expect(() => permissions.onRemoved.addListener(() => {})).not.toThrow();
    await expect(permissions.contains({ origins: ['*://x.com/*'] })).resolves.toBe(false);
    await expect(permissions.getAll()).resolves.toEqual({ permissions: [], origins: [] });
  });

  test('also stubs the separate browser.* namespace (used by WXT-built extensions like 7TV)', () => {
    const ctx = runShim({ location: { protocol: 'chrome-extension:' }, chrome: {}, browser: { runtime: { id: 'x' } } });
    const browser = ctx.browser as { permissions: { onAdded: { addListener(cb: () => void): void } } };
    expect(() => browser.permissions.onAdded.addListener(() => {})).not.toThrow();
  });

  test('leaves a real chrome.permissions alone', () => {
    const real = { onAdded: 'real' };
    const ctx = runShim({ location: { protocol: 'chrome-extension:' }, chrome: { permissions: real } });
    expect((ctx.chrome as { permissions: unknown }).permissions).toBe(real);
  });

  test('does nothing in non-extension service workers (e.g. twitch.tv)', () => {
    const ctx = runShim({ location: { protocol: 'https:' }, chrome: {} });
    expect((ctx.chrome as { permissions?: unknown }).permissions).toBeUndefined();
  });
});

// A chrome.scripting that, like Chromium, remembers registrations and rejects a duplicate id.
function fakeScripting(opts: { update?: boolean; unregister?: boolean; getFails?: boolean } = {}) {
  const registered = new Map<string, Record<string, unknown>>();
  type Script = { id: string; [k: string]: unknown };
  const scripting: Record<string, unknown> = {
    registered,
    registerContentScripts: jest.fn(async (scripts: Script[]) => {
      for (const s of scripts) if (registered.has(s.id)) throw new Error(`Duplicate script ID '${s.id}'`);
      for (const s of scripts) registered.set(s.id, s);
    }),
    getRegisteredContentScripts: jest.fn(async ({ ids }: { ids: string[] }) => {
      if (opts.getFails) throw new Error('nope');
      return ids.filter(id => registered.has(id)).map(id => registered.get(id));
    }),
  };
  if (opts.update !== false) {
    scripting.updateContentScripts = jest.fn(async (scripts: Script[]) => {
      for (const s of scripts) registered.set(s.id, { ...registered.get(s.id), ...s });
    });
  }
  if (opts.unregister) {
    scripting.unregisterContentScripts = jest.fn(async ({ ids }: { ids: string[] }) => { for (const id of ids) registered.delete(id); });
  }
  return scripting as Record<string, jest.Mock> & { registered: Map<string, Record<string, unknown>>; registerContentScripts: (s: unknown, ...r: unknown[]) => Promise<void> };
}

const yt = { id: 'seventv-youtube', matches: ['*://*.youtube.com/*'], js: ['a.js'] };

describe('shim source: scripting.registerContentScripts', () => {
  const ext = { protocol: 'chrome-extension:' };

  test('a second start updates the already-registered script instead of throwing', async () => {
    const scripting = fakeScripting();
    runShim({ location: ext, chrome: { scripting } });
    await scripting.registerContentScripts([yt]);
    await expect(scripting.registerContentScripts([{ ...yt, js: ['b.js'] }])).resolves.toBeUndefined();
    expect(scripting.updateContentScripts).toHaveBeenCalledWith([{ ...yt, js: ['b.js'] }]);
    expect(scripting.registered.get('seventv-youtube')).toEqual({ ...yt, js: ['b.js'] });
  });

  test('registers new ids and updates known ones in one call', async () => {
    const scripting = fakeScripting();
    runShim({ location: ext, chrome: { scripting } });
    await scripting.registerContentScripts([yt]);
    const other = { id: 'other', matches: ['*://x.com/*'] };
    await scripting.registerContentScripts([yt, other]);
    expect(scripting.updateContentScripts).toHaveBeenCalledWith([yt]);
    expect([...scripting.registered.keys()]).toEqual(['seventv-youtube', 'other']);
  });

  test('without updateContentScripts it unregisters and registers again', async () => {
    const scripting = fakeScripting({ update: false, unregister: true });
    runShim({ location: ext, browser: { scripting } });
    await scripting.registerContentScripts([yt]);
    await expect(scripting.registerContentScripts([yt])).resolves.toBeUndefined();
    expect(scripting.unregisterContentScripts).toHaveBeenCalledWith({ ids: ['seventv-youtube'] });
    expect(scripting.registered.has('seventv-youtube')).toBe(true);
  });

  test('other errors still reject', async () => {
    const scripting = fakeScripting();
    (scripting.registerContentScripts as jest.Mock).mockRejectedValueOnce(new Error('Invalid match pattern'));
    runShim({ location: ext, chrome: { scripting } });
    await expect(scripting.registerContentScripts([yt])).rejects.toThrow('Invalid match pattern');
  });

  test('a failing lookup falls back to a plain register', async () => {
    const scripting = fakeScripting({ getFails: true });
    const original = scripting.registerContentScripts as jest.Mock;
    runShim({ location: ext, chrome: { scripting } });
    await scripting.registerContentScripts([yt]);
    expect(original).toHaveBeenCalledWith([yt]);
    await expect(scripting.registerContentScripts([yt])).rejects.toThrow('Duplicate script ID');
  });

  test('callback-style and odd calls go straight to the original', async () => {
    const scripting = fakeScripting();
    const original = scripting.registerContentScripts as jest.Mock;
    runShim({ location: ext, chrome: { scripting } });
    const cb = () => {};
    await scripting.registerContentScripts([yt], cb);
    expect(original).toHaveBeenLastCalledWith([yt], cb);
    await scripting.registerContentScripts([{ matches: [] }]);
    expect(original).toHaveBeenLastCalledWith([{ matches: [] }]);
    expect(scripting.getRegisteredContentScripts).not.toHaveBeenCalled();
    original.mockResolvedValueOnce(undefined);
    await scripting.registerContentScripts('bad');
    expect(original).toHaveBeenLastCalledWith('bad');
  });

  test('wraps a scripting object shared by chrome and browser only once', async () => {
    const scripting = fakeScripting();
    runShim({ location: ext, chrome: { scripting }, browser: { scripting } });
    await scripting.registerContentScripts([yt]);
    await scripting.registerContentScripts([yt]);
    expect(scripting.getRegisteredContentScripts).toHaveBeenCalledTimes(2);
  });

  test('leaves scripting alone when the APIs it needs are missing', () => {
    const noLookup = { registerContentScripts: jest.fn() };
    const noUpdate = { registerContentScripts: jest.fn(), getRegisteredContentScripts: jest.fn() };
    runShim({ location: ext, chrome: { scripting: noLookup }, browser: { scripting: noUpdate } });
    expect(noLookup.registerContentScripts).toEqual(expect.any(Function));
    expect(jest.isMockFunction(noLookup.registerContentScripts)).toBe(true);
    expect(jest.isMockFunction(noUpdate.registerContentScripts)).toBe(true);
    expect(() => runShim({ location: ext, chrome: {} })).not.toThrow();
  });

  test('does nothing in non-extension workers', () => {
    const scripting = fakeScripting();
    const original = scripting.registerContentScripts;
    runShim({ location: { protocol: 'https:' }, chrome: { scripting } });
    expect(scripting.registerContentScripts).toBe(original);
  });
});
