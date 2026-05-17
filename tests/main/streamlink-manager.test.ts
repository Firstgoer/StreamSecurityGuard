import { StreamlinkManager } from '../../src/main/streamlink-manager';

jest.mock('child_process');

import {ChildProcess, execFile} from 'child_process';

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
    mockExecFile.mockImplementation((_cmd, _args, _opts, cb) => {
      if (!cb) {
        return {} as ChildProcess;
      }
      cb(null, 'https://video-edge.example.com/stream.m3u8\n', '');
      return {} as ChildProcess;
    });

    const url = await manager.getHlsUrl('twitchuser', 'best');
    expect(url).toBe('https://video-edge.example.com/stream.m3u8');
  });

  it('getHlsUrl rejects when streamlink exits with a generic error', async () => {
    mockExecFile.mockImplementation((_cmd, _args, _opts, cb) => {
      if (!cb) {
        return {} as ChildProcess;
      }
      cb(new Error('No playable streams'), '', 'error output');
      return {} as ChildProcess
    });

    await expect(
      manager.getHlsUrl('offlinechannel', 'best')
    ).rejects.toThrow('No playable streams');
  });

  it('passes --twitch-low-latency when lowLatency is true', async () => {
    let capturedArgs: string[] = [];
    
    mockExecFile.mockImplementation((_cmd, args, _opts, cb) => {
      capturedArgs = args as string[];
      if (!cb) {
        return {} as ChildProcess;
      }
      cb(null, 'https://example.com/stream.m3u8\n', '');
      return {} as ChildProcess
    });

    await manager.getHlsUrl('channel', 'best', true);
    expect(capturedArgs).toContain('--twitch-low-latency');
  });

  it('does not pass --twitch-low-latency when lowLatency is false', async () => {
    let capturedArgs: string[] = [];
    
    mockExecFile.mockImplementation((_cmd, args, _opts, cb) => {
      capturedArgs = args as string[];
      if (!cb) {
        return {} as ChildProcess;
      }
      cb(null, 'https://example.com/stream.m3u8\n', '');
      return {}  as ChildProcess
    });

    await manager.getHlsUrl('channel', 'best', false);
    expect(capturedArgs).not.toContain('--twitch-low-latency');
  });

  it('killSlot is a no-op for unknown slot', () => {
    expect(() => manager.killSlot(99)).not.toThrow();
  });
});
