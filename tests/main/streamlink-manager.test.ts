import { StreamlinkManager } from '../../src/main/streamlink-manager';

// Mock child_process and fs/promises
jest.mock('child_process');
jest.mock('fs/promises');

import { execFile } from 'child_process';
import * as fsPromises from 'fs/promises';

const mockExecFile = execFile as jest.MockedFunction<typeof execFile>;
const mockWriteFile = fsPromises.writeFile as jest.MockedFunction<typeof fsPromises.writeFile>;
const mockUnlink = fsPromises.unlink as jest.MockedFunction<typeof fsPromises.unlink>;

describe('StreamlinkManager', () => {
  let manager: StreamlinkManager;

  beforeEach(() => {
    jest.clearAllMocks();
    mockWriteFile.mockResolvedValue(undefined);
    mockUnlink.mockResolvedValue(undefined);
    manager = new StreamlinkManager();
  });

  afterEach(async () => {
    await manager.killAll();
  });

  it('getHlsUrl resolves with trimmed stdout URL', async () => {
    mockExecFile.mockImplementation((_cmd: any, _args: any, _opts: any, cb: any) => {
      cb(null, 'https://video-edge.example.com/stream.m3u8\n', '');
      return {} as any;
    });

    const url = await manager.getHlsUrl('twitchuser', 'best', 'oauth-token-123');
    expect(url).toBe('https://video-edge.example.com/stream.m3u8');
  });

  it('getHlsUrl rejects if streamlink exits with error', async () => {
    mockExecFile.mockImplementation((_cmd: any, _args: any, _opts: any, cb: any) => {
      cb(new Error('No playable streams'), '', 'error output');
      return {} as any;
    });

    await expect(
      manager.getHlsUrl('offlinechannel', 'best', 'token')
    ).rejects.toThrow('No playable streams');
  });

  it('getHlsUrl writes temp config file and deletes it after', async () => {
    mockExecFile.mockImplementation((_cmd: any, _args: any, _opts: any, cb: any) => {
      cb(null, 'https://example.com/stream.m3u8\n', '');
      return {} as any;
    });

    await manager.getHlsUrl('channel', 'best', 'mytoken');
    expect(mockWriteFile).toHaveBeenCalledTimes(1);
    const [, content] = mockWriteFile.mock.calls[0];
    expect(content).toContain('Authorization=OAuth mytoken');
    expect(mockUnlink).toHaveBeenCalledTimes(1);
  });

  it('killSlot is a no-op for unknown slot', () => {
    expect(() => manager.killSlot(99)).not.toThrow();
  });
});
