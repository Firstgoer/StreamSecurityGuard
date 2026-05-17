import { StreamlinkManager } from '../../src/main/streamlink-manager';

jest.mock('child_process');

import { execFile } from 'child_process';

const mockExecFile = execFile as jest.MockedFunction<typeof execFile>;

describe('StreamlinkManager', () => {
  let manager: StreamlinkManager;

  beforeEach(() => {
    jest.clearAllMocks();
    manager = new StreamlinkManager();
  });

  afterEach(async () => {
    await manager.killAll();
  });

  it('getHlsUrl resolves with trimmed stdout URL', async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    mockExecFile.mockImplementation((_cmd: any, _args: any, _opts: any, cb: any) => {
      cb(null, 'https://video-edge.example.com/stream.m3u8\n', '');
      return {} as any; // eslint-disable-line @typescript-eslint/no-explicit-any
    });

    const url = await manager.getHlsUrl('twitchuser', 'best');
    expect(url).toBe('https://video-edge.example.com/stream.m3u8');
  });

  it('getHlsUrl rejects when streamlink exits with a generic error', async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    mockExecFile.mockImplementation((_cmd: any, _args: any, _opts: any, cb: any) => {
      cb(new Error('No playable streams'), '', 'error output');
      return {} as any; // eslint-disable-line @typescript-eslint/no-explicit-any
    });

    await expect(
      manager.getHlsUrl('offlinechannel', 'best')
    ).rejects.toThrow('No playable streams');
  });

  it('passes --twitch-low-latency when lowLatency is true', async () => {
    let capturedArgs: string[] = [];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    mockExecFile.mockImplementation((_cmd: any, args: any, _opts: any, cb: any) => {
      capturedArgs = args;
      cb(null, 'https://example.com/stream.m3u8\n', '');
      return {} as any; // eslint-disable-line @typescript-eslint/no-explicit-any
    });

    await manager.getHlsUrl('channel', 'best', true);
    expect(capturedArgs).toContain('--twitch-low-latency');
  });

  it('does not pass --twitch-low-latency when lowLatency is false', async () => {
    let capturedArgs: string[] = [];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    mockExecFile.mockImplementation((_cmd: any, args: any, _opts: any, cb: any) => {
      capturedArgs = args;
      cb(null, 'https://example.com/stream.m3u8\n', '');
      return {} as any; // eslint-disable-line @typescript-eslint/no-explicit-any
    });

    await manager.getHlsUrl('channel', 'best', false);
    expect(capturedArgs).not.toContain('--twitch-low-latency');
  });

  it('killSlot is a no-op for unknown slot', () => {
    expect(() => manager.killSlot(99)).not.toThrow();
  });
});
