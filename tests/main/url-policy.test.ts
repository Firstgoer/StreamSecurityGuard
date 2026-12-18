import { shell } from 'electron';
import {
  isAllowedHlsUrl, isAllowedExternalUrl, openExternalSafe, isAllowedChatUrl, isTwitchLoginUrl, EXTERNAL_HOSTS,
} from '../../src/main/url-policy';

beforeEach(() => jest.clearAllMocks());

describe('isAllowedHlsUrl (PLAYER_FETCH_HLS allowlist)', () => {
  // Hosts seen in real streamlink output and Twitch playlists.
  test.each([
    'https://euw12.playlist.ttvnw.net/v1/playlist/abc.m3u8',
    'https://ae6efad49b8a.j.cloudfront.hls.ttvnw.net/v1/segment/xyz.ts',
    'https://usher.ttvnw.net/api/channel/hls/xqc.m3u8?sig=1&token=2',
    'https://video-weaver.fra05.hls.ttvnw.net/v1/playlist/a.m3u8',
    'https://video-edge-c2a1b4.fra05.abs.hls.ttvnw.net/v1/segment/b.ts',
    'https://euc13.playlist.live-video.net/v1/playlist/c.m3u8',
  ])('allows %s', (url) => {
    expect(isAllowedHlsUrl(url)).toBe(true);
  });

  test.each([
    ['plain http', 'http://usher.ttvnw.net/x.m3u8'],
    ['another site', 'https://example.com/seg.ts'],
    ['a look-alike suffix', 'https://ttvnw.net.evil.com/x.ts'],
    ['a look-alike prefix', 'https://evilttvnw.net/x.ts'],
    ['generic cloudfront', 'https://d1234.cloudfront.net/x.ts'],
    ['localhost', 'https://localhost/x'],
    ['a LAN address', 'https://192.168.1.1/admin'],
    ['a custom port', 'https://usher.ttvnw.net:8443/x.m3u8'],
    ['credentials', 'https://user:pw@usher.ttvnw.net/x.m3u8'],
    ['file://', 'file:///etc/passwd'],
    ['data:', 'data:text/plain,hi'],
    ['not a URL', 'not a url'],
    ['not a string', 42],
  ])('refuses %s', (_label, url) => {
    expect(isAllowedHlsUrl(url)).toBe(false);
  });
});

describe('isAllowedExternalUrl / openExternalSafe', () => {
  test('without a host list any https URL is allowed, nothing else', () => {
    expect(isAllowedExternalUrl('https://www.youtube.com/watch?v=1')).toBe(true);
    expect(isAllowedExternalUrl('http://www.youtube.com/')).toBe(false);
    expect(isAllowedExternalUrl('file:///Applications/Calculator.app')).toBe(false);
    expect(isAllowedExternalUrl('ms-settings:privacy')).toBe(false);
  });

  test('with a host list the host must match exactly', () => {
    expect(isAllowedExternalUrl('https://github.com/streamlink/windows-builds/releases', EXTERNAL_HOSTS)).toBe(true);
    expect(isAllowedExternalUrl('https://www.twitch.tv/activate', EXTERNAL_HOSTS)).toBe(true);
    expect(isAllowedExternalUrl('https://streamlink.github.io/install.html', EXTERNAL_HOSTS)).toBe(true);
    expect(isAllowedExternalUrl('https://gist.github.com/x', EXTERNAL_HOSTS)).toBe(false);
    expect(isAllowedExternalUrl('https://github.com.evil.com/', EXTERNAL_HOSTS)).toBe(false);
  });

  test('openExternalSafe opens allowed URLs and refuses the rest', async () => {
    expect(await openExternalSafe('https://github.com/x', EXTERNAL_HOSTS)).toBe(true);
    expect(shell.openExternal).toHaveBeenCalledWith('https://github.com/x');
    expect(await openExternalSafe('file:///bin/sh')).toBe(false);
    expect(await openExternalSafe(undefined)).toBe(false);
    expect(shell.openExternal).toHaveBeenCalledTimes(1);
  });
});

describe('chat URLs', () => {
  test('the chat may stay on twitch.tv and its subdomains over https', () => {
    expect(isAllowedChatUrl('https://www.twitch.tv/popout/xqc/chat?popout=')).toBe(true);
    expect(isAllowedChatUrl('https://twitch.tv/')).toBe(true);
    expect(isAllowedChatUrl('https://id.twitch.tv/oauth2/authorize')).toBe(true);
    expect(isAllowedChatUrl('http://www.twitch.tv/')).toBe(false);
    expect(isAllowedChatUrl('https://twitch.tv.evil.com/')).toBe(false);
  });

  test('isTwitchLoginUrl matches only Twitch login pages', () => {
    expect(isTwitchLoginUrl('https://www.twitch.tv/login')).toBe(true);
    expect(isTwitchLoginUrl('https://www.twitch.tv/signup?x=1')).toBe(true);
    expect(isTwitchLoginUrl('https://www.twitch.tv/passport-callback/abc')).toBe(true);
    expect(isTwitchLoginUrl('https://id.twitch.tv/oauth2/authorize')).toBe(true);
    expect(isTwitchLoginUrl('https://www.twitch.tv/loginfoo')).toBe(false);
    expect(isTwitchLoginUrl('https://www.twitch.tv/xqc')).toBe(false);
    expect(isTwitchLoginUrl('https://evil.example/login')).toBe(false);
    expect(isTwitchLoginUrl(null)).toBe(false);
  });
});
