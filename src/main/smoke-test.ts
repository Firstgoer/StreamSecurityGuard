import type { WebContents } from 'electron';

/**
 * `StreamSecurityGuard --smoke-test` starts the app, checks that the packaged build really
 * works, and exits 0 (pass) or 1 (fail). CI runs it on the packaged app because packaging can
 * break things `npm start` never sees (minifier, asar, preload bundling), and the packaged
 * build's fuses block attaching a debugger from outside, so the app has to check itself.
 */
export const SMOKE_TEST_FLAG = '--smoke-test';

export function isSmokeTest(argv: readonly string[] = process.argv): boolean {
  return argv.includes(SMOKE_TEST_FLAG);
}

export interface SmokeCheck {
  name: string;
  webContents: WebContents;
  /** JS expression evaluated in the page; the check passes once it returns true. */
  expression: string;
}

/** The UI rendered and its preload bridge exists. */
export const UI_READY = "document.getElementById('root')?.childElementCount > 0 && typeof window.electronAPI === 'object'";
/** The stream player's preload bridge exists and player.ts ran to the end. */
export const PLAYER_READY = "typeof window.streamAPI === 'object' && document.documentElement.dataset.playerReady === '1'";

/** The page has its production Content-Security-Policy (webpack.csp.ts). */
export const CSP_PRESENT = "!!document.querySelector('meta[http-equiv=\"Content-Security-Policy\"]')";

const POLL_MS = 250;

async function passes(check: SmokeCheck, deadline: number): Promise<boolean> {
  while (Date.now() < deadline) {
    try {
      if (await check.webContents.executeJavaScript(check.expression, true) === true) return true;
    } catch { /* page still loading */ }
    await new Promise(r => setTimeout(r, POLL_MS));
  }
  return false;
}

/** Runs every check (each gets the full timeout window) and returns the names that failed. */
export async function runSmokeChecks(checks: SmokeCheck[], timeoutMs = 30_000): Promise<string[]> {
  const deadline = Date.now() + timeoutMs;
  const results = await Promise.all(checks.map(async c => ({ name: c.name, ok: await passes(c, deadline) })));
  return results.filter(r => !r.ok).map(r => r.name);
}
