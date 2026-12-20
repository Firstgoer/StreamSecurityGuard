import * as https from 'https';
import type { IncomingMessage } from 'http';

/** No byte for this long (connecting, waiting for headers, or mid-body) ends the request. */
export const DEFAULT_TIMEOUT_MS = 15_000;

// One keep-alive pool for every GET: HLS segment fetches from up to 20 slots reuse
// connections to the CDN instead of a TLS handshake per segment.
const agent = new https.Agent({ keepAlive: true, maxSockets: 64 });

/** The server answered with HTTP status >= 400. */
export class HttpError extends Error {
  constructor(readonly status: number) {
    super(`HTTP ${status}`);
  }
}

export interface GetOptions {
  headers?: Record<string, string>;
  /** Idle timeout in ms (see DEFAULT_TIMEOUT_MS). */
  timeoutMs?: number;
  /** Aborting destroys the request and rejects with an AbortError. */
  signal?: AbortSignal;
  /** Called once when the response headers arrive (time to first byte). */
  onResponse?: () => void;
}

function abortError(): Error {
  const err = new Error('Request aborted');
  err.name = 'AbortError';
  return err;
}

/**
 * One Buffer that owns its whole ArrayBuffer (no pool, no offset), so `buf.buffer` can go over
 * IPC as is: structured clone copies a view's entire backing store, not just the view.
 */
function joinExact(chunks: Buffer[]): Buffer {
  if (chunks.length === 1) {
    const c = chunks[0];
    if (c.byteOffset === 0 && c.byteLength === c.buffer.byteLength) return c;
  }
  const total = chunks.reduce((n, c) => n + c.length, 0);
  const out = Buffer.allocUnsafeSlow(total);
  let at = 0;
  for (const c of chunks) { c.copy(out, at); at += c.length; }
  return out;
}

/** GET `url` and collect the body. Rejects on network errors, timeout, abort and HTTP >= 400. */
export function getBuffer(url: string, opts: GetOptions = {}): Promise<Buffer> {
  const { headers = {}, timeoutMs = DEFAULT_TIMEOUT_MS, signal, onResponse } = opts;
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(abortError());

    let settled = false;
    const finish = (err: Error | null, body?: Buffer) => {
      if (settled) return;
      settled = true;
      signal?.removeEventListener('abort', onAbort);
      if (err) reject(err);
      else resolve(body as Buffer);
    };

    const req = https.get(url, { headers, agent, timeout: timeoutMs }, (res: IncomingMessage) => {
      onResponse?.();
      const chunks: Buffer[] = [];
      res.on('data', (c: Buffer | string) => chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c)));
      res.on('end', () => {
        const status = res.statusCode ?? 0;
        if (status >= 400) return finish(new HttpError(status));
        finish(null, joinExact(chunks));
      });
      res.on('error', (e: Error) => finish(e));
      res.on('close', () => { if (!res.complete) finish(new Error('Response closed early')); });
    });
    req.on('error', (e: Error) => finish(e));
    req.on('timeout', () => {
      finish(new Error(`Timed out after ${timeoutMs} ms`));
      req.destroy();
    });
    function onAbort() {
      finish(abortError());
      req.destroy();
    }
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/** GET `url` and parse the body as JSON. Same rejections as getBuffer, plus a SyntaxError. */
export async function getJson<T>(url: string, opts: GetOptions = {}): Promise<T> {
  const body = await getBuffer(url, opts);
  return JSON.parse(body.toString()) as T;
}
