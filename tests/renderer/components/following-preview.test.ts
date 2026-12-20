/**
 * @jest-environment jsdom
 */
import { previewPosition, previewUrl } from '../../../src/renderer/components/add-streams/FollowingTab';

describe('following live previews', () => {
  test('previewUrl fills in 320x180 for Twitch CDN templates only', () => {
    expect(previewUrl('https://static-cdn.jtvnw.net/p/live_user_a-{width}x{height}.jpg')).toBe('https://static-cdn.jtvnw.net/p/live_user_a-320x180.jpg');
    expect(previewUrl(undefined)).toBeNull();
    expect(previewUrl('')).toBeNull();
    expect(previewUrl('http://static-cdn.jtvnw.net/x.jpg')).toBeNull();
    expect(previewUrl('https://static-cdn.jtvnw.net.evil.example/x.jpg')).toBeNull();
  });

  test('previewPosition: above the row at its right end, below when there is no room above', () => {
    expect(previewPosition({ top: 300, bottom: 340, right: 700 })).toEqual({ left: 500, top: 186 });
    expect(previewPosition({ top: 50, bottom: 90, right: 700 })).toEqual({ left: 500, top: 96 });
    expect(previewPosition({ top: 300, bottom: 340, right: 100 })).toEqual({ left: 8, top: 186 });
  });
});
