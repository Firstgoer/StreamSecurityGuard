import { execFile } from 'child_process';
import * as https from 'https';
import * as fs from 'fs';

jest.mock('child_process');
jest.mock('https');
jest.mock('fs');
jest.mock('electron-chrome-web-store', () => ({
  installChromeWebStore: jest.fn(),
  installExtension: jest.fn(),
}));

import { StreamlinkResolver } from '../../src/main/streamlink-resolver';
import { IPC } from '../../src/shared/ipc-channels';

// ---- Typed mocks ----
const mockExecFile = execFile as jest.MockedFunction<typeof execFile>;
const mockHttpsGet = https.get as jest.MockedFunction<typeof https.get>;
const mockFsExistsSync = fs.existsSync as jest.MockedFunction<typeof fs.existsSync>;
const mockFsMkdirSync = fs.mkdirSync as jest.MockedFunction<typeof fs.mkdirSync>;
const mockFsReaddirSync = fs.readdirSync as jest.MockedFunction<typeof fs.readdirSync>;

// Fake IncomingMessage whose on() returns itself (explicit type avoids self-referential implicit any).
type FakeRes = { on: jest.Mock; statusCode: number; headers: Record<string, string> };
const mockFsCreateWriteStream = fs.createWriteStream as jest.MockedFunction<typeof fs.createWriteStream>;

// ---- Helpers ----
function makeUi() {
  return { send: jest.fn() };
}

type ExecFileCallback = (err: Error | null, stdout: string, stderr: string) => void;

/** Create a synchronous execFile mock that calls cb immediately. */
function makeExecFileMock(err: Error | null, stdout: string) {
  return ((_cmd: unknown, _args: unknown, _opts: unknown, cb: unknown) => {
    (cb as ExecFileCallback)(err, stdout, '');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return {} as any;
  }) as unknown as typeof execFile;
}

const originalPlatform = process.platform;

afterEach(() => {
  Object.defineProperty(process, 'platform', { value: originalPlatform, configurable: true });
  jest.clearAllMocks();
});

// ============================================================
// tryBinary (indirectly via resolve)
// ============================================================

describe('StreamlinkResolver.resolve() — non-win32', () => {
  beforeEach(() => {
    Object.defineProperty(process, 'platform', { value: 'darwin', configurable: true });
  });

  it('returns "streamlink" and sends available:true when streamlink found in PATH', async () => {
    mockExecFile.mockImplementation(makeExecFileMock(null, 'streamlink 6.5.0\n'));
    const ui = makeUi();
    const resolver = new StreamlinkResolver('/tmp/userData', ui as any);

    expect(resolver.status).toBeNull();
    const result = await resolver.resolve();

    expect(result).toBe('streamlink');
    expect(resolver.streamlinkVersion).toBe('6.5.0');
    expect(ui.send).toHaveBeenCalledWith(
      IPC.STREAMLINK_STATUS,
      expect.objectContaining({ available: true, version: '6.5.0' })
    );
    // Kept for the UI to pull on load (APP_INFO_GET).
    expect(resolver.status).toEqual({ available: true, version: '6.5.0' });
  });

  it('returns "streamlink" and sends available:false when not found in PATH on non-win32', async () => {
    const err = Object.assign(new Error('not found'), { code: 127 });
    mockExecFile.mockImplementation(makeExecFileMock(err, ''));
    const ui = makeUi();
    const resolver = new StreamlinkResolver('/tmp/userData', ui as any);

    const result = await resolver.resolve();

    expect(result).toBe('streamlink');
    // Should NOT attempt Windows download path
    expect(mockFsExistsSync).not.toHaveBeenCalled();
    expect(ui.send).toHaveBeenCalledWith(
      IPC.STREAMLINK_STATUS,
      expect.objectContaining({ available: false })
    );
  });

  it('shares a running check ("Check again" during launch) and checks afresh afterwards', async () => {
    const err = Object.assign(new Error('not found'), { code: 127 });
    mockExecFile.mockImplementation(makeExecFileMock(err, ''));
    const ui = makeUi();
    const resolver = new StreamlinkResolver('/tmp/userData', ui as any);

    const first = resolver.resolve();
    expect(resolver.resolve()).toBe(first);
    await first;
    expect(mockExecFile).toHaveBeenCalledTimes(1);

    // Installed meanwhile: the next check finds it.
    mockExecFile.mockImplementation(makeExecFileMock(null, 'streamlink 7.0.0\n'));
    await resolver.resolve();
    expect(mockExecFile).toHaveBeenCalledTimes(2);
    expect(resolver.streamlinkVersion).toBe('7.0.0');
  });

  it('sends checking:true as first status push', async () => {
    mockExecFile.mockImplementation(makeExecFileMock(null, 'streamlink 6.0.0\n'));
    const ui = makeUi();
    const resolver = new StreamlinkResolver('/tmp/userData', ui as any);

    await resolver.resolve();

    const firstCall = ui.send.mock.calls[0];
    expect(firstCall[0]).toBe(IPC.STREAMLINK_STATUS);
    expect(firstCall[1]).toMatchObject({ available: false, checking: true });
  });
});

// ============================================================
// tryBinary directly (via public API resolve)
// ============================================================

describe('tryBinary', () => {
  beforeEach(() => {
    Object.defineProperty(process, 'platform', { value: 'darwin', configurable: true });
  });

  it('returns version string on success', async () => {
    mockExecFile.mockImplementation(makeExecFileMock(null, 'streamlink 7.0.1\n'));
    const ui = makeUi();
    const resolver = new StreamlinkResolver('/tmp/userData', ui as any);

    await resolver.resolve(); // triggers tryBinary('streamlink')
    expect(resolver.streamlinkVersion).toBe('7.0.1');
  });

  it('returns null on execFile error (version becomes null)', async () => {
    const err = new Error('not found');
    mockExecFile.mockImplementation(makeExecFileMock(err, ''));
    const ui = makeUi();
    const resolver = new StreamlinkResolver('/tmp/userData', ui as any);

    await resolver.resolve();
    // streamlinkVersion stays null because tryBinary returned null
    expect(resolver.streamlinkVersion).toBeNull();
  });

  it('extracts version from "streamlink 6.5.0" format', async () => {
    mockExecFile.mockImplementation(makeExecFileMock(null, 'streamlink 6.5.0'));
    const ui = makeUi();
    const resolver = new StreamlinkResolver('/tmp/userData', ui as any);
    await resolver.resolve();
    expect(resolver.streamlinkVersion).toBe('6.5.0');
  });

  it('falls back to first stdout line when version regex does not match', async () => {
    mockExecFile.mockImplementation(makeExecFileMock(null, 'custom-build'));
    const ui = makeUi();
    const resolver = new StreamlinkResolver('/tmp/userData', ui as any);
    await resolver.resolve();
    expect(resolver.streamlinkVersion).toBe('custom-build');
  });
});

// ============================================================
// Windows path: cached binary
// ============================================================

describe('StreamlinkResolver.resolve() — win32, cached binary', () => {
  beforeEach(() => {
    Object.defineProperty(process, 'platform', { value: 'win32', configurable: true });
  });

  it('uses cached binary when PATH binary not found but cached exe exists', async () => {
    let callCount = 0;
    mockExecFile.mockImplementation(((_cmd: unknown, _args: unknown, _opts: unknown, cb: unknown) => {
      callCount++;
      if (callCount === 1) {
        // First call: PATH binary fails
        (cb as ExecFileCallback)(new Error('not found'), '', '');
      } else {
        // Second call: cached binary succeeds
        (cb as ExecFileCallback)(null, 'streamlink 6.0.0\n', '');
      }
      return {} as any;
    }) as unknown as typeof execFile);

    // Make findExe find the cached file
    // readdirSync is overloaded; the cast picks the withFileTypes (Dirent[]) form used by findExe.
    (mockFsReaddirSync as unknown as jest.Mock<fs.Dirent[]>).mockImplementation(() => {
      // Return a fake dirent for the streamlink.exe
      return [
        {
          name: 'streamlink.exe',
          isDirectory: () => false,
          isFile: () => true,
          isFIFO: () => false,
          isSocket: () => false,
          isBlockDevice: () => false,
          isCharacterDevice: () => false,
          isSymbolicLink: () => false,
        } as fs.Dirent,
      ];
    });
    mockFsExistsSync.mockReturnValue(true);

    const ui = makeUi();
    const resolver = new StreamlinkResolver('/tmp/userData', ui as any);

    const result = await resolver.resolve();

    expect(result).toContain('streamlink.exe');
    expect(ui.send).toHaveBeenCalledWith(
      IPC.STREAMLINK_STATUS,
      expect.objectContaining({ available: true, version: '6.0.0' })
    );
  });

  it('proceeds to download when PATH binary not found and no cached binary', async () => {
    // PATH binary fails
    mockExecFile.mockImplementation(makeExecFileMock(new Error('not found'), ''));

    // findExe returns null (readdirSync returns empty)
    mockFsReaddirSync.mockReturnValue([]);
    mockFsExistsSync.mockReturnValue(false);

    // fetchJson (https.get) returns a fake GitHub release with no assets
    // to trigger the "No Windows zip asset" error path (which falls back to 'streamlink')
    const fakeRes: FakeRes = {
      on: jest.fn((event: string, cb: (...args: unknown[]) => void) => {
        if (event === 'data') cb(Buffer.from(JSON.stringify({ assets: [] })));
        if (event === 'end') cb();
        return fakeRes;
      }),
      statusCode: 200,
      headers: {},
    };
    const fakeReq = { on: jest.fn().mockReturnThis() };
    mockHttpsGet.mockImplementation((_url: unknown, _opts: unknown, cb?: unknown) => {
      if (typeof cb === 'function') (cb as (res: unknown) => void)(fakeRes);
      return fakeReq as any;
    });

    const ui = makeUi();
    const resolver = new StreamlinkResolver('/tmp/userData', ui as any);

    const result = await resolver.resolve();

    // Should fall back to 'streamlink' when no assets found
    expect(result).toBe('streamlink');
    expect(ui.send).toHaveBeenCalledWith(
      IPC.STREAMLINK_STATUS,
      expect.objectContaining({ available: false })
    );
  });
});

// ============================================================
// Download path: progress IPC messages
// ============================================================

describe('StreamlinkResolver download path — IPC status messages', () => {
  beforeEach(() => {
    Object.defineProperty(process, 'platform', { value: 'win32', configurable: true });
  });

  it('sends downloading IPC status with progress=0 when download starts', async () => {
    // PATH binary fails
    mockExecFile.mockImplementation(makeExecFileMock(new Error('not found'), ''));
    mockFsReaddirSync.mockReturnValue([]);
    mockFsExistsSync.mockReturnValue(false);
    mockFsMkdirSync.mockReturnValue(undefined);

    let downloadEndCb: (() => void) | null = null;

    // Mock stream write
    const fakeWriteStream = {
      write: jest.fn(),
      end: jest.fn((_cb?: () => void) => { if (_cb) _cb(); }),
    };
    mockFsCreateWriteStream.mockReturnValue(fakeWriteStream as any);

    // fetchJson response
    const releaseBody = JSON.stringify({
      assets: [
        { name: 'streamlink-6.0.0-windows-x86_64.zip', browser_download_url: 'https://example.com/streamlink.zip' },
      ],
    });
    const fakeJsonRes: FakeRes = {
      on: jest.fn((event: string, cb: (...args: unknown[]) => void) => {
        if (event === 'data') cb(Buffer.from(releaseBody));
        if (event === 'end') cb();
        return fakeJsonRes;
      }),
      statusCode: 200,
      headers: {},
    };

    // Download file response
    const fakeDownloadRes: FakeRes = {
      on: jest.fn((event: string, cb: (...args: unknown[]) => void) => {
        if (event === 'end') { downloadEndCb = cb as () => void; }
        return fakeDownloadRes;
      }),
      statusCode: 200,
      headers: { 'content-length': '1000' },
    };

    const fakeReq = { on: jest.fn().mockReturnThis() };

    let callCount = 0;
    mockHttpsGet.mockImplementation((_url: unknown, _opts: unknown, cb?: unknown) => {
      callCount++;
      if (typeof cb === 'function') {
        if (callCount === 1) {
          (cb as (res: unknown) => void)(fakeJsonRes);
        } else {
          (cb as (res: unknown) => void)(fakeDownloadRes);
        }
      }
      return fakeReq as any;
    });

    const ui = makeUi();
    const resolver = new StreamlinkResolver('/tmp/userData', ui as any);

    const resolvePromise = resolver.resolve();

    // Give the microtask queue a chance to process
    await new Promise(r => setTimeout(r, 0));

    // Check that downloading IPC was sent
    const downloadingCall = ui.send.mock.calls.find(
      (c) => c[0] === IPC.STREAMLINK_STATUS && c[1]?.downloading === true
    );
    expect(downloadingCall).toBeDefined();
    expect(downloadingCall![1]).toMatchObject({ available: false, downloading: true, progress: 0 });

    // Complete the download by calling end callback
    // Assigned inside a callback, so TS narrows the let to null here; widen it back.
    (downloadEndCb as (() => void) | null)?.();

    // Clean up (the extractZip will fail because spawn isn't available, that's OK)
    await resolvePromise.catch(() => {});
  });
});

// ============================================================
// push() — silently swallows errors from dead renderer
// ============================================================

describe('StreamlinkResolver.push() error handling', () => {
  it('does not throw when ui.send throws (renderer not ready)', async () => {
    mockExecFile.mockImplementation(makeExecFileMock(null, 'streamlink 5.0.0'));
    Object.defineProperty(process, 'platform', { value: 'darwin', configurable: true });

    const ui = { send: jest.fn().mockImplementation(() => { throw new Error('Object has been destroyed'); }) };
    const resolver = new StreamlinkResolver('/tmp/userData', ui as any);

    await expect(resolver.resolve()).resolves.toBe('streamlink');
  });
});
