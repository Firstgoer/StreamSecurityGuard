import { StreamlinkManager } from '../../src/main/streamlink-manager';
import { ChildProcess, execFile } from 'child_process';

jest.mock('child_process');

const mockExecFile = execFile as jest.MockedFunction<typeof execFile>;

// Helper: create a mock execFile that calls the callback synchronously
function mockExec(err: Error | null, stdout: string, stderr: string | undefined) {
  return ((_cmd: unknown, _args: unknown, _opts: unknown, cb: unknown) => {
    if (typeof cb === 'function') {
      (cb as (e: Error | null, o: string, s: string | undefined) => void)(err, stdout, stderr);
    }
    return {} as ChildProcess;
  }) as unknown as typeof execFile;
}

describe('StreamlinkManager — non-Windows', () => {
  let manager: StreamlinkManager;
  const originalPlatform = process.platform;

  beforeEach(() => {
    jest.clearAllMocks();
    Object.defineProperty(process, 'platform', { value: 'darwin', configurable: true });
    manager = new StreamlinkManager();
  });

  afterEach(async () => {
    Object.defineProperty(process, 'platform', { value: originalPlatform, configurable: true });
    await manager.killAll();
  });

  // ---- getHlsUrl ----

  it('getHlsUrl resolves with trimmed stdout URL', async () => {
    mockExecFile.mockImplementation(mockExec(null, 'https://video-edge.example.com/stream.m3u8\n', ''));
    const url = await manager.getHlsUrl('twitchuser', 'best');
    expect(url).toBe('https://video-edge.example.com/stream.m3u8');
  });

  it('getHlsUrl calls execFile with correct args (no lowLatency)', async () => {
    let capturedArgs: string[] = [];
    mockExecFile.mockImplementation(((_cmd: unknown, args: unknown, _opts: unknown, cb: unknown) => {
      capturedArgs = args as string[];
      if (typeof cb === 'function') (cb as (e: null, o: string, s: string) => void)(null, 'https://example.com/stream.m3u8\n', '');
      return {} as ChildProcess;
    }) as unknown as typeof execFile);

    await manager.getHlsUrl('mychannel', 'best');

    expect(capturedArgs).toContain('--stream-url');
    expect(capturedArgs).toContain('twitch.tv/mychannel');
    expect(capturedArgs).toContain('best');
    expect(capturedArgs).not.toContain('--twitch-low-latency');
  });

  it('getHlsUrl with lowLatency=true passes --twitch-low-latency arg', async () => {
    let capturedArgs: string[] = [];
    mockExecFile.mockImplementation(((_cmd: unknown, args: unknown, _opts: unknown, cb: unknown) => {
      capturedArgs = args as string[];
      if (typeof cb === 'function') (cb as (e: null, o: string, s: string) => void)(null, 'https://example.com/stream.m3u8\n', '');
      return {} as ChildProcess;
    }) as unknown as typeof execFile);

    await manager.getHlsUrl('channel', 'best', true);
    expect(capturedArgs).toContain('--twitch-low-latency');
  });

  it('getHlsUrl quality other than best/worst gets ,best appended', async () => {
    let capturedArgs: string[] = [];
    mockExecFile.mockImplementation(((_cmd: unknown, args: unknown, _opts: unknown, cb: unknown) => {
      capturedArgs = args as string[];
      if (typeof cb === 'function') (cb as (e: null, o: string, s: string) => void)(null, 'https://example.com/stream.m3u8\n', '');
      return {} as ChildProcess;
    }) as unknown as typeof execFile);

    await manager.getHlsUrl('channel', '720p60');
    expect(capturedArgs).toContain('720p60,best');
    expect(capturedArgs).not.toContain('720p60');
  });

  it('getHlsUrl quality "worst" is passed unchanged (no ,best append)', async () => {
    let capturedArgs: string[] = [];
    mockExecFile.mockImplementation(((_cmd: unknown, args: unknown, _opts: unknown, cb: unknown) => {
      capturedArgs = args as string[];
      if (typeof cb === 'function') (cb as (e: null, o: string, s: string) => void)(null, 'https://example.com/stream.m3u8\n', '');
      return {} as ChildProcess;
    }) as unknown as typeof execFile);

    await manager.getHlsUrl('channel', 'worst');
    expect(capturedArgs).toContain('worst');
    expect(capturedArgs).not.toContain('worst,best');
  });

  // ---- runStreamlink error paths ----

  it('runStreamlink with code=1 and "unauthorized" in stderr rejects UNAUTHORIZED', async () => {
    const err = Object.assign(new Error('exited'), { code: 1 });
    mockExecFile.mockImplementation(mockExec(err, '', 'error: Unauthorized: The "Authorization" token is invalid'));
    await expect(manager.getHlsUrl('channel', 'best')).rejects.toThrow('UNAUTHORIZED');
  });

  it('runStreamlink with code=1 and network-related stderr rejects NETWORK_ERROR', async () => {
    const err = Object.assign(new Error('exited'), { code: 1 });
    mockExecFile.mockImplementation(mockExec(err, '', 'error: NameResolutionError: Failed to resolve twitch.tv'));
    await expect(manager.getHlsUrl('channel', 'best')).rejects.toThrow('NETWORK_ERROR');
  });

  it('runStreamlink with code=1 and "No plugin can handle URL" rejects NOT_FOUND', async () => {
    const err = Object.assign(new Error('exited'), { code: 1 });
    mockExecFile.mockImplementation(mockExec(err, '', 'error: No plugin can handle URL: twitch.tv/a b'));
    await expect(manager.getHlsUrl('a b', 'best')).rejects.toThrow('NOT_FOUND');
  });

  it('runStreamlink with code=1 and no special stderr rejects STREAM_OFFLINE', async () => {
    const err = Object.assign(new Error('exited'), { code: 1 });
    mockExecFile.mockImplementation(mockExec(err, '', 'No playable streams found on this URL: twitch.tv/channel'));
    await expect(manager.getHlsUrl('channel', 'best')).rejects.toThrow('STREAM_OFFLINE');
  });

  it('runStreamlink with code=1 and undefined stderr rejects STREAM_OFFLINE', async () => {
    const err = Object.assign(new Error('exited'), { code: 1 });
    // undefined stderr exercises the optional-chaining branch on line 82
    mockExecFile.mockImplementation(mockExec(err, '', undefined));
    await expect(manager.getHlsUrl('channel', 'best')).rejects.toThrow('STREAM_OFFLINE');
  });

  it('runStreamlink success path resolves with trimmed url', async () => {
    mockExecFile.mockImplementation(mockExec(null, 'https://cdn.example.com/hls.m3u8\n', ''));
    const url = await manager.getHlsUrl('channel', 'best');
    expect(url).toBe('https://cdn.example.com/hls.m3u8');
  });

  it('runStreamlink rejects when stdout does not start with http (bad output)', async () => {
    mockExecFile.mockImplementation(mockExec(null, 'error: something unexpected\n', ''));
    await expect(manager.getHlsUrl('channel', 'best')).rejects.toThrow(/Bad output/);
  });

  it('runStreamlink rejects with Bad output using stderr when stdout is empty', async () => {
    // Empty stdout → url || stderr branch uses stderr value
    mockExecFile.mockImplementation(mockExec(null, '', 'some stderr message'));
    await expect(manager.getHlsUrl('channel', 'best')).rejects.toThrow(/Bad output/);
  });

  it('runStreamlink with error code != 1 rejects with the original error', async () => {
    const err = Object.assign(new Error('killed'), { code: 2 });
    mockExecFile.mockImplementation(mockExec(err, '', ''));
    await expect(manager.getHlsUrl('channel', 'best')).rejects.toThrow('killed');
  });

  // ---- listQualities ----

  it('listQualities parses JSON response and strips parenthetical suffixes', async () => {
    const data = {
      streams: {
        'best': {},
        '1080p60 (source)': {},
        '720p60': {},
        '480p (some tag)': {},
        'worst': {},
      },
    };
    mockExecFile.mockImplementation(mockExec(null, JSON.stringify(data), ''));

    const qualities = await manager.listQualities('channel');
    expect(qualities).toContain('best');
    expect(qualities).toContain('1080p60');
    expect(qualities).toContain('720p60');
    expect(qualities).toContain('480p');
    expect(qualities).toContain('worst');
    expect(qualities).not.toContain('1080p60 (source)');
    expect(qualities).not.toContain('480p (some tag)');
  });

  it('listQualities deduplicates after stripping parenthetical suffixes', async () => {
    const data = {
      streams: { '720p60': {}, '720p60 (source)': {} },
    };
    mockExecFile.mockImplementation(mockExec(null, JSON.stringify(data), ''));

    const qualities = await manager.listQualities('channel');
    expect(qualities).toEqual(['720p60']);
  });

  it('listQualities returns [] on execFile error', async () => {
    const err = new Error('streamlink error');
    mockExecFile.mockImplementation(mockExec(err, '', 'some error'));

    const qualities = await manager.listQualities('channel');
    expect(qualities).toEqual([]);
  });

  it('listQualities returns [] on JSON parse error', async () => {
    mockExecFile.mockImplementation(mockExec(null, 'not-valid-json', ''));
    const qualities = await manager.listQualities('channel');
    expect(qualities).toEqual([]);
  });

  it('listQualities returns [] when streams key is missing', async () => {
    mockExecFile.mockImplementation(mockExec(null, JSON.stringify({}), ''));
    const qualities = await manager.listQualities('channel');
    expect(qualities).toEqual([]);
  });

  // ---- killSlot / killAll ----

  it('killSlot kills the process for the slot when the slot is registered', () => {
    const mockKill = jest.fn();
    const mockProc = { kill: mockKill } as unknown as ChildProcess;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (manager as any).processes.set(3, mockProc);

    manager.killSlot(3);
    expect(mockKill).toHaveBeenCalledTimes(1);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect((manager as any).processes.has(3)).toBe(false);
  });

  it('killSlot is a no-op for unknown slot', () => {
    expect(() => manager.killSlot(99)).not.toThrow();
  });

  it('killAll kills all registered processes', async () => {
    const kill1 = jest.fn();
    const kill2 = jest.fn();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (manager as any).processes.set(0, { kill: kill1 } as unknown as ChildProcess);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (manager as any).processes.set(1, { kill: kill2 } as unknown as ChildProcess);

    await manager.killAll();
    expect(kill1).toHaveBeenCalledTimes(1);
    expect(kill2).toHaveBeenCalledTimes(1);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect((manager as any).processes.size).toBe(0);
  });

  // ---- per-slot process tracking ----

  // execFile that, like the real one, returns a child at once and answers later via finish().
  function deferredExec() {
    const runs: { proc: { kill: jest.Mock }; args: string[]; finish: (err: Error | null, out: string, errOut?: string) => void }[] = [];
    mockExecFile.mockImplementation(((_cmd: unknown, args: unknown, _opts: unknown, cb: unknown) => {
      const proc = { kill: jest.fn() };
      runs.push({ proc, args: args as string[], finish: (e, o, se = '') => (cb as (e: Error | null, o: string, s: string) => void)(e, o, se) });
      return proc as unknown as ChildProcess;
    }) as unknown as typeof execFile);
    return runs;
  }
  const flush = () => new Promise(r => setImmediate(r));

  it('getHlsUrl with a slot tracks its process, so killSlot kills it and its late result is dropped', async () => {
    const runs = deferredExec();
    const p = manager.getHlsUrl('ch', 'best', false, 2);
    await flush();
    expect(runs).toHaveLength(1);
    manager.killSlot(2);
    expect(runs[0].proc.kill).toHaveBeenCalledTimes(1);
    runs[0].finish(null, 'https://late.example/stream.m3u8\n');
    await expect(p).rejects.toThrow('CANCELLED');
  });

  it('a new start on the same slot kills the previous run; only the new result counts', async () => {
    const runs = deferredExec();
    const first = manager.getHlsUrl('a', 'best', false, 0);
    await flush();
    const second = manager.getHlsUrl('b', 'best', false, 0);
    await flush();
    expect(runs[0].proc.kill).toHaveBeenCalledTimes(1);
    runs[1].finish(null, 'https://b.example/stream.m3u8\n');
    runs[0].finish(null, 'https://a.example/stream.m3u8\n');
    await expect(second).resolves.toBe('https://b.example/stream.m3u8');
    await expect(first).rejects.toThrow('CANCELLED');
    // Finished runs are forgotten: killing the slot now has nothing to kill.
    manager.killSlot(0);
    expect(runs[1].proc.kill).not.toHaveBeenCalled();
  });

  it('other slots are not touched by a slot restart or kill', async () => {
    const runs = deferredExec();
    const p1 = manager.getHlsUrl('a', 'best', false, 1);
    await flush();
    manager.getHlsUrl('b', 'best', false, 3).catch(() => undefined);
    await flush();
    manager.killSlot(3);
    expect(runs[0].proc.kill).not.toHaveBeenCalled();
    runs[0].finish(null, 'https://a.example/stream.m3u8\n');
    await expect(p1).resolves.toBe('https://a.example/stream.m3u8');
  });

  it('a failed run on a slot still reports its error and is forgotten', async () => {
    const runs = deferredExec();
    const p = manager.getHlsUrl('ch', 'best', false, 0);
    await flush();
    runs[0].finish(Object.assign(new Error('exit 1'), { code: 1 }), '', 'error: No playable streams found');
    await expect(p).rejects.toThrow('STREAM_OFFLINE');
    manager.killSlot(0);
    expect(runs[0].proc.kill).not.toHaveBeenCalled();
  });

  it('killAll kills the running process of every slot', async () => {
    const runs = deferredExec();
    const ps = [manager.getHlsUrl('a', 'best', false, 0), manager.getHlsUrl('b', 'best', false, 1)];
    await flush();
    await manager.killAll();
    expect(runs.map(r => r.proc.kill.mock.calls.length)).toEqual([1, 1]);
    runs.forEach(r => r.finish(null, 'https://x.example/s.m3u8\n'));
    for (const p of ps) await expect(p).rejects.toThrow('CANCELLED');
  });

  it('streamlink never gets a Twitch token argument', async () => {
    const runs = deferredExec();
    const p = manager.getHlsUrl('ch', 'best', true, 0);
    await flush();
    expect(runs[0].args.join(' ')).not.toMatch(/api-header|oauth|authorization/i);
    runs[0].finish(null, 'https://x.example/s.m3u8\n');
    await p;
  });

  // ---- setBinaryPath on non-Windows ----

  it('setBinaryPath on non-Windows updates binary without throwing (markReady is no-op)', () => {
    expect(() => manager.setBinaryPath('/usr/local/bin/streamlink')).not.toThrow();
  });

  // ---- env — non-Windows paths ----

  it('env includes macOS-specific paths on darwin', async () => {
    let capturedEnv: NodeJS.ProcessEnv | undefined;
    mockExecFile.mockImplementation(((_cmd: unknown, _args: unknown, opts: unknown, cb: unknown) => {
      capturedEnv = (opts as { env?: NodeJS.ProcessEnv }).env;
      if (typeof cb === 'function') (cb as (e: null, o: string, s: string) => void)(null, 'https://example.com/stream.m3u8\n', '');
      return {} as ChildProcess;
    }) as unknown as typeof execFile);

    await manager.getHlsUrl('channel', 'best');
    expect(capturedEnv?.PATH).toContain('/opt/homebrew/bin');
    expect(capturedEnv?.PATH).toContain('/usr/local/bin');
  });
});

describe('StreamlinkManager — Windows platform', () => {
  const originalPlatform = process.platform;
  const originalLocalAppData = process.env.LOCALAPPDATA;
  const originalAppData = process.env.APPDATA;
  const originalUserProfile = process.env.USERPROFILE;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.LOCALAPPDATA = 'C:\\Users\\Test\\AppData\\Local';
    process.env.APPDATA = 'C:\\Users\\Test\\AppData\\Roaming';
    process.env.USERPROFILE = 'C:\\Users\\Test';
    Object.defineProperty(process, 'platform', { value: 'win32', configurable: true });
  });

  afterEach(() => {
    Object.defineProperty(process, 'platform', { value: originalPlatform, configurable: true });
    process.env.LOCALAPPDATA = originalLocalAppData;
    process.env.APPDATA = originalAppData;
    process.env.USERPROFILE = originalUserProfile;
  });

  it('binaryReady is a deferred promise until setBinaryPath is called', async () => {
    const manager = new StreamlinkManager();
    let resolved = false;

    mockExecFile.mockImplementation(((_cmd: unknown, _args: unknown, _opts: unknown, cb: unknown) => {
      if (typeof cb === 'function') (cb as (e: null, o: string, s: string) => void)(null, 'https://example.com/stream.m3u8\n', '');
      return {} as ChildProcess;
    }) as unknown as typeof execFile);

    const promise = manager.getHlsUrl('channel', 'best').then(url => {
      resolved = true;
      return url;
    });

    await new Promise(r => setTimeout(r, 10));
    expect(resolved).toBe(false);

    manager.setBinaryPath('C:\\path\\to\\streamlink.exe');

    const url = await promise;
    expect(resolved).toBe(true);
    expect(url).toBe('https://example.com/stream.m3u8');

    await manager.killAll();
  });

  it('a slot killed while waiting for the binary never spawns streamlink', async () => {
    const manager = new StreamlinkManager();
    const p = manager.getHlsUrl('channel', 'best', false, 0);
    manager.killSlot(0);
    manager.setBinaryPath('C:\\path\\to\\streamlink.exe');
    await expect(p).rejects.toThrow('CANCELLED');
    expect(mockExecFile).not.toHaveBeenCalled();
  });

  it('setBinaryPath updates the binary path used for execFile', async () => {
    const manager = new StreamlinkManager();
    let capturedCmd: string | undefined;

    mockExecFile.mockImplementation(((cmd: unknown, _args: unknown, _opts: unknown, cb: unknown) => {
      capturedCmd = cmd as string;
      if (typeof cb === 'function') (cb as (e: null, o: string, s: string) => void)(null, 'https://example.com/stream.m3u8\n', '');
      return {} as ChildProcess;
    }) as unknown as typeof execFile);

    manager.setBinaryPath('C:\\path\\to\\streamlink.exe');
    await manager.getHlsUrl('channel', 'best');

    expect(capturedCmd).toBe('C:\\path\\to\\streamlink.exe');

    await manager.killAll();
  });

  it('env includes Windows-specific Python script paths', async () => {
    const manager = new StreamlinkManager();
    let capturedEnv: NodeJS.ProcessEnv | undefined;

    mockExecFile.mockImplementation(((_cmd: unknown, _args: unknown, opts: unknown, cb: unknown) => {
      capturedEnv = (opts as { env?: NodeJS.ProcessEnv }).env;
      if (typeof cb === 'function') (cb as (e: null, o: string, s: string) => void)(null, 'https://example.com/stream.m3u8\n', '');
      return {} as ChildProcess;
    }) as unknown as typeof execFile);

    manager.setBinaryPath('streamlink');
    await manager.getHlsUrl('channel', 'best');

    expect(capturedEnv?.PATH).toContain('Python313\\Scripts');
    expect(capturedEnv?.PATH).toContain('Python312\\Scripts');
    expect(capturedEnv?.PATH).toContain('Python311\\Scripts');
    expect(capturedEnv?.PATH).toContain('Python310\\Scripts');
    expect(capturedEnv?.PATH).toContain('Python\\Scripts');
    expect(capturedEnv?.PATH).toContain('\\.local\\bin');
    expect(capturedEnv?.PATH).toContain(';');

    await manager.killAll();
  });
});
