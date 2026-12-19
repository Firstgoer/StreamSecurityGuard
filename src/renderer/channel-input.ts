/**
 * The Twitch login typed or pasted into a channel field: trimmed and lower-cased, and a
 * twitch.tv link (with or without https://, www. or m.) reduced to its login. '' when empty.
 */
export function channelFromInput(text: string): string {
  const trimmed = text.trim();
  const match = trimmed.match(/^(?:https?:\/\/)?(?:www\.|m\.)?twitch\.tv\/([a-zA-Z0-9_]+)/i);
  return (match ? match[1] : trimmed).toLowerCase();
}

/** True for a name Twitch could have: letters, digits and underscores, at most 25 characters. */
export function isValidChannel(name: string): boolean {
  return /^[a-z0-9_]{1,25}$/.test(name);
}
