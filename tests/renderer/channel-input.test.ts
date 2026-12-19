import { channelFromInput, isValidChannel } from '../../src/renderer/channel-input';

describe('channelFromInput', () => {
  it.each([
    ['  xQc ', 'xqc'],
    ['https://www.twitch.tv/Shroud', 'shroud'],
    ['twitch.tv/nuke73?ref=1', 'nuke73'],
    ['https://m.twitch.tv/some_one/videos', 'some_one'],
    ['   ', ''],
  ])('%j → %j', (input, expected) => {
    expect(channelFromInput(input)).toBe(expected);
  });
});

describe('isValidChannel', () => {
  it('accepts Twitch login names only', () => {
    expect(isValidChannel('knjazevdesu')).toBe(true);
    expect(isValidChannel('a_b_1')).toBe(true);
    expect(isValidChannel('')).toBe(false);
    expect(isValidChannel('two words')).toBe(false);
    expect(isValidChannel('bad-name')).toBe(false);
    expect(isValidChannel('a'.repeat(26))).toBe(false);
  });
});
