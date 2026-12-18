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

  // ---- setToken / setBinaryPath on non-Windows ----

  it('setToken stores the token (verified indirectly via no throw)', () => {
    expect(() => manager.setToken('oauth:abc123')).not.toThrow();
  });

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
