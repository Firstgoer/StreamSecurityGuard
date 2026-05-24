import { EventEmitter } from 'events';
import { TwitchClient } from '../../src/main/twitch-client';
import * as https from 'https';

jest.mock('https');

const mockUi = { send: jest.fn() };
const mockStore = {
  getAuth: jest.fn(),
  setAuth: jest.fn(),
  getPreferences: jest.fn().mockReturnValue({ locale: 'en' }),
};

function mockStatusGet(statusCode: number) {
  return (_url: any, _opts: any, cb: any) => {
    cb({ statusCode, resume: jest.fn() });
    return { on: jest.fn() };
  };
}

function mockJsonGet(data: unknown) {
  return (_url: any, _opts: any, cb: any) => {
    const res = new EventEmitter() as any;
    res.statusCode = 200;
    cb(res);
    process.nextTick(() => {
      res.emit('data', JSON.stringify(data));
      res.emit('end');
    });
    return { on: jest.fn() };
  };
}

function mockJsonPost(data: unknown) {
  return (_opts: any, cb: any) => {
    const res = new EventEmitter() as any;
    cb(res);
    process.nextTick(() => {
      res.emit('data', JSON.stringify(data));
      res.emit('end');
    });
    return { on: jest.fn(), write: jest.fn(), end: jest.fn() };
  };
}

describe('TwitchClient', () => {
  let client: TwitchClient;

  beforeEach(() => {
    jest.clearAllMocks();
    mockStore.getAuth.mockReturnValue(null);
    mockStore.getPreferences.mockReturnValue({ locale: 'en' });
    client = new TwitchClient(mockStore as any, mockUi as any);
  });

  afterEach(() => {
    jest.clearAllTimers();
  });

  test('validateAndRefresh returns empty string when no auth stored', async () => {
    mockStore.getAuth.mockReturnValue(null);
    const result = await client.validateAndRefresh();
    expect(result).toBe('');
  });

  test('validateAndRefresh returns token unchanged when token is valid (200)', async () => {
    mockStore.getAuth.mockReturnValue({ twitchToken: 'tok', refreshToken: 'ref', username: 'u', avatar: '' });
    (https.get as jest.Mock).mockImplementationOnce(mockStatusGet(200));
    const result = await client.validateAndRefresh();
    expect(result).toBe('tok');
    expect(mockStore.setAuth).not.toHaveBeenCalled();
  });

  test('validateAndRefresh clears auth and returns empty string when refresh fails', async () => {
    mockStore.getAuth.mockReturnValue({ twitchToken: 'bad', refreshToken: 'bad', username: 'u', avatar: '' });
    // Token invalid (401)
    (https.get as jest.Mock).mockImplementationOnce(mockStatusGet(401));
    // Refresh returns no access_token
    (https.request as jest.Mock).mockImplementationOnce(mockJsonPost({}));
    const result = await client.validateAndRefresh();
    expect(result).toBe('');
    expect(mockStore.setAuth).toHaveBeenCalledWith(null);
  });

  test('getStreamInfo returns null when not authenticated', async () => {
    mockStore.getAuth.mockReturnValue(null);
    const result = await client.getStreamInfo('channel');
    expect(result).toBeNull();
  });

  test('getStreamInfo returns null when stream is offline', async () => {
    mockStore.getAuth.mockReturnValue({ twitchToken: 'tok', refreshToken: 'ref', username: 'u', avatar: '' });
    (https.get as jest.Mock).mockImplementationOnce(mockJsonGet({ data: [] }));
    const result = await client.getStreamInfo('offline_ch');
    expect(result).toBeNull();
  });

  test('getStreamInfo returns viewerCount and startedAt when stream is live', async () => {
    mockStore.getAuth.mockReturnValue({ twitchToken: 'tok', refreshToken: 'ref', username: 'u', avatar: '' });
    (https.get as jest.Mock).mockImplementationOnce(mockJsonGet({
      data: [{ user_login: 'ch', title: 'Playing', viewer_count: 1234, started_at: '2024-01-01T12:00:00Z' }],
    }));
    const result = await client.getStreamInfo('ch');
    expect(result?.viewerCount).toBe(1234);
    expect(result?.startedAt).toBe('2024-01-01T12:00:00Z');
  });

  test('getFollowingAll returns empty result when not authenticated', async () => {
    mockStore.getAuth.mockReturnValue(null);
    const result = await client.getFollowingAll();
    expect(result).toEqual({ live: [], offline: [] });
  });

  test('startFollowingPoll called twice only creates one interval', () => {
    jest.useFakeTimers();
    const setSpy = jest.spyOn(global, 'setInterval');
    client.startFollowingPoll();
    client.startFollowingPoll();
    expect(setSpy).toHaveBeenCalledTimes(1);
    jest.useRealTimers();
  });

  test('validateToken resolves false when the request times out', async () => {
    jest.useFakeTimers();
    mockStore.getAuth.mockReturnValue({ twitchToken: 'tok', refreshToken: 'ref', username: 'u', avatar: '' });

    // Mock https.get to return a request that never calls the response callback (simulates hang)
    const mockReq = { on: jest.fn(), setTimeout: jest.fn(), destroy: jest.fn() };
    mockReq.on.mockImplementation((event: string, cb: () => void) => {
      // stash the error callback so we can fire it when destroy is called
      if (event === 'error') mockReq.destroy.mockImplementation(cb);
      return mockReq;
    });
    (https.get as jest.Mock).mockImplementationOnce((_url: string, _opts: object, _cb: unknown) => mockReq);

    const resultPromise = client.validateAndRefresh();

    // Fire the timeout — setTimeout callback calls req.destroy(), which calls error handler
    const timeoutCb = mockReq.setTimeout.mock.calls[0]?.[1];
    expect(timeoutCb).toBeDefined();
    timeoutCb?.();

    const result = await resultPromise;
    expect(result).toBe('');  // validateToken returned false → validateAndRefresh returns ''
    jest.useRealTimers();
  });
  test('stopFollowingPoll clears the interval so it no longer fires', () => {
    jest.useFakeTimers();
    const clearSpy = jest.spyOn(global, 'clearInterval');

    client.startFollowingPoll();
    client.stopFollowingPoll();

    expect(clearSpy).toHaveBeenCalledTimes(1);
    jest.useRealTimers();
  });
});
