import type { Session } from 'electron';
import * as fs from 'fs';
import * as path from 'path';

export const EXTENSION_SHIM_ID = 'ssg-extension-shims';

// Service-worker preload for the chat session. Electron does not implement every chrome.*
// extension API; an extension whose background script touches a missing one at load time
// throws, and Chromium then rejects the whole service worker ("registration failed, status
// code 15"). 7TV >= 1.12 calls permissions.onAdded at startup, which broke chat.
// The stub reports "nothing granted", so optional features (7TV's X/Twitter integration)
// stay off while the rest of the extension starts normally.
//
// Written as plain JS to disk at runtime (sandboxed preloads may only require('electron')),
// so it needs no extra webpack entry.
export const EXTENSION_SHIM_SOURCE = `
const { contextBridge } = require('electron');
contextBridge.executeInMainWorld({
  func: () => {
    if (self.location.protocol !== 'chrome-extension:') return;
    const event = () => ({ addListener() {}, removeListener() {}, hasListener() { return false; } });
    // Electron exposes two separate API objects: chrome.* and browser.*. WXT-built extensions
    // such as 7TV prefer browser.* when it exists, so both need the stub.
    for (const api of [self.chrome, self.browser]) {
      if (!api || api.permissions) continue;
      api.permissions = {
        onAdded: event(),
        onRemoved: event(),
        contains: async () => false,
        getAll: async () => ({ permissions: [], origins: [] }),
        request: async () => false,
        remove: async () => false,
      };
    }
  },
});
`;

export function registerExtensionShims(ses: Session, dir: string): void {
  if (ses.getPreloadScripts().some(s => s.id === EXTENSION_SHIM_ID)) return;
  const filePath = path.join(dir, 'extension-shims.js');
  fs.writeFileSync(filePath, EXTENSION_SHIM_SOURCE);
  ses.registerPreloadScript({ id: EXTENSION_SHIM_ID, type: 'service-worker', filePath });
}
