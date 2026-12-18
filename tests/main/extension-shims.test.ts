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
