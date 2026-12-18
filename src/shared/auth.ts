import type { PublicAuth, StoredData } from './types';

/**
 * The part of the stored login the UI may see. The Twitch access and refresh tokens stay in the
 * main process: the renderer only shows who is logged in.
 */
export function toPublicAuth(auth: StoredData['auth']): PublicAuth | null {
  return auth ? { username: auth.username, avatar: auth.avatar } : null;
}
