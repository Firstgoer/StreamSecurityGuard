import { toPublicAuth } from '../../src/shared/auth';

test('toPublicAuth keeps only the name and avatar', () => {
  expect(toPublicAuth({ twitchToken: 't', refreshToken: 'r', username: 'u', avatar: 'a' })).toEqual({ username: 'u', avatar: 'a' });
});

test('toPublicAuth(null) is null', () => {
  expect(toPublicAuth(null)).toBeNull();
});
