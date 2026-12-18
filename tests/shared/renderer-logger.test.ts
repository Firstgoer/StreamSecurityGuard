jest.mock('electron-log/renderer', () => ({
  functions: { log: jest.fn(), error: jest.fn(), warn: jest.fn() },
}));

beforeEach(() => {
  jest.resetModules();
});

test('shared renderer logger patches console with log functions', () => {
  require('../../src/shared/renderer-logger');
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const log = require('electron-log/renderer');
  expect(console.log).toBe(log.functions.log);
  expect(console.error).toBe(log.functions.error);
  expect(console.warn).toBe(log.functions.warn);
});

test('shared renderer logger exports the log module as default', () => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const logger = require('../../src/shared/renderer-logger');
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const log = require('electron-log/renderer');
  expect(logger.default).toBe(log);
});
