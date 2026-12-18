import { isNewerVersion, normalizeVersion } from '../../src/main/version';

describe('normalizeVersion', () => {
  it.each([
    ['v8.6.3', '8.6.3'],
    ['8.6.3-1', '8.6.3'],   // Windows build packaging revision
    [' 8.6.3 ', '8.6.3'],
    ['8.6.3', '8.6.3'],
  ])('%s -> %s', (tag, expected) => {
    expect(normalizeVersion(tag)).toBe(expected);
  });
});

describe('isNewerVersion', () => {
  it.each([
    ['8.7.0', '8.6.3', true],
    ['8.6.10', '8.6.9', true],   // numeric, not lexical
    ['9.0', '8.9.9', true],
    ['8.6.3-2', '8.6.3', false], // rebuild of the same streamlink version
    ['v8.6.3', '8.6.3', false],
    ['8.6', '8.6.0', false],
    ['8.6.2', '8.6.3', false],
    ['8.6.3.1', '8.6.3', true],
  ])('%s newer than %s: %s', (latest, current, expected) => {
    expect(isNewerVersion(latest, current)).toBe(expected);
  });
});
