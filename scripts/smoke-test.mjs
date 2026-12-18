// Launches the packaged app (from `npm run package`, in out/) with --smoke-test and a
// throwaway profile, and exits with its result. Used by CI and the release workflow;
// run it locally after `npm run package` before tagging a release.
import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

const root = path.join(import.meta.dirname, '..');
const name = 'StreamSecurityGuard';
const outDir = path.join(root, 'out');
const builds = fs.existsSync(outDir) ? fs.readdirSync(outDir).filter(d => d.startsWith(`${name}-`)) : [];
const build = builds.find(d => d.includes(`-${process.platform}-`));
if (!build) {
  console.error(`No packaged build for ${process.platform} in out/ (found: ${builds.join(', ') || 'none'}). Run \`npm run package\` first.`);
  process.exit(1);
}

const exe = {
  win32: path.join(outDir, build, `${name}.exe`),
  darwin: path.join(outDir, build, `${name}.app`, 'Contents', 'MacOS', name),
  linux: path.join(outDir, build, name.toLowerCase()),
}[process.platform];

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'ssg-smoke-'));
console.log(`Smoke test: ${path.relative(root, exe)}`);
const result = spawnSync(exe, ['--smoke-test', `--user-data-dir=${profile}`], {
  stdio: 'inherit',
  timeout: 90_000,
});
fs.rmSync(profile, { recursive: true, force: true });

if (result.error) {
  console.error('Smoke test could not run the app:', result.error.message);
  process.exit(1);
}
if (result.status !== 0) {
  console.error(`Smoke test failed (exit ${result.status ?? result.signal}).`);
  process.exit(1);
}
console.log('Smoke test passed.');
