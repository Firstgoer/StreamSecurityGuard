import { EventEmitter } from 'events';
import * as https from 'https';

jest.mock('https');

import { UpdateChecker, UPDATE_CHECK_INTERVAL_MS } from '../../src/main/update-checker';
import { IPC } from '../../src/shared/ipc-channels';

function mockJsonGet(data: unknown, statusCode = 200) {
  return (_url: unknown, _opts: unknown, cb: unknown) => {
    const res = new EventEmitter() as EventEmitter & { statusCode: number };
    res.statusCode = statusCode;
    (cb as (r: typeof res) => void)(res);
    process.nextTick(() => {
      res.emit('data', Buffer.from(JSON.stringify(data)));
      res.emit('end');
    });
    return { on: jest.fn() };
  };
}

function mockErrorGet() {
  return (_url: unknown, _opts: unknown, _cb: unknown) => {
    const req = new EventEmitter();
    process.nextTick(() => req.emit('error', new Error('network failure')));
    return req;
  };
}

function mockRawGet(raw: string, statusCode = 200) {
  return (_url: unknown, _opts: unknown, cb: unknown) => {
    const res = new EventEmitter() as EventEmitter & { statusCode: number };
    res.statusCode = statusCode;
    (cb as (r: typeof res) => void)(res);
    process.nextTick(() => {
      res.emit('data', Buffer.from(raw));
      res.emit('end');
    });
    return { on: jest.fn() };
  };
}

describe('UpdateChecker', () => {
  const mockUi = { send: jest.fn() };

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers({ doNotFake: ['nextTick'] });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  // ---- start — use fake timers to verify interval creation ----

  it('start calls check immediately and sets an interval', () => {
    (https.get as jest.Mock).mockImplementation(mockJsonGet({ tag_name: 'v6.0.0', html_url: 'https://github.com/releases' }));

    const checker = new UpdateChecker(() => '6.0.0', mockUi as never);
    const setSpy = jest.spyOn(global, 'setInterval');

    checker.start();

    expect(setSpy).toHaveBeenCalledTimes(1);
    expect(setSpy).toHaveBeenCalledWith(expect.any(Function), UPDATE_CHECK_INTERVAL_MS);
    expect(UPDATE_CHECK_INTERVAL_MS).toBe(30 * 60 * 1000);
    expect(https.get).toHaveBeenCalled();
  });

  // ---- check() async behavior — call private check() directly to avoid setInterval infinite loop ----

  it('check sends IPC.UPDATE_AVAILABLE when a newer streamlink version is available', async () => {
    (https.get as jest.Mock).mockImplementation(
      mockJsonGet({ tag_name: 'v7.0.0', html_url: 'https://github.com/streamlink/releases/v7.0.0' })
    );

    const checker = new UpdateChecker(() => '6.0.0', mockUi as never);
    await (checker as any).check();

    expect(mockUi.send).toHaveBeenCalledWith(IPC.UPDATE_AVAILABLE, {
      streamlink: {
        latestVersion: '7.0.0',
        releaseUrl: 'https://github.com/streamlink/releases/v7.0.0',
      },
    });
  });

  it('check does not send IPC when streamlink version is already up to date', async () => {
    (https.get as jest.Mock).mockImplementation(
      mockJsonGet({ tag_name: 'v6.0.0', html_url: 'https://github.com/releases' })
    );

    const checker = new UpdateChecker(() => '6.0.0', mockUi as never);
    await (checker as any).check();

    expect(mockUi.send).not.toHaveBeenCalled();
  });

  it('check does not send IPC when installed version is newer than latest', async () => {
    (https.get as jest.Mock).mockImplementation(
      mockJsonGet({ tag_name: 'v5.5.0', html_url: 'https://github.com/releases' })
    );

    const checker = new UpdateChecker(() => '6.0.0', mockUi as never);
    await (checker as any).check();

    expect(mockUi.send).not.toHaveBeenCalled();
  });

  it('check does nothing when streamlinkVersion is null', async () => {
    const checker = new UpdateChecker(() => null, mockUi as never);
    await (checker as any).check();

    expect(https.get).not.toHaveBeenCalled();
    expect(mockUi.send).not.toHaveBeenCalled();
  });

  it('check handles network error gracefully (no throw)', async () => {
    (https.get as jest.Mock).mockImplementation(mockErrorGet());

    const checker = new UpdateChecker(() => '6.0.0', mockUi as never);
    await expect(checker.check()).resolves.toBe('failed');

    expect(mockUi.send).not.toHaveBeenCalled();
  });

  it('check handles HTTP 400 response gracefully — resolves null, no IPC sent', async () => {
    (https.get as jest.Mock).mockImplementation(
      mockJsonGet({ message: 'Not Found' }, 400)
    );

    const checker = new UpdateChecker(() => '6.0.0', mockUi as never);
    await (checker as any).check();

    expect(mockUi.send).not.toHaveBeenCalled();
  });

  it('check handles HTTP 404 response gracefully — resolves null, no IPC sent', async () => {
    (https.get as jest.Mock).mockImplementation(
      mockJsonGet({ message: 'Not Found' }, 404)
    );

    const checker = new UpdateChecker(() => '6.0.0', mockUi as never);
    await (checker as any).check();

    expect(mockUi.send).not.toHaveBeenCalled();
  });

  it('fetchLatest handles JSON parse error gracefully — no IPC sent', async () => {
    (https.get as jest.Mock).mockImplementation(mockRawGet('not-valid-json{{'));

    const checker = new UpdateChecker(() => '6.0.0', mockUi as never);
    await (checker as any).check();

    expect(mockUi.send).not.toHaveBeenCalled();
  });

  // ---- isNewer (tested through check()) ----

  it('isNewer: major version bump is correctly detected as newer', async () => {
    (https.get as jest.Mock).mockImplementation(
      mockJsonGet({ tag_name: 'v7.0.0', html_url: 'https://github.com/releases' })
    );

    const checker = new UpdateChecker(() => '6.9.9', mockUi as never);
    await (checker as any).check();

    expect(mockUi.send).toHaveBeenCalledWith(IPC.UPDATE_AVAILABLE, expect.objectContaining({
      streamlink: expect.objectContaining({ latestVersion: '7.0.0' }),
    }));
  });

  it('isNewer: patch version bump is correctly detected as newer', async () => {
    (https.get as jest.Mock).mockImplementation(
      mockJsonGet({ tag_name: 'v6.0.1', html_url: 'https://github.com/releases' })
    );

    const checker = new UpdateChecker(() => '6.0.0', mockUi as never);
    await (checker as any).check();

    expect(mockUi.send).toHaveBeenCalledWith(IPC.UPDATE_AVAILABLE, expect.objectContaining({
      streamlink: expect.objectContaining({ latestVersion: '6.0.1' }),
    }));
  });

  it('isNewer: shorter latest tag with higher minor is newer (missing patch = 0)', async () => {
    // latest = "v6.1" → parsed as [6, 1], current = "6.0.5" → [6, 0, 5]; 6.1 > 6.0.5
    (https.get as jest.Mock).mockImplementation(
      mockJsonGet({ tag_name: 'v6.1', html_url: 'https://github.com/releases' })
    );

    const checker = new UpdateChecker(() => '6.0.5', mockUi as never);
    await (checker as any).check();

    expect(mockUi.send).toHaveBeenCalled();
  });

  it('isNewer: equal versions are not considered newer', async () => {
    (https.get as jest.Mock).mockImplementation(
      mockJsonGet({ tag_name: 'v6.2.3', html_url: 'https://github.com/releases' })
    );

    const checker = new UpdateChecker(() => '6.2.3', mockUi as never);
    await (checker as any).check();

    expect(mockUi.send).not.toHaveBeenCalled();
  });

  it('isNewer: latest has fewer segments than current (covers latest[i] ?? 0 right branch)', async () => {
    // latest="v6.0" → [6,0], current="6.0.0" → [6,0,0]; loop reaches i=2 where latest[2] is undefined
    (https.get as jest.Mock).mockImplementation(
      mockJsonGet({ tag_name: 'v6.0', html_url: 'https://github.com/releases' })
    );

    const checker = new UpdateChecker(() => '6.0.0', mockUi as never);
    await (checker as any).check();

    expect(mockUi.send).not.toHaveBeenCalled();
  });

  it('isNewer: current has fewer segments than latest (covers current[i] ?? 0 right branch)', async () => {
    // latest="v6.0.0" → [6,0,0], current="6.0" → [6,0]; loop reaches i=2 where current[2] is undefined
    (https.get as jest.Mock).mockImplementation(
      mockJsonGet({ tag_name: 'v6.0.0', html_url: 'https://github.com/releases' })
    );

    const checker = new UpdateChecker(() => '6.0', mockUi as never);
    await (checker as any).check();

    expect(mockUi.send).not.toHaveBeenCalled();
  });

  it('check silently swallows renderer-closed error when ui.send throws', async () => {
    (https.get as jest.Mock).mockImplementation(
      mockJsonGet({ tag_name: 'v7.0.0', html_url: 'https://github.com/releases' })
    );

    const throwingUi = { send: jest.fn().mockImplementation(() => { throw new Error('Object has been destroyed'); }) };
    const checker = new UpdateChecker(() => '6.0.0', throwingUi as never);

    await expect(checker.check()).resolves.toBe('available');
  });

  it('calls autoUpdate instead of showing the release link when the app manages streamlink', async () => {
    (https.get as jest.Mock).mockImplementation(mockJsonGet({ tag_name: 'v7.0.0', html_url: 'https://github.com/releases' }));
    const autoUpdate = jest.fn();
    const checker = new UpdateChecker(() => '6.0.0', mockUi as never, autoUpdate);
    await (checker as any).check();
    expect(autoUpdate).toHaveBeenCalledTimes(1);
    expect(mockUi.send).not.toHaveBeenCalled();
  });

  it('does not call autoUpdate when already up to date', async () => {
    (https.get as jest.Mock).mockImplementation(mockJsonGet({ tag_name: 'v6.0.0', html_url: 'https://github.com/releases' }));
    const autoUpdate = jest.fn();
    await (new UpdateChecker(() => '6.0.0', mockUi as never, autoUpdate) as any).check();
    expect(autoUpdate).not.toHaveBeenCalled();
  });

  it('reads the version through a getter on every check (it changes after a background update)', async () => {
    (https.get as jest.Mock).mockImplementation(mockJsonGet({ tag_name: 'v7.0.0', html_url: 'https://github.com/releases' }));
    let version = '6.0.0';
    const autoUpdate = jest.fn(() => { version = '7.0.0'; });
    const checker = new UpdateChecker(() => version, mockUi as never, autoUpdate);
    await (checker as any).check();
    await (checker as any).check();
    expect(autoUpdate).toHaveBeenCalledTimes(1);
  });

  // ---- check() results (the manual "Check for updates" reads them) ----

  it('check resolves upToDate, available, updating, failed or unknown', async () => {
    (https.get as jest.Mock).mockImplementation(mockJsonGet({ tag_name: 'v6.0.0', html_url: 'u' }));
    await expect(new UpdateChecker(() => '6.0.0', mockUi as never).check()).resolves.toBe('upToDate');
    (https.get as jest.Mock).mockImplementation(mockJsonGet({ tag_name: 'v7.0.0', html_url: 'u' }));
    await expect(new UpdateChecker(() => '6.0.0', mockUi as never).check()).resolves.toBe('available');
    await expect(new UpdateChecker(() => '6.0.0', mockUi as never, jest.fn()).check()).resolves.toBe('updating');
    await expect(new UpdateChecker(() => null, mockUi as never).check()).resolves.toBe('unknown');
    (https.get as jest.Mock).mockImplementation(mockJsonGet({ message: 'rate limited' }, 403));
    await expect(new UpdateChecker(() => '6.0.0', mockUi as never).check()).resolves.toBe('failed');
  });

  it('check treats a release without a tag as a failed check', async () => {
    (https.get as jest.Mock).mockImplementation(mockJsonGet({ message: 'odd' }));
    await expect(new UpdateChecker(() => '6.0.0', mockUi as never).check()).resolves.toBe('failed');
    expect(mockUi.send).not.toHaveBeenCalled();
  });

  it('shares a check that is already running instead of starting a second one', async () => {
    (https.get as jest.Mock).mockImplementation(mockJsonGet({ tag_name: 'v6.0.0', html_url: 'u' }));
    const checker = new UpdateChecker(() => '6.0.0', mockUi as never);
    const a = checker.check();
    const b = checker.check();
    expect(b).toBe(a);
    await a;
    expect(https.get).toHaveBeenCalledTimes(1);
    // Once it is done, the next check is a new one.
    await checker.check();
    expect(https.get).toHaveBeenCalledTimes(2);
  });

  it('the interval runs the check again', async () => {
    (https.get as jest.Mock).mockImplementation(mockJsonGet({ tag_name: 'v6.0.0', html_url: 'u' }));
    const checker = new UpdateChecker(() => '6.0.0', mockUi as never);
    checker.start();
    await checker.check(); // the first one (shared)
    jest.advanceTimersByTime(UPDATE_CHECK_INTERVAL_MS);
    expect(https.get).toHaveBeenCalledTimes(2);
  });
});
