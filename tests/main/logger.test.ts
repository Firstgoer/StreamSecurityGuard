jest.mock('electron-log/main', () => ({
  initialize: jest.fn(),
  transports: { file: { level: 'info' as string | false } },
  functions: { log: jest.fn(), error: jest.fn(), warn: jest.fn() },
}));

// Isolate module between tests so each require() runs the module top-level code fresh
beforeEach(() => {
  jest.resetModules();
});

test('main logger calls initialize on load', () => {
  require('../../src/main/logger');
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const log = require('electron-log/main');
  expect(log.initialize).toHaveBeenCalled();
});

test('main logger sets file transport level to false when app is not packaged', () => {
  // The electron mock has app.isPackaged = false
  require('../../src/main/logger');
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const log = require('electron-log/main');
  expect(log.transports.file.level).toBe(false);
});

test('main logger patches console with log functions', () => {
  require('../../src/main/logger');
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const log = require('electron-log/main');
  // Object.assign(console, log.functions) should have run
  expect(console.log).toBe(log.functions.log);
  expect(console.error).toBe(log.functions.error);
  expect(console.warn).toBe(log.functions.warn);
});
