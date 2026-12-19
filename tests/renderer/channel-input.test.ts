import { channelFromInput } from '../../src/renderer/channel-input';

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
