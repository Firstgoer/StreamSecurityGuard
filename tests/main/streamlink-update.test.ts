import * as fs from 'fs';
import * as path from 'path';

jest.mock('fs');

import { StreamlinkResolver } from '../../src/main/streamlink-resolver';
import { IPC } from '../../src/shared/ipc-channels';

const mockFs = fs as jest.Mocked<typeof fs>;
const CACHE = path.join('/data', 'streamlink');
const OLD_EXE = path.join(CACHE, 'build-1', 'streamlink-8.6.2', 'bin', 'streamlink.exe');

type Internals = {
  tryBinary: (bin: string) => Promise<string | null>;
  fetchLatestBuild: () => Promise<{ version: string; url: string }>;
  downloadFile: (url: string, dest: string, onProgress: (p: number) => void) => Promise<void>;
  extractZip: (zip: string, dir: string, onProgress: (p: number) => void) => Promise<void>;
  findExe: (dir: string) => string | null;
};

const originalPlatform = process.platform;

function setup(opts: { latest?: string; newVersion?: string | null; activeExe?: string | null } = {}) {
  const { latest = '8.7.0', newVersion = '8.7.0', activeExe = OLD_EXE } = opts;
  const ui = { send: jest.fn() };
  const resolver = new StreamlinkResolver('/data', ui as never);
  const r = resolver as unknown as Internals;

  mockFs.readFileSync.mockImplementation(((p: string) => {
    if (p === path.join(CACHE, 'active.json') && activeExe) return JSON.stringify({ exe: activeExe });
    throw new Error('ENOENT');
  }) as never);
  mockFs.existsSync.mockReturnValue(true);
  mockFs.readdirSync.mockReturnValue([] as never);

  const tryBinary = jest.spyOn(r, 'tryBinary').mockImplementation(async bin => {
    if (bin === 'streamlink') return null; // not on PATH: the app manages its own copy
    if (bin === OLD_EXE) return '8.6.2';
    return newVersion;
  });
  const fetchLatestBuild = jest.spyOn(r, 'fetchLatestBuild')
    .mockResolvedValue({ version: latest, url: 'https://example.com/sl.zip' });
  const downloadFile = jest.spyOn(r, 'downloadFile').mockImplementation(async (_u, _d, onProgress) => { onProgress(50); onProgress(100); });
  const extractZip = jest.spyOn(r, 'extractZip').mockImplementation(async (_z, _d, onProgress) => { onProgress(100); });
  jest.spyOn(r, 'findExe').mockImplementation(dir => path.join(dir, 'streamlink-8.7.0', 'bin', 'streamlink.exe'));

  const statuses = () => ui.send.mock.calls.filter(c => c[0] === IPC.STREAMLINK_STATUS).map(c => c[1]);
  return { resolver, ui, statuses, tryBinary, fetchLatestBuild, downloadFile, extractZip };
}

beforeEach(() => {
  jest.clearAllMocks();
  Object.defineProperty(process, 'platform', { value: 'win32', configurable: true });
});

afterAll(() => {
  Object.defineProperty(process, 'platform', { value: originalPlatform, configurable: true });
});

describe('StreamlinkResolver managed copy', () => {
  it('uses the build recorded in active.json and marks the copy as managed', async () => {
    const { resolver } = setup();
    await expect(resolver.resolve()).resolves.toBe(OLD_EXE);
    expect(resolver.isManaged()).toBe(true);
    expect(resolver.streamlinkVersion).toBe('8.6.2');
  });

  it('does not manage (or ever update) a streamlink the user installed on PATH', async () => {
    const { resolver, tryBinary, fetchLatestBuild } = setup();
    tryBinary.mockResolvedValue('8.6.2'); // found on PATH
    await expect(resolver.resolve()).resolves.toBe('streamlink');
    expect(resolver.isManaged()).toBe(false);
    await expect(resolver.update()).resolves.toBeNull();
    expect(fetchLatestBuild).not.toHaveBeenCalled();
  });

  it('removes leftover build folders but keeps the active one', async () => {
    const { resolver } = setup();
    mockFs.readdirSync.mockReturnValue(['build-1', 'build-2', 'active.json'] as never);
    await resolver.resolve();
    expect(mockFs.rmSync).toHaveBeenCalledTimes(1);
    expect(mockFs.rmSync).toHaveBeenCalledWith(path.join(CACHE, 'build-2'), expect.anything());
  });

  it('only removes build-* folders while a pre-1.1.1 download (unknown layout) is active', async () => {
    const legacyExe = path.join(CACHE, 'streamlink-8.6.2', 'bin', 'streamlink.exe');
    const { resolver, tryBinary } = setup({ activeExe: null });
    tryBinary.mockImplementation(async bin => (bin === 'streamlink' ? null : '8.6.2'));
    jest.spyOn(resolver as unknown as Internals, 'findExe').mockReturnValue(legacyExe);
    mockFs.readdirSync.mockReturnValue(['streamlink-8.6.2', 'python311.dll', 'build-9'] as never);
    await expect(resolver.resolve()).resolves.toBe(legacyExe);
    expect(mockFs.rmSync).toHaveBeenCalledTimes(1);
    expect(mockFs.rmSync).toHaveBeenCalledWith(path.join(CACHE, 'build-9'), expect.anything());
  });
});

describe('StreamlinkResolver first install (no streamlink anywhere)', () => {
  it('downloads into a build folder with the full-width banner statuses, then manages the copy', async () => {
    const { resolver, statuses, tryBinary } = setup({ activeExe: null });
    tryBinary.mockImplementation(async bin => (bin === 'streamlink' ? null : '8.7.0'));
    jest.spyOn(resolver as unknown as Internals, 'findExe').mockImplementation(dir =>
      dir === CACHE ? null : path.join(dir, 'streamlink-8.7.0', 'bin', 'streamlink.exe'));

    const exe = await resolver.resolve();

    expect(exe).toMatch(/build-\d+[\\/]streamlink-8\.7\.0[\\/]bin[\\/]streamlink\.exe$/);
    expect(resolver.isManaged()).toBe(true);
    expect(statuses()).toEqual(expect.arrayContaining([
      { available: false, downloading: true, progress: 50 },
      { available: false, extracting: true, progress: 100 },
    ]));
    expect(statuses().some(s => s.updating)).toBe(false);
    expect(statuses().at(-1)).toEqual({ available: true, version: '8.7.0' });
  });
});

describe('StreamlinkResolver.update()', () => {
  it('installs a newer build in the background, reporting progress while the old copy stays usable', async () => {
    const { resolver, statuses } = setup();
    await resolver.resolve();

    const exe = await resolver.update();

    expect(exe).toMatch(/build-\d+[\\/]streamlink-8\.7\.0[\\/]bin[\\/]streamlink\.exe$/);
    expect(resolver.streamlinkVersion).toBe('8.7.0');
    const updating = statuses().filter(s => s.updating);
    expect(updating[0]).toEqual({ available: true, version: '8.6.2', updating: true, progress: 0 });
    expect(updating.map(s => s.progress)).toEqual([0, 0, 45, 90, 90, 100]);
    expect(updating.every(s => s.available && s.version === '8.6.2')).toBe(true);
    expect(statuses().at(-1)).toEqual({ available: true, version: '8.7.0' });
    expect(mockFs.writeFileSync).toHaveBeenCalledWith(path.join(CACHE, 'active.json'), JSON.stringify({ exe }));
  });

  it('does nothing when the latest Windows build is not newer (streamlink can release before its build)', async () => {
    const { resolver, downloadFile, statuses } = setup({ latest: '8.6.2' });
    await resolver.resolve();
    await expect(resolver.update()).resolves.toBeNull();
    expect(downloadFile).not.toHaveBeenCalled();
    expect(statuses().some(s => s.updating)).toBe(false);
  });

  it('keeps the current copy when the downloaded build does not run', async () => {
    const { resolver, statuses } = setup({ newVersion: null });
    await resolver.resolve();
    jest.spyOn(console, 'error').mockImplementation(() => {});

    await expect(resolver.update()).resolves.toBeNull();

    expect(resolver.streamlinkVersion).toBe('8.6.2');
    expect(mockFs.writeFileSync).not.toHaveBeenCalled();
    expect(statuses().at(-1)).toEqual({ available: true, version: '8.6.2' });
  });

  it('keeps the current copy when the download fails', async () => {
    const { resolver, downloadFile, statuses } = setup();
    await resolver.resolve();
    downloadFile.mockRejectedValue(new Error('network'));
    jest.spyOn(console, 'error').mockImplementation(() => {});

    await expect(resolver.update()).resolves.toBeNull();
    expect(statuses().at(-1)).toEqual({ available: true, version: '8.6.2' });
  });

  it('shares one update between concurrent calls', async () => {
    const { resolver, fetchLatestBuild } = setup();
    await resolver.resolve();
    const [a, b] = await Promise.all([resolver.update(), resolver.update()]);
    expect(a).toBe(b);
    expect(fetchLatestBuild).toHaveBeenCalledTimes(1);
    // ...and a later call checks again
    await resolver.update();
    expect(fetchLatestBuild).toHaveBeenCalledTimes(2);
  });
});
