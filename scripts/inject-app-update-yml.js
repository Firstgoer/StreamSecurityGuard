// Writes app-update.yml into the forge-packaged output dir before electron-builder
// wraps it into an NSIS installer. electron-builder --prepackaged skips the step
// that normally generates this file, so electron-updater would fail at runtime.
import fs from "fs";
import path from "path";

const content = [
  'provider: github',
  'owner: Firstgoer',
  'repo: StreamSecurityGuard-releases',
  'updaterCacheDirName: stream-security-guard-updater',
  '',
].join('\n');

const dest = path.join(
  import.meta.dirname, '..', 'out', 'StreamSecurityGuard-win32-x64', 'resources', 'app-update.yml'
);

fs.writeFileSync(dest, content, 'utf8');
console.log('Injected app-update.yml →', dest);
