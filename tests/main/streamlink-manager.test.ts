import { StreamlinkManager, parseStreamlinkJson, playbackUrl, type ResolvedStream } from '../../src/main/streamlink-manager';
import { ChildProcess, execFile } from 'child_process';

jest.mock('child_process');

const mockExecFile = execFile as jest.MockedFunction<typeof execFile>;

const MASTER = 'https://usher.ttvnw.net/api/v2/channel/hls/ch.m3u8?sig=x';
/** What `streamlink --json twitch.tv/<channel>` prints for a live channel (trimmed). */
function liveJson(opts: { master?: boolean; url?: string } = {}): string {
  const { master = true, url = 'https://euc11.playlist.ttvnw.net/v1/playlist/best.m3u8' } = opts;
  const stream = (u: string) => ({ type: 'hls', url: u, headers: {}, ...(master ? { master: MASTER } : {}) });
  return JSON.stringify({
    plugin: 'twitch',
    metadata: { id: '1', author: 'Ch', category: 'Just Chatting', title: '  Hello world  ' },
    streams: {
      audio_only: stream('https://x.ttvnw.net/audio.m3u8'),
      '160p': stream('https://x.ttvnw.net/160p.m3u8'),
      '480p': stream('https://x.ttvnw.net/480p.m3u8'),
      '720p60': stream('https://x.ttvnw.net/720p60.m3u8'),
      '1080p60 (source)': stream(url),
      worst: stream('https://x.ttvnw.net/160p.m3u8'),
      best: stream(url),
    },
  });
}
const OK = liveJson();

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

  // ---- resolve ----

  it('resolve returns the multivariant playlist, every rendition and the metadata from one --json run', async () => {
    mockExecFile.mockImplementation(mockExec(null, OK, ''));
    const r = await manager.resolve('twitchuser');
    expect(mockExecFile).toHaveBeenCalledTimes(1);
    expect(r.master).toBe(MASTER);
    expect(r.streams['1080p60']).toBe('https://euc11.playlist.ttvnw.net/v1/playlist/best.m3u8');
    expect(r.qualities).toEqual(['1080p60', '720p60', '480p', '160p']);
    expect(r.meta).toEqual({ title: 'Hello world', category: 'Just Chatting', author: 'Ch' });
  });

  it('resolve runs streamlink --json for the channel (no low latency)', async () => {
    let capturedArgs: string[] = [];
    let capturedOpts: { maxBuffer?: number } = {};
    mockExecFile.mockImplementation(((_cmd: unknown, args: unknown, opts: unknown, cb: unknown) => {
      capturedArgs = args as string[];
      capturedOpts = opts as { maxBuffer?: number };
      if (typeof cb === 'function') (cb as (e: null, o: string, s: string) => void)(null, OK, '');
      return {} as ChildProcess;
    }) as unknown as typeof execFile);

    await manager.resolve('mychannel');
    expect(capturedArgs).toEqual(['--json', 'twitch.tv/mychannel']);
    expect(capturedOpts.maxBuffer).toBeGreaterThan(1024 * 1024);
  });

  it('resolve with lowLatency=true passes --twitch-low-latency', async () => {
    let capturedArgs: string[] = [];
    mockExecFile.mockImplementation(((_cmd: unknown, args: unknown, _opts: unknown, cb: unknown) => {
      capturedArgs = args as string[];
      if (typeof cb === 'function') (cb as (e: null, o: string, s: string) => void)(null, OK, '');
      return {} as ChildProcess;
    }) as unknown as typeof execFile);

    await manager.resolve('channel', true);
    expect(capturedArgs).toContain('--twitch-low-latency');
  });

  // ---- error paths (exit code 1: the message is on stdout as JSON, or on stderr) ----

  const exit1 = () => Object.assign(new Error('exited'), { code: 1 });
  const jsonErr = (msg: string) => JSON.stringify({ error: msg });

  it('code 1 with "unauthorized" rejects UNAUTHORIZED (stderr or the JSON error)', async () => {
    mockExecFile.mockImplementation(mockExec(exit1(), '', 'error: Unauthorized: The "Authorization" token is invalid'));
    await expect(manager.resolve('channel')).rejects.toThrow('UNAUTHORIZED');
    mockExecFile.mockImplementation(mockExec(exit1(), jsonErr('Unauthorized: The "Authorization" token is invalid'), ''));
    await expect(manager.resolve('channel')).rejects.toThrow('UNAUTHORIZED');
  });

  it('code 1 with a network failure rejects NETWORK_ERROR', async () => {
    mockExecFile.mockImplementation(mockExec(exit1(), jsonErr('Unable to open URL: https://gql.twitch.tv (NameResolutionError)'), ''));
    await expect(manager.resolve('channel')).rejects.toThrow('NETWORK_ERROR');
  });

  it('code 1 with "No plugin can handle URL" rejects NOT_FOUND', async () => {
    mockExecFile.mockImplementation(mockExec(exit1(), jsonErr('No plugin can handle URL: twitch.tv/a b'), ''));
    await expect(manager.resolve('a b')).rejects.toThrow('NOT_FOUND');
  });

  it('code 1 otherwise rejects STREAM_OFFLINE (also with no output at all)', async () => {
    mockExecFile.mockImplementation(mockExec(exit1(), jsonErr('No playable streams found on this URL: twitch.tv/channel'), ''));
    await expect(manager.resolve('channel')).rejects.toThrow('STREAM_OFFLINE');
    mockExecFile.mockImplementation(mockExec(exit1(), undefined as unknown as string, undefined));
    await expect(manager.resolve('channel')).rejects.toThrow('STREAM_OFFLINE');
    mockExecFile.mockImplementation(mockExec(exit1(), JSON.stringify({ error: 42 }), ''));
    await expect(manager.resolve('channel')).rejects.toThrow('STREAM_OFFLINE');
  });

  it('output that is not a stream list rejects with Bad output', async () => {
    mockExecFile.mockImplementation(mockExec(null, 'error: something unexpected\n', ''));
    await expect(manager.resolve('channel')).rejects.toThrow(/Bad output/);
    mockExecFile.mockImplementation(mockExec(null, JSON.stringify({ streams: {} }), 'warn'));
    await expect(manager.resolve('channel')).rejects.toThrow(/Bad output/);
  });

  it('a non-1 exit code rejects with the original error', async () => {
    const err = Object.assign(new Error('killed'), { code: 2 });
    mockExecFile.mockImplementation(mockExec(err, '', ''));
    await expect(manager.resolve('channel')).rejects.toThrow('killed');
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
    const p = manager.resolve('ch', false, 2);
    await flush();
    expect(runs).toHaveLength(1);
    manager.killSlot(2);
    expect(runs[0].proc.kill).toHaveBeenCalledTimes(1);
    runs[0].finish(null, OK);
    await expect(p).rejects.toThrow('CANCELLED');
  });

  it('a new start on the same slot kills the previous run; only the new result counts', async () => {
    const runs = deferredExec();
    const first = manager.resolve('a', false, 0);
    await flush();
    const second = manager.resolve('b', false, 0);
    await flush();
    expect(runs[0].proc.kill).toHaveBeenCalledTimes(1);
    runs[1].finish(null, liveJson({ url: 'https://b.ttvnw.net/best.m3u8' }));
    runs[0].finish(null, OK);
    await expect(second).resolves.toMatchObject({ streams: { best: 'https://b.ttvnw.net/best.m3u8' } });
    await expect(first).rejects.toThrow('CANCELLED');
    // Finished runs are forgotten: killing the slot now has nothing to kill.
    manager.killSlot(0);
    expect(runs[1].proc.kill).not.toHaveBeenCalled();
  });

  it('other slots are not touched by a slot restart or kill', async () => {
    const runs = deferredExec();
    const p1 = manager.resolve('a', false, 1);
    await flush();
    manager.resolve('b', false, 3).catch(() => undefined);
    await flush();
    manager.killSlot(3);
    expect(runs[0].proc.kill).not.toHaveBeenCalled();
    runs[0].finish(null, OK);
    await expect(p1).resolves.toMatchObject({ master: MASTER });
  });

  it('a failed run on a slot still reports its error and is forgotten', async () => {
    const runs = deferredExec();
    const p = manager.resolve('ch', false, 0);
    await flush();
    runs[0].finish(Object.assign(new Error('exit 1'), { code: 1 }), '', 'error: No playable streams found');
    await expect(p).rejects.toThrow('STREAM_OFFLINE');
    manager.killSlot(0);
    expect(runs[0].proc.kill).not.toHaveBeenCalled();
  });

  it('killAll kills the running process of every slot', async () => {
    const runs = deferredExec();
    const ps = [manager.resolve('a', false, 0), manager.resolve('b', false, 1)];
    await flush();
    await manager.killAll();
    expect(runs.map(r => r.proc.kill.mock.calls.length)).toEqual([1, 1]);
    runs.forEach(r => r.finish(null, OK));
    for (const p of ps) await expect(p).rejects.toThrow('CANCELLED');
  });

  it('streamlink never gets a Twitch token argument', async () => {
    const runs = deferredExec();
    const p = manager.resolve('ch', true, 0);
    await flush();
    expect(runs[0].args.join(' ')).not.toMatch(/api-header|oauth|authorization/i);
    runs[0].finish(null, OK);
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
      if (typeof cb === 'function') (cb as (e: null, o: string, s: string) => void)(null, OK, '');
      return {} as ChildProcess;
    }) as unknown as typeof execFile);

    await manager.resolve('channel');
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
      if (typeof cb === 'function') (cb as (e: null, o: string, s: string) => void)(null, OK, '');
      return {} as ChildProcess;
    }) as unknown as typeof execFile);

    const promise = manager.resolve('channel').then(r => {
      resolved = true;
      return r;
    });

    await new Promise(r => setTimeout(r, 10));
    expect(resolved).toBe(false);

    manager.setBinaryPath('C:\\path\\to\\streamlink.exe');

    const r = await promise;
    expect(resolved).toBe(true);
    expect(r.master).toBe(MASTER);

    await manager.killAll();
  });

  it('a slot killed while waiting for the binary never spawns streamlink', async () => {
    const manager = new StreamlinkManager();
    const p = manager.resolve('channel', false, 0);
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
      if (typeof cb === 'function') (cb as (e: null, o: string, s: string) => void)(null, OK, '');
      return {} as ChildProcess;
    }) as unknown as typeof execFile);

    manager.setBinaryPath('C:\\path\\to\\streamlink.exe');
    await manager.resolve('channel');

    expect(capturedCmd).toBe('C:\\path\\to\\streamlink.exe');

    await manager.killAll();
  });

  it('env includes Windows-specific Python script paths', async () => {
    const manager = new StreamlinkManager();
    let capturedEnv: NodeJS.ProcessEnv | undefined;

    mockExecFile.mockImplementation(((_cmd: unknown, _args: unknown, opts: unknown, cb: unknown) => {
      capturedEnv = (opts as { env?: NodeJS.ProcessEnv }).env;
      if (typeof cb === 'function') (cb as (e: null, o: string, s: string) => void)(null, OK, '');
      return {} as ChildProcess;
    }) as unknown as typeof execFile);

    manager.setBinaryPath('streamlink');
    await manager.resolve('channel');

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

describe('parseStreamlinkJson / playbackUrl', () => {
  const resolvedWithout = (): ResolvedStream => parseStreamlinkJson(liveJson({ master: false }));

  it('without a master playlist keeps every rendition URL and empty metadata stays empty', () => {
    const r = parseStreamlinkJson(JSON.stringify({ streams: { best: { url: 'https://a.ttvnw.net/b.m3u8' }, bad: { url: 'ftp://x' }, n: null } }));
    expect(r).toEqual({ master: null, streams: { best: 'https://a.ttvnw.net/b.m3u8' }, qualities: [], meta: { title: '', category: '', author: '' } });
  });

  it('a master playlist is played whatever the quality', () => {
    const r = parseStreamlinkJson(OK);
    for (const q of ['auto', 'match', 'best', 'worst', '480p'] as const) {
      expect(playbackUrl(r, q)).toEqual({ url: MASTER, master: true });
    }
  });

  it('without one: the rendition itself, else the nearest lower, else best', () => {
    const r = resolvedWithout();
    expect(playbackUrl(r, '720p60')).toEqual({ url: 'https://x.ttvnw.net/720p60.m3u8', master: false });
    expect(playbackUrl(r, 'worst').url).toBe('https://x.ttvnw.net/160p.m3u8');
    expect(playbackUrl(r, '720p').url).toBe('https://x.ttvnw.net/480p.m3u8');
    expect(playbackUrl(r, '720p30').url).toBe('https://x.ttvnw.net/480p.m3u8');
    expect(playbackUrl(r, '144p').url).toBe(r.streams.best);
    expect(playbackUrl(r, 'auto').url).toBe(r.streams.best);
    expect(playbackUrl(r, 'match').url).toBe(r.streams.best);
  });

  it('with no best stream falls back to any rendition', () => {
    const r = parseStreamlinkJson(JSON.stringify({ streams: { '480p': { url: 'https://a.ttvnw.net/480.m3u8' } } }));
    expect(playbackUrl(r, 'auto').url).toBe('https://a.ttvnw.net/480.m3u8');
  });
});
