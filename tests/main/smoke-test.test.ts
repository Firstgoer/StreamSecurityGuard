import { isSmokeTest, runSmokeChecks, SMOKE_TEST_FLAG, UI_READY, PLAYER_READY } from '../../src/main/smoke-test';

function page(results: Array<boolean | Error>) {
  let i = 0;
  return {
    executeJavaScript: jest.fn(async () => {
      const r = results[Math.min(i++, results.length - 1)];
      if (r instanceof Error) throw r;
      return r;
    }),
  };
}

describe('isSmokeTest', () => {
  it('is on only with the flag', () => {
    expect(isSmokeTest(['app', SMOKE_TEST_FLAG])).toBe(true);
    expect(isSmokeTest(['app', '--user-data-dir=/tmp/x'])).toBe(false);
  });
});

describe('runSmokeChecks', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('passes once every page reports ready, retrying while a page is still loading', async () => {
    const ui = page([new Error('not loaded'), false, true]);
    const player = page([true]);
    const run = runSmokeChecks([
      { name: 'UI rendered', webContents: ui as never, expression: UI_READY },
      { name: 'stream player loaded', webContents: player as never, expression: PLAYER_READY },
    ], 5_000);
    await jest.advanceTimersByTimeAsync(1_000);
    await expect(run).resolves.toEqual([]);
    expect(ui.executeJavaScript).toHaveBeenCalledWith(UI_READY, true);
  });

  it('reports the checks that never pass within the timeout (e.g. blank packaged UI)', async () => {
    const ui = page([false]);
    const player = page([true]);
    const run = runSmokeChecks([
      { name: 'UI rendered', webContents: ui as never, expression: UI_READY },
      { name: 'stream player loaded', webContents: player as never, expression: PLAYER_READY },
    ], 2_000);
    await jest.advanceTimersByTimeAsync(3_000);
    await expect(run).resolves.toEqual(['UI rendered']);
  });

  it('only accepts a literal true (a truthy non-boolean does not count)', async () => {
    const ui = page([1 as unknown as boolean]);
    const run = runSmokeChecks([{ name: 'UI rendered', webContents: ui as never, expression: UI_READY }], 1_000);
    await jest.advanceTimersByTimeAsync(2_000);
    await expect(run).resolves.toEqual(['UI rendered']);
  });
});
