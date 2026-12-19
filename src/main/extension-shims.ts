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
// It also makes scripting.registerContentScripts tolerate ids registered by an earlier start.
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
    // 7TV registers its content scripts (e.g. 'seventv-youtube') on every worker start, but the
    // registration persists in the session, so every start after the first rejected with
    // "Duplicate script ID". Ids that are already registered are updated instead; the rest are
    // registered as before, and any other error still rejects. Callback-style calls and
    // workers missing any of these APIs are left alone.
    for (const api of [self.chrome, self.browser]) {
      const scripting = api && api.scripting;
      if (!scripting || scripting.__ssgDedup) continue;
      const { registerContentScripts, getRegisteredContentScripts, updateContentScripts, unregisterContentScripts } = scripting;
      if (typeof registerContentScripts !== 'function' || typeof getRegisteredContentScripts !== 'function') continue;
      if (typeof updateContentScripts !== 'function' && typeof unregisterContentScripts !== 'function') continue;
      const register = registerContentScripts.bind(scripting);
      scripting.registerContentScripts = async function (scripts, ...rest) {
        if (!Array.isArray(scripts) || rest.some(a => typeof a === 'function')) return register(scripts, ...rest);
        const ids = scripts.map(s => s && s.id).filter(id => typeof id === 'string');
        let registered = [];
        if (ids.length) {
          try { registered = (await getRegisteredContentScripts.call(scripting, { ids })) || []; } catch { registered = []; }
        }
        const known = new Set(registered.map(s => s && s.id));
        const again = scripts.filter(s => s && known.has(s.id));
        if (!again.length) return register(scripts);
        if (typeof updateContentScripts === 'function') {
          await updateContentScripts.call(scripting, again);
          const fresh = scripts.filter(s => !(s && known.has(s.id)));
          if (fresh.length) await register(fresh);
          return;
        }
        await unregisterContentScripts.call(scripting, { ids: again.map(s => s.id) });
        await register(scripts);
      };
      Object.defineProperty(scripting, '__ssgDedup', { value: true });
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
