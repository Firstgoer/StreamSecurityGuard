import { EventEmitter } from 'events';
import { TwitchClient } from '../../src/main/twitch-client';
import * as https from 'https';
import { shell } from 'electron';
import { IPC } from '../../src/shared/ipc-channels';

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

function mockJsonGet(data: unknown, statusCode = 200) {
  return (_url: any, _opts: any, cb: any) => {
    const res = new EventEmitter() as any;
    res.statusCode = statusCode;
    cb(res);
    process.nextTick(() => {
      res.emit('data', JSON.stringify(data));
      res.emit('end');
    });
    return { on: jest.fn() };
  };
}

function mockJsonPost(data: unknown, statusCode = 200) {
  return (_opts: any, cb: any) => {
    const res = new EventEmitter() as any;
    res.statusCode = statusCode;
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
    // clearAllMocks keeps queued mockImplementationOnce entries; drop them so tests can't leak into each other.
    (https.get as jest.Mock).mockReset();
    (https.request as jest.Mock).mockReset();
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

  test('validateAndRefresh logs out only when Twitch rejects the refresh token (400)', async () => {
    mockStore.getAuth.mockReturnValue({ twitchToken: 'bad', refreshToken: 'bad', username: 'u', avatar: '' });
    (https.get as jest.Mock).mockImplementationOnce(mockStatusGet(401));
    (https.request as jest.Mock).mockImplementationOnce(mockJsonPost({ status: 400, message: 'Invalid refresh token' }, 400));
    const result = await client.validateAndRefresh();
    expect(result).toBe('');
    expect(mockStore.setAuth).toHaveBeenCalledWith(null);
    expect(mockUi.send).toHaveBeenCalledWith(IPC.AUTH_CHANGED, null);
  });

  test('validateAndRefresh keeps the login when the refresh fails for another reason (e.g. server error)', async () => {
    mockStore.getAuth.mockReturnValue({ twitchToken: 'old', refreshToken: 'ref', username: 'u', avatar: '' });
    (https.get as jest.Mock).mockImplementationOnce(mockStatusGet(401));
    (https.request as jest.Mock).mockImplementationOnce(mockJsonPost({ message: 'oops' }, 503));
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const result = await client.validateAndRefresh();
    expect(result).toBe('old');
    expect(mockStore.setAuth).not.toHaveBeenCalled();
  });

  test('validateAndRefresh keeps the login when the refresh request fails (offline)', async () => {
    mockStore.getAuth.mockReturnValue({ twitchToken: 'old', refreshToken: 'ref', username: 'u', avatar: '' });
    (https.get as jest.Mock).mockImplementationOnce(mockStatusGet(401));
    (https.request as jest.Mock).mockImplementationOnce(() => {
      const req = new EventEmitter() as any;
      req.write = jest.fn();
      req.end = jest.fn(() => process.nextTick(() => req.emit('error', new Error('ENOTFOUND'))));
      return req;
    });
    jest.spyOn(console, 'error').mockImplementation(() => {});
    await expect(client.validateAndRefresh()).resolves.toBe('old');
    expect(mockStore.setAuth).not.toHaveBeenCalled();
  });

  test('validateAndRefresh keeps the token without refreshing when validation is inconclusive (5xx)', async () => {
    mockStore.getAuth.mockReturnValue({ twitchToken: 'tok', refreshToken: 'ref', username: 'u', avatar: '' });
    (https.get as jest.Mock).mockImplementationOnce(mockStatusGet(503));
    await expect(client.validateAndRefresh()).resolves.toBe('tok');
    expect(https.request).not.toHaveBeenCalled();
    expect(mockStore.setAuth).not.toHaveBeenCalled();
  });

  test('a Helix 401 refreshes the token once and retries with the new one', async () => {
    let auth = { twitchToken: 'old', refreshToken: 'ref', username: 'u', avatar: '' };
    mockStore.getAuth.mockImplementation(() => auth);
    mockStore.setAuth.mockImplementation((a) => { auth = a; });
    (https.get as jest.Mock)
      .mockImplementationOnce(mockJsonGet({ status: 401 }, 401))          // streams -> 401
      .mockImplementationOnce(mockStatusGet(401))                          // validate -> invalid
      .mockImplementationOnce(mockJsonGet({ data: [{ viewer_count: 7, started_at: 'x' }] })); // retry
    (https.request as jest.Mock).mockImplementationOnce(mockJsonPost({ access_token: 'new', refresh_token: 'ref2' }));

    await expect(client.getStreamInfo('chan')).resolves.toEqual({ viewerCount: 7, startedAt: 'x' });
    const retryHeaders = (https.get as jest.Mock).mock.calls[2][1].headers;
    expect(retryHeaders.Authorization).toBe('Bearer new');
    expect(auth).toMatchObject({ twitchToken: 'new', refreshToken: 'ref2' });
  });

  test('a Helix 401 is not retried when the refresh gives no new token', async () => {
    mockStore.getAuth.mockReturnValue({ twitchToken: 'old', refreshToken: 'ref', username: 'u', avatar: '' });
    (https.get as jest.Mock)
      .mockImplementationOnce(mockJsonGet({ status: 401 }, 401))
      .mockImplementationOnce(mockStatusGet(503)); // validate inconclusive -> same token back
    await expect(client.getStreamInfo('chan')).resolves.toBeNull();
    expect(https.get).toHaveBeenCalledTimes(2);
  });

  test('Helix errors other than 401 are not retried', async () => {
    mockStore.getAuth.mockReturnValue({ twitchToken: 'tok', refreshToken: 'ref', username: 'u', avatar: '' });
    (https.get as jest.Mock).mockImplementationOnce(mockJsonGet({ status: 500 }, 500));
    await expect(client.getStreamInfo('chan')).resolves.toBeNull();
    expect(https.get).toHaveBeenCalledTimes(1);
  });

  test('startTokenCheck validates the token every hour until stopTokenCheck', () => {
    jest.useFakeTimers();
    const spy = jest.spyOn(client, 'validateAndRefresh').mockResolvedValue('tok');
    client.startTokenCheck();
    client.startTokenCheck(); // idempotent
    jest.advanceTimersByTime(60 * 60 * 1000);
    expect(spy).toHaveBeenCalledTimes(1);
    client.stopTokenCheck();
    client.stopTokenCheck(); // no-op
    jest.advanceTimersByTime(2 * 60 * 60 * 1000);
    expect(spy).toHaveBeenCalledTimes(1);
    jest.useRealTimers();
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

  test('validateAndRefresh keeps old refreshToken when response omits refresh_token', async () => {
    mockStore.getAuth.mockReturnValue({ twitchToken: 'old', refreshToken: 'original-ref', username: 'u', avatar: '' });
    (https.get as jest.Mock).mockImplementationOnce(mockStatusGet(401));
    (https.request as jest.Mock).mockImplementationOnce(
      mockJsonPost({ access_token: 'new-token' })  // no refresh_token in response
    );

    await client.validateAndRefresh();

    expect(mockStore.setAuth).toHaveBeenCalledWith(
      expect.objectContaining({ refreshToken: 'original-ref' })
    );
  });

  test('getStreamInfo returns null when API response has no data field', async () => {
    mockStore.getAuth.mockReturnValue({ twitchToken: 'tok', refreshToken: 'ref', username: 'u', avatar: '' });
    (https.get as jest.Mock).mockImplementationOnce(mockJsonGet({}));  // no data field
    const result = await client.getStreamInfo('ch');
    expect(result).toBeNull();
  });

  test('getFollowingAll returns empty result when not authenticated', async () => {
    mockStore.getAuth.mockReturnValue(null);
    const result = await client.getFollowingAll();
    expect(result).toEqual({ live: [], offline: [] });
  });

  test('a validation timeout keeps the login (offline start must not log out)', async () => {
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
    expect(result).toBe('tok');
    expect(mockStore.setAuth).not.toHaveBeenCalled();
    jest.useRealTimers();
  });
  test('validateAndRefresh with successful token refresh updates auth and returns new token', async () => {
    mockStore.getAuth.mockReturnValue({ twitchToken: 'old', refreshToken: 'ref', username: 'u', avatar: '' });
    // Token invalid (401)
    (https.get as jest.Mock).mockImplementationOnce(mockStatusGet(401));
    // Successful refresh with new tokens
    (https.request as jest.Mock).mockImplementationOnce(
      mockJsonPost({ access_token: 'new-token', refresh_token: 'new-ref' })
    );

    const result = await client.validateAndRefresh();

    expect(result).toBe('new-token');
    expect(mockStore.setAuth).toHaveBeenCalledWith(expect.objectContaining({ twitchToken: 'new-token', refreshToken: 'new-ref' }));
    expect(mockUi.send).toHaveBeenCalledWith(IPC.AUTH_CHANGED, expect.objectContaining({ twitchToken: 'new-token' }));
  });

  test('getFollowingAll with auth returns live and offline lists', async () => {
    mockStore.getAuth.mockReturnValue({ twitchToken: 'tok', refreshToken: 'ref', username: 'u', avatar: '' });
    const user = { data: [{ id: '123', login: 'u', profile_image_url: '' }] };
    const followed = { data: [
      { broadcaster_id: '1', broadcaster_login: 'streamer1' },
      { broadcaster_id: '2', broadcaster_login: 'streamer2' },
    ] };
    const live = { data: [{ user_login: 'streamer1', title: 'Playing', viewer_count: 100, started_at: '2024' }] };

    (https.get as jest.Mock)
      .mockImplementationOnce(mockJsonGet(user))
      .mockImplementationOnce(mockJsonGet(followed))
      .mockImplementationOnce(mockJsonGet(live));

    const result = await client.getFollowingAll();

    expect(result.live).toHaveLength(1);
    expect(result.live[0].login).toBe('streamer1');
    expect(result.offline).toContain('streamer2');
  });

  test('getFollowingAll returns empty when followed list is empty', async () => {
    mockStore.getAuth.mockReturnValue({ twitchToken: 'tok', refreshToken: 'ref', username: 'u', avatar: '' });
    const user = { data: [{ id: '123', login: 'u', profile_image_url: '' }] };
    const followed = { data: [] };

    (https.get as jest.Mock)
      .mockImplementationOnce(mockJsonGet(user))
      .mockImplementationOnce(mockJsonGet(followed));

    const result = await client.getFollowingAll();
    expect(result).toEqual({ live: [], offline: [] });
  });

  test('getFollowingAll returns empty result on error', async () => {
    mockStore.getAuth.mockReturnValue({ twitchToken: 'tok', refreshToken: 'ref', username: 'u', avatar: '' });
    (https.get as jest.Mock).mockImplementationOnce((_url: any, _opts: any, _cb: any) => {
      const req = new EventEmitter();
      process.nextTick(() => req.emit('error', new Error('network')));
      return req;
    });

    const result = await client.getFollowingAll();
    expect(result).toEqual({ live: [], offline: [] });
  });

  test('getStreamInfo returns null on error', async () => {
    mockStore.getAuth.mockReturnValue({ twitchToken: 'tok', refreshToken: 'ref', username: 'u', avatar: '' });
    (https.get as jest.Mock).mockImplementationOnce((_url: any, _opts: any, _cb: any) => {
      const req = new EventEmitter();
      process.nextTick(() => req.emit('error', new Error('network')));
      return req;
    });
    const result = await client.getStreamInfo('ch');
    expect(result).toBeNull();
  });

  test('getFollowingLive returns empty array when not authenticated', async () => {
    mockStore.getAuth.mockReturnValue(null);
    const result = await client.getFollowingLive();
    expect(result).toEqual([]);
  });

  test('getFollowingLive returns empty array when no followed channel is live', async () => {
    mockStore.getAuth.mockReturnValue({ twitchToken: 'tok', refreshToken: 'ref', username: 'u', avatar: '' });
    const user = { data: [{ id: '123', login: 'u', profile_image_url: '' }] };

    (https.get as jest.Mock)
      .mockImplementationOnce(mockJsonGet(user))
      .mockImplementationOnce(mockJsonGet({ data: [] }));

    const result = await client.getFollowingLive();
    expect(result).toEqual([]);
  });

  test('getFollowingLive returns live channels with login and title', async () => {
    mockStore.getAuth.mockReturnValue({ twitchToken: 'tok', refreshToken: 'ref', username: 'u', avatar: '' });
    const user = { data: [{ id: '123', login: 'u', profile_image_url: '' }] };
    const live = { data: [{ user_login: 'streamer1', title: 'Playing games', viewer_count: 100, started_at: '2024' }] };

    (https.get as jest.Mock)
      .mockImplementationOnce(mockJsonGet(user))
      .mockImplementationOnce(mockJsonGet(live));

    const result = await client.getFollowingLive();
    expect(result).toHaveLength(1);
    expect(result[0].login).toBe('streamer1');
    expect(result[0].title).toBe('Playing games');
  });

  test('getFollowingLive returns empty array on network error', async () => {
    mockStore.getAuth.mockReturnValue({ twitchToken: 'tok', refreshToken: 'ref', username: 'u', avatar: '' });
    (https.get as jest.Mock).mockImplementationOnce((_url: any, _opts: any, _cb: any) => {
      const req = new EventEmitter();
      process.nextTick(() => req.emit('error', new Error('network')));
      return req;
    });
    const result = await client.getFollowingLive();
    expect(result).toEqual([]);
  });

  describe('followed channels pagination', () => {
    const AUTH = { twitchToken: 'tok', refreshToken: 'ref', username: 'u', avatar: '' };
    const USER = { data: [{ id: '123', login: 'u', profile_image_url: '' }] };
    const stream = (login: string) => ({ user_login: login, title: `t-${login}`, viewer_count: 1, started_at: 'x' });
    const follow = (i: number) => ({ broadcaster_id: String(i), broadcaster_login: `ch${String(i).padStart(4, '0')}` });
    const urls = () => (https.get as jest.Mock).mock.calls.map((c) => c[0] as string);

    beforeEach(() => { mockStore.getAuth.mockReturnValue(AUTH); });

    test('getFollowingLive uses /streams/followed and returns more than 20 live channels across pages', async () => {
      const page1 = Array.from({ length: 100 }, (_, i) => stream(`a${i}`));
      const page2 = Array.from({ length: 30 }, (_, i) => stream(`b${i}`));
      (https.get as jest.Mock)
        .mockImplementationOnce(mockJsonGet(USER))
        .mockImplementationOnce(mockJsonGet({ data: page1, pagination: { cursor: 'c1' } }))
        .mockImplementationOnce(mockJsonGet({ data: page2, pagination: {} }));

      const result = await client.getFollowingLive();

      expect(result).toHaveLength(130);
      expect(result[129]).toEqual({ login: 'b29', title: 't-b29' });
      expect(urls()).toEqual([
        'https://api.twitch.tv/helix/users',
        'https://api.twitch.tv/helix/streams/followed?user_id=123&first=100',
        'https://api.twitch.tv/helix/streams/followed?user_id=123&first=100&after=c1',
      ]);
    });

    test('getFollowingAll paginates the followed list and the live list', async () => {
      const follows1 = Array.from({ length: 100 }, (_, i) => follow(i));
      const follows2 = Array.from({ length: 100 }, (_, i) => follow(100 + i));
      const follows3 = Array.from({ length: 5 }, (_, i) => follow(200 + i));
      (https.get as jest.Mock)
        .mockImplementationOnce(mockJsonGet(USER))
        .mockImplementationOnce(mockJsonGet({ data: follows1, pagination: { cursor: 'f1' } }))
        .mockImplementationOnce(mockJsonGet({ data: follows2, pagination: { cursor: 'f2' } }))
        .mockImplementationOnce(mockJsonGet({ data: follows3 }))
        .mockImplementationOnce(mockJsonGet({ data: [stream('ch0000')], pagination: { cursor: 's1' } }))
        .mockImplementationOnce(mockJsonGet({ data: [stream('ch0204')], pagination: {} }));

      const result = await client.getFollowingAll();

      expect(result.live.map((s) => s.login)).toEqual(['ch0000', 'ch0204']);
      expect(result.offline).toHaveLength(203);
      expect(result.offline).toContain('ch0203');
      expect(result.offline).not.toContain('ch0000');
      expect(urls().slice(1)).toEqual([
        'https://api.twitch.tv/helix/channels/followed?user_id=123&first=100',
        'https://api.twitch.tv/helix/channels/followed?user_id=123&first=100&after=f1',
        'https://api.twitch.tv/helix/channels/followed?user_id=123&first=100&after=f2',
        'https://api.twitch.tv/helix/streams/followed?user_id=123&first=100',
        'https://api.twitch.tv/helix/streams/followed?user_id=123&first=100&after=s1',
      ]);
      // The user id is fetched once per call.
      expect(urls().filter((u) => u.endsWith('/helix/users'))).toHaveLength(1);
    });

    test('stops after 10 pages even if Twitch keeps returning a cursor', async () => {
      (https.get as jest.Mock).mockImplementationOnce(mockJsonGet(USER));
      for (let i = 0; i < 15; i++) {
        (https.get as jest.Mock).mockImplementationOnce(mockJsonGet({ data: [stream(`s${i}`)], pagination: { cursor: `c${i}` } }));
      }

      const result = await client.getFollowingLive();

      expect(result).toHaveLength(10);
      expect(https.get).toHaveBeenCalledTimes(11);
    });

    test('URL-encodes the cursor', async () => {
      (https.get as jest.Mock)
        .mockImplementationOnce(mockJsonGet(USER))
        .mockImplementationOnce(mockJsonGet({ data: [], pagination: { cursor: 'a+b=' } }))
        .mockImplementationOnce(mockJsonGet({}));

      await expect(client.getFollowingLive()).resolves.toEqual([]);
      expect(urls()[2]).toBe('https://api.twitch.tv/helix/streams/followed?user_id=123&first=100&after=a%2Bb%3D');
    });
  });

  describe('device code login', () => {
    const DEVICE = {
      device_code: 'dev-code',
      user_code: 'ABCDEFGH',
      verification_uri: 'https://www.twitch.tv/activate?public=true&device-code=ABCDEFGH',
      expires_in: 1800,
      interval: 5,
    };
    const USER = { data: [{ id: '42', login: 'newuser', profile_image_url: 'https://example.com/img.jpg' }] };

    beforeEach(() => { jest.useFakeTimers({ doNotFake: ['nextTick'] }); });
    afterEach(() => { client.cancelLogin(); jest.useRealTimers(); });

    function failingRequest() {
      const req: { on: jest.Mock; write: jest.Mock; end: jest.Mock } = { on: jest.fn(), write: jest.fn(), end: jest.fn() };
      req.on.mockImplementation((ev: string, cb: (e: Error) => void) => {
        if (ev === 'error') process.nextTick(() => cb(new Error('net')));
        return req;
      });
      return req;
    }

    function queuePosts(...responses: unknown[]): Record<string, string>[] {
      const bodies: Record<string, string>[] = [];
      const mock = https.request as jest.Mock;
      for (const data of responses) {
        mock.mockImplementationOnce((opts: { path: string }, cb: (res: EventEmitter) => void) => {
          const res = new EventEmitter();
          cb(res);
          process.nextTick(() => { res.emit('data', JSON.stringify(data)); res.emit('end'); });
          return {
            on: jest.fn(),
            write: (payload: string) => bodies.push({ _path: opts.path, ...Object.fromEntries(new URLSearchParams(payload)) }),
            end: jest.fn(),
          };
        });
      }
      return bodies;
    }

    test('requests a device code without a client secret, returns it for display, and does not open the browser', async () => {
      const bodies = queuePosts(DEVICE);
      const info = await client.startLoginFlow();

      expect(info).toEqual({ userCode: 'ABCDEFGH', verificationUri: DEVICE.verification_uri, expiresIn: 1800 });
      expect(bodies[0]._path).toBe('/oauth2/device');
      expect(bodies[0].scopes).toBe('user:read:follows chat:read');
      expect(bodies[0]).not.toHaveProperty('client_secret');
      expect(shell.openExternal).not.toHaveBeenCalled(); // the user opens the page via the Settings button
    });

    test('returns null when the device code request is rejected', async () => {
      queuePosts({ status: 400, message: 'invalid client' });
      expect(await client.startLoginFlow()).toBeNull();
      expect(shell.openExternal).not.toHaveBeenCalled();
    });

    test('returns null when the device code request errors', async () => {
      (https.request as jest.Mock).mockImplementationOnce(failingRequest);
      expect(await client.startLoginFlow()).toBeNull();
    });

    test('polls while pending, then stores auth on approval', async () => {
      const bodies = queuePosts(
        DEVICE,
        { status: 400, message: 'authorization_pending' },
        { access_token: 'acc', refresh_token: 'ref', expires_in: 14400 },
      );
      (https.get as jest.Mock).mockImplementationOnce(mockJsonGet(USER));

      await client.startLoginFlow();
      await jest.advanceTimersByTimeAsync(5000);
      expect(mockStore.setAuth).not.toHaveBeenCalled();
      await jest.advanceTimersByTimeAsync(5000);

      expect(bodies[1]).toMatchObject({
        _path: '/oauth2/token',
        device_code: 'dev-code',
        grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
      });
      expect(bodies[1]).not.toHaveProperty('client_secret');
      const auth = { twitchToken: 'acc', refreshToken: 'ref', username: 'newuser', avatar: 'https://example.com/img.jpg' };
      expect(mockStore.setAuth).toHaveBeenCalledWith(auth);
      expect(mockUi.send).toHaveBeenCalledWith(IPC.AUTH_CHANGED, auth);
    });

    test('backs off by 5s on slow_down', async () => {
      queuePosts(DEVICE, { status: 400, message: 'slow_down' }, { status: 400, message: 'authorization_pending' });
      await client.startLoginFlow();
      await jest.advanceTimersByTimeAsync(5000);
      expect(https.request).toHaveBeenCalledTimes(2);
      await jest.advanceTimersByTimeAsync(9000);
      expect(https.request).toHaveBeenCalledTimes(2);
      await jest.advanceTimersByTimeAsync(1000);
      expect(https.request).toHaveBeenCalledTimes(3);
    });

    test('keeps polling after a transient network error', async () => {
      queuePosts(DEVICE);
      (https.request as jest.Mock).mockImplementationOnce(failingRequest);
      queuePosts({ status: 400, message: 'authorization_pending' });
      await client.startLoginFlow();
      await jest.advanceTimersByTimeAsync(10_000);
      expect(https.request).toHaveBeenCalledTimes(3);
      expect(mockUi.send).not.toHaveBeenCalledWith(IPC.AUTH_LOGIN_FAILED);
    });

    test('sends AUTH_LOGIN_FAILED on an unrecognised error and stops polling', async () => {
      queuePosts(DEVICE, { status: 400, message: 'invalid device code' });
      await client.startLoginFlow();
      await jest.advanceTimersByTimeAsync(5000);
      expect(mockUi.send).toHaveBeenCalledWith(IPC.AUTH_LOGIN_FAILED);
      await jest.advanceTimersByTimeAsync(30_000);
      expect(https.request).toHaveBeenCalledTimes(2);
    });

    test('sends AUTH_LOGIN_FAILED when fetching the user fails after approval', async () => {
      queuePosts(DEVICE, { access_token: 'acc', refresh_token: 'ref' });
      (https.get as jest.Mock).mockImplementationOnce(mockJsonGet({ data: [] }));
      await client.startLoginFlow();
      await jest.advanceTimersByTimeAsync(5000);
      expect(mockStore.setAuth).not.toHaveBeenCalled();
      expect(mockUi.send).toHaveBeenCalledWith(IPC.AUTH_LOGIN_FAILED);
    });

    test('sends AUTH_LOGIN_FAILED once the code expires', async () => {
      const pending = { status: 400, message: 'authorization_pending' };
      queuePosts({ ...DEVICE, expires_in: 10 }, pending, pending);
      await client.startLoginFlow();
      await jest.advanceTimersByTimeAsync(15_000);
      expect(mockUi.send).toHaveBeenCalledWith(IPC.AUTH_LOGIN_FAILED);
      expect(https.request).toHaveBeenCalledTimes(2);
    });

    test('cancelLogin stops polling silently', async () => {
      queuePosts(DEVICE);
      await client.startLoginFlow();
      client.cancelLogin();
      await jest.advanceTimersByTimeAsync(30_000);
      expect(https.request).toHaveBeenCalledTimes(1);
      expect(mockUi.send).not.toHaveBeenCalled();
    });

    test('logout while the user is being fetched does not log back in', async () => {
      queuePosts(DEVICE, { access_token: 'acc', refresh_token: 'ref' });
      (https.get as jest.Mock).mockImplementationOnce((url: unknown, opts: unknown, cb: unknown) => {
        client.logout(); // the user logs out while /helix/users is in flight
        return mockJsonGet(USER)(url, opts, cb);
      });
      const startSpy = jest.spyOn(client, 'startTokenCheck');
      await client.startLoginFlow();
      await jest.advanceTimersByTimeAsync(5000);
      expect(mockStore.setAuth).not.toHaveBeenCalled();
      expect(mockUi.send).not.toHaveBeenCalled();
      expect(startSpy).not.toHaveBeenCalled();
    });

    test('logout stops device polling', async () => {
      queuePosts(DEVICE);
      await client.startLoginFlow();
      client.logout();
      await jest.advanceTimersByTimeAsync(30_000);
      expect(https.request).toHaveBeenCalledTimes(1);
    });

    test('ignores a poll response that arrives after cancel', async () => {
      queuePosts(DEVICE, { access_token: 'acc', refresh_token: 'ref' });
      await client.startLoginFlow();
      jest.advanceTimersByTime(5000); // fires the poll; response is still in flight
      client.cancelLogin();
      await new Promise(r => process.nextTick(r));
      await jest.advanceTimersByTimeAsync(0);
      expect(mockStore.setAuth).not.toHaveBeenCalled();
    });
  });

  test('validateAndRefresh refreshes without a client secret', async () => {
    mockStore.getAuth.mockReturnValue({ twitchToken: 'old', refreshToken: 'r1', username: 'u', avatar: '' });
    (https.get as jest.Mock).mockImplementationOnce(mockStatusGet(401));
    let body = '';
    (https.request as jest.Mock).mockImplementationOnce((_opts: unknown, cb: (res: EventEmitter) => void) => {
      const res = new EventEmitter();
      cb(res);
      process.nextTick(() => { res.emit('data', JSON.stringify({ access_token: 'new', refresh_token: 'r2' })); res.emit('end'); });
      return { on: jest.fn(), write: (p: string) => { body = p; }, end: jest.fn() };
    });
    await client.validateAndRefresh();
    const params = new URLSearchParams(body);
    expect(params.get('grant_type')).toBe('refresh_token');
    expect(params.get('refresh_token')).toBe('r1');
    expect(params.has('client_secret')).toBe(false);
  });

  test('concurrent validateAndRefresh calls share one refresh (single-use refresh tokens)', async () => {
    mockStore.getAuth.mockReturnValue({ twitchToken: 'old', refreshToken: 'r1', username: 'u', avatar: '' });
    (https.get as jest.Mock).mockImplementationOnce(mockStatusGet(401));
    (https.request as jest.Mock).mockImplementationOnce(mockJsonPost({ access_token: 'new', refresh_token: 'r2' }));

    const [a, b] = await Promise.all([client.validateAndRefresh(), client.validateAndRefresh()]);

    expect(a).toBe('new');
    expect(b).toBe('new');
    expect(https.request).toHaveBeenCalledTimes(1);
  });
  describe('logout during a token refresh', () => {
    const AUTH = { twitchToken: 'old', refreshToken: 'r1', username: 'u', avatar: '' };
    beforeEach(() => { mockStore.getAuth.mockReturnValue(AUTH); });

    test('logout while the token is being validated skips the refresh', async () => {
      (https.get as jest.Mock).mockImplementationOnce(mockStatusGet(401));
      const p = client.validateAndRefresh();
      client.logout();
      await expect(p).resolves.toBe('');
      expect(https.request).not.toHaveBeenCalled();
      expect(mockStore.setAuth).not.toHaveBeenCalled();
      expect(mockUi.send).not.toHaveBeenCalled();
    });

    test('logout while the refresh request is in flight does not store the new tokens', async () => {
      (https.get as jest.Mock).mockImplementationOnce(mockStatusGet(401));
      (https.request as jest.Mock).mockImplementationOnce((opts: unknown, cb: unknown) => {
        client.logout();
        return mockJsonPost({ access_token: 'new', refresh_token: 'r2' })(opts, cb);
      });
      await expect(client.validateAndRefresh()).resolves.toBe('');
      expect(mockStore.setAuth).not.toHaveBeenCalled();
      expect(mockUi.send).not.toHaveBeenCalled();
    });

    test('a refresh that fails after logout returns no token', async () => {
      (https.get as jest.Mock).mockImplementationOnce(mockStatusGet(401));
      (https.request as jest.Mock).mockImplementationOnce(() => {
        client.logout();
        const req = new EventEmitter() as any;
        req.write = jest.fn();
        req.end = jest.fn(() => process.nextTick(() => req.emit('error', new Error('ENOTFOUND'))));
        return req;
      });
      jest.spyOn(console, 'error').mockImplementation(() => {});
      await expect(client.validateAndRefresh()).resolves.toBe('');
    });

    test('logout stops the hourly token check', () => {
      const spy = jest.spyOn(client, 'stopTokenCheck');
      client.logout();
      expect(spy).toHaveBeenCalledTimes(1);
    });

    test('a rejected refresh token stops the hourly token check', async () => {
      (https.get as jest.Mock).mockImplementationOnce(mockStatusGet(401));
      (https.request as jest.Mock).mockImplementationOnce(mockJsonPost({ status: 400, message: 'Invalid refresh token' }, 400));
      jest.spyOn(console, 'error').mockImplementation(() => {});
      const spy = jest.spyOn(client, 'stopTokenCheck');
      await client.validateAndRefresh();
      expect(spy).toHaveBeenCalledTimes(1);
    });

    test('a refresh started after logout and a new login works normally', async () => {
      client.logout();
      (https.get as jest.Mock).mockImplementationOnce(mockStatusGet(401));
      (https.request as jest.Mock).mockImplementationOnce(mockJsonPost({ access_token: 'new', refresh_token: 'r2' }));
      await expect(client.validateAndRefresh()).resolves.toBe('new');
      expect(mockStore.setAuth).toHaveBeenCalledWith(expect.objectContaining({ twitchToken: 'new' }));
    });
  });
});
