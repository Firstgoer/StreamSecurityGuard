import type { StreamMeta } from '../shared/types';

/**
 * How to show a channel: its display name ('xQc', 'BLASTPremier', from streamlink's metadata)
 * when that is only a capitalisation of the login, else the login itself (a display name in
 * another script, e.g. CJK, would not tell which channel it is; unknown before metadata arrives).
 * Only for showing: URLs, storage keys and comparisons keep the login.
 */
export function displayName(login: string, meta: StreamMeta | null | undefined): string {
  const author = meta?.author?.trim();
  return author && author.toLowerCase() === login.toLowerCase() ? author : login;
}
