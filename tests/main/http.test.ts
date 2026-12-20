import * as https from 'https';
import { EventEmitter } from 'events';
import { getBuffer, getJson, HttpError, DEFAULT_TIMEOUT_MS } from '../../src/main/http';

jest.mock('https');

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

interface Fake { req: Any; res: Any }

/** https.get mock: hands back the fake request/response so a test can drive them. */
function mockGet(statusCode = 200): Fake {
  const req = new EventEmitter() as Any;
  req.destroy = jest.fn();
  const res = new EventEmitter() as Any;
  res.statusCode = statusCode;
  res.complete = false;
  (https.get as jest.Mock).mockImplementationOnce((_url: unknown, _opts: unknown, cb: (r: Any) => void) => {
    cb(res);
    return req;
  });
  return { req, res };
}

function end(res: Any, ...chunks: (Buffer | string)[]) {
  for (const c of chunks) res.emit('data', c);
  res.complete = true;
  res.emit('end');
  res.emit('close');
}

beforeEach(() => (https.get as jest.Mock).mockReset());

describe('getBuffer', () => {
  test('sends headers, the keep-alive agent and the default idle timeout', async () => {
    const { res } = mockGet();
    const p = getBuffer('https://example.com/a', { headers: { 'User-Agent': 'x' } });
    end(res, Buffer.from('ok'));
    await p;
    const [url, opts] = (https.get as jest.Mock).mock.calls[0];
    expect(url).toBe('https://example.com/a');
    expect(opts.headers).toEqual({ 'User-Agent': 'x' });
    expect(opts.timeout).toBe(DEFAULT_TIMEOUT_MS);
    expect(opts.agent).toBeDefined();
  });

  test('onResponse is called once the headers arrive, before the body', async () => {
    const { res } = mockGet();
    const onResponse = jest.fn();
    const p = getBuffer('https://example.com/a', { onResponse });
    expect(onResponse).toHaveBeenCalledTimes(1);
    end(res, Buffer.from('ok'));
    await p;
    expect(onResponse).toHaveBeenCalledTimes(1);
  });

  test('joins chunks into one Buffer that owns its whole ArrayBuffer', async () => {
    const { res } = mockGet();
    const p = getBuffer('https://example.com/seg.ts');
    end(res, Buffer.from('HLS '), 'data');
    const buf = await p;
    expect(buf.toString()).toBe('HLS data');
    expect(buf.byteOffset).toBe(0);
    expect(buf.buffer.byteLength).toBe(buf.byteLength);
  });

  test('a single chunk that owns its ArrayBuffer is returned as is', async () => {
    const chunk = Buffer.from(new Uint8Array([1, 2, 3]).buffer);
    const { res } = mockGet();
    const p = getBuffer('https://example.com/seg.ts');
    end(res, chunk);
    expect(await p).toBe(chunk);
  });

  test('a single chunk that is a slice of a larger buffer is copied out', async () => {
    const chunk = Buffer.from('xxabcxx').subarray(2, 5);
    const { res } = mockGet();
    const p = getBuffer('https://example.com/seg.ts');
    end(res, chunk);
    const buf = await p;
    expect(buf).not.toBe(chunk);
    expect(buf.toString()).toBe('abc');
    expect(buf.buffer.byteLength).toBe(3);
  });

  test('an empty body resolves to an empty Buffer', async () => {
    const { res } = mockGet();
    const p = getBuffer('https://example.com/empty');
    end(res);
    expect((await p).length).toBe(0);
  });

  test('HTTP >= 400 rejects with HttpError carrying the status', async () => {
    const { res } = mockGet(404);
    const p = getBuffer('https://example.com/missing');
    end(res, 'not found');
    const err = await p.catch(e => e);
    expect(err).toBeInstanceOf(HttpError);
    expect(err.status).toBe(404);
    expect(err.message).toBe('HTTP 404');
  });

  test('a missing status code counts as success', async () => {
    const { res } = mockGet();
    res.statusCode = undefined;
    const p = getBuffer('https://example.com/a');
    end(res, 'ok');
    expect((await p).toString()).toBe('ok');
  });

  test('a request error rejects', async () => {
    const { req } = mockGet();
    const p = getBuffer('https://example.com/a');
    req.emit('error', new Error('net::ERR_FAILED'));
    await expect(p).rejects.toThrow('net::ERR_FAILED');
  });

  test('a response error rejects', async () => {
    const { res } = mockGet();
    const p = getBuffer('https://example.com/a');
    res.emit('error', new Error('aborted'));
    await expect(p).rejects.toThrow('aborted');
  });

  test('a response that closes before the end rejects', async () => {
    const { res } = mockGet();
    const p = getBuffer('https://example.com/a');
    res.emit('data', 'part');
    res.emit('close');
    await expect(p).rejects.toThrow('Response closed early');
  });

  test('idle timeout rejects and destroys the request', async () => {
    const { req } = mockGet();
    const p = getBuffer('https://example.com/a', { timeoutMs: 1234 });
    expect((https.get as jest.Mock).mock.calls[0][1].timeout).toBe(1234);
    req.emit('timeout');
    await expect(p).rejects.toThrow('Timed out after 1234 ms');
    expect(req.destroy).toHaveBeenCalled();
  });

  test('an already aborted signal rejects without a request', async () => {
    const ctrl = new AbortController();
    ctrl.abort();
    const err = await getBuffer('https://example.com/a', { signal: ctrl.signal }).catch(e => e);
    expect(err.name).toBe('AbortError');
    expect(https.get).not.toHaveBeenCalled();
  });

  test('aborting mid-request rejects and destroys the request', async () => {
    const { req, res } = mockGet();
    const ctrl = new AbortController();
    const p = getBuffer('https://example.com/a', { signal: ctrl.signal });
    ctrl.abort();
    const err = await p.catch(e => e);
    expect(err.name).toBe('AbortError');
    expect(req.destroy).toHaveBeenCalled();
    // Later events are ignored.
    end(res, 'late');
  });

  test('stops listening to the signal once settled', async () => {
    const { req, res } = mockGet();
    const ctrl = new AbortController();
    const p = getBuffer('https://example.com/a', { signal: ctrl.signal });
    end(res, 'ok');
    await p;
    ctrl.abort();
    expect(req.destroy).not.toHaveBeenCalled();
  });
});

describe('getJson', () => {
  test('parses the body', async () => {
    const { res } = mockGet();
    const p = getJson<{ a: number }>('https://example.com/j');
    end(res, '{"a":', '1}');
    expect(await p).toEqual({ a: 1 });
  });

  test('rejects on a body that is not JSON', async () => {
    const { res } = mockGet();
    const p = getJson('https://example.com/j');
    end(res, 'nope{');
    await expect(p).rejects.toThrow(SyntaxError);
  });
});
