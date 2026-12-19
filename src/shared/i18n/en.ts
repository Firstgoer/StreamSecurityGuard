export const en = {
  // AddStreamPanel
  addStream_title: 'Add stream',
  addStream_placeholder: 'Channel name...',
  addStream_button: 'Add',
  addStream_followingLive: 'Following (live)',
  addStream_followingOffline: 'Following (offline)',
  addStream_freeSlots_one: '{free} of {total} tile free',
  addStream_freeSlots_other: '{free} of {total} tiles free',
  addStream_addSelected: 'Add selected ({n})',

  // StreamSlot
  slot_offline: 'offline',
  slot_network_error: 'network error',
  slot_retryIn: 'Retrying in {time}',
  slot_delay: '{n}s',
  slot_durationHms: '{h}h {m}m {s}s',
  slot_durationMs: '{m}m {s}s',
  slot_viewersThousands: '{n}K',
  slot_viewersMillions: '{n}M',

  // EditMode
  edit_title: 'Edit streams',
  edit_slots_one: '{n} tile',
  edit_slots_other: '{n} tiles',
  edit_slotLabel: 'Tile {n}',
  edit_activeStatus: '{active} active / {total} configured',

  // HelpOverlay - keyboard descriptions
  help_title: 'Controls',
  help_colKeyboard: 'Keyboard',
  help_colMouse: 'Mouse / trackpad',
  help_keyQuestion: 'Toggle this help overlay',
  help_keyEsc: 'Close overlay / close settings',
  help_keyE: 'Enter / exit edit mode',
  help_keyC: 'Toggle chat panel',
  help_keyMMulti: 'Toggle mute (focused tile, else main)',
  help_keyMSingle: 'Set audio source (focused tile, else main)',
  help_keyD: 'Deselect main — return to equal grid',

  // HelpOverlay - mouse actions (first column)
  help_mouseClickSecondary: 'Click secondary tile',
  help_mouseDblMain: 'Double-click main tile',
  help_mouseRightHold: 'Right-hold secondary tile',
  help_mouseMidClick: 'Middle-click secondary tile',
  help_mouseRightMain: 'Right-click main tile',
  help_mouseHoverMain: 'Hover main tile',
  help_mouseHoverSecondary: 'Hover secondary tile',

  // HelpOverlay - mouse descriptions (second column)
  help_mouseClickSecondaryDesc: 'Make it the main tile',
  help_mouseDblMainDesc: 'Deselect main — equal grid',
  help_mouseRightHoldDesc: 'Magnify for quick look (release to dismiss)',
  help_mouseHoverMainDesc: 'Show: Grid, Audio, Chat, Pause, Refresh, Quality',
  help_mouseHoverSecondaryDesc: 'Show: Audio, Pause, Refresh, Quality',

  // HelpOverlay - mode-dependent mute description (mouse rows)
  help_muteMulti: 'Toggle mute',
  help_muteSingle: 'Set audio source',

  // HelpOverlay - empty tile and lists rows (mouse column)
  help_mouseClickEmpty: 'Click empty tile',
  help_mouseClickEmptyDesc: 'Add a stream',
  help_lists: 'Settings → Lists',
  help_listsDesc: 'Save and load sets of streams',

  // SettingsPanel
  settings_title: 'Settings',
  settings_language: 'Language',
  settings_streams: 'Streams',
  settings_editStreams: 'Edit streams',
  settings_playback: 'Playback',
  settings_defaultQuality: 'Default quality',
  settings_qualityMemory: 'Quality memory',
  settings_saved: '{n} saved',
  settings_clearAll: 'Clear all',
  settings_audioMode: 'Audio mode',
  settings_audioMulti: 'Multi',
  settings_audioSingle: 'Single',
  settings_lowLatency: 'Low latency',
  settings_lowLatencyHint: 'Restart streams to apply',
  settings_hardwareAccel:     'Hardware acceleration',
  settings_hardwareAccelHint: 'Requires restart to apply.',
  settings_restartRequired:   'Restart required to apply.',
  settings_restartNow:        'Restart now',
  settings_on: 'On',
  settings_onRestart: 'On restart',
  settings_savePause: 'Save pause state',
  settings_saveQuality: 'Save quality state',
  settings_presets: 'Lists',
  settings_noPresets: 'No saved lists',
  settings_loadConfirm: 'Load "{name}"?',
  settings_load: 'Load',
  settings_presetNamePlaceholder: 'List name...',
  settings_save: 'Save',
  settings_import: 'Import',
  settings_account: 'Twitch account',
  settings_logout: 'Logout',
  settings_connectTwitch: 'Connect Twitch',
  settings_connectTwitchDesc: 'Enables: following list, live channel info, stream suggestions.',
  settings_deviceCodePrompt: 'Enter this code on the Twitch activation page:',
  settings_deviceCodeOpen: 'Open twitch.tv/activate',
  settings_deviceCodeWaiting: 'Waiting for approval…',
  settings_deviceCodeCancel: 'Cancel',
  settings_deviceCodeCopy: 'Copy code',
  settings_deviceCodeCopyLink: 'Copy link',
  settings_copied: 'Copied',
  settings_loginFailed: 'Login failed or the code expired. Try again.',
  settings_addPresets: 'Add list',

  // ImportPresetModal
  modal_title: 'Add streams',
  modal_presetName: 'List name',
  modal_presetNamePlaceholder: 'My list…',
  modal_streamsLabel: 'Streams — one per line (channel name or Twitch URL)',
  modal_noStreams: 'No streams entered',
  modal_streamCount_one: '{n} stream',
  modal_streamCount_other: '{n} streams',
  modal_tooMany: '— max {max}',
  modal_trimExtra: 'Remove extra tiles',
  modal_trimExtraHint: 'If there are more tiles than imported streams, remove the extra tiles',
  modal_cancel: 'Cancel',
  modal_importLoad: 'Import & load',
  modal_errorName: 'List name is required',
  modal_errorMin: 'Add at least 1 stream',
  modal_errorMax: 'Maximum {max} streams allowed',

  // QualityPicker
  quality_best: 'Best',
  quality_worst: 'Worst',

  // StreamInfo overlay
  info_viewers_one: '{count} viewer',
  info_viewers_other: '{count} viewers',
  info_live: 'Live {duration}',
  info_loading: 'Loading…',
  info_unavailable: 'Info unavailable',

  // Playback stats overlay
  stats_title: 'Playback stats',
  stats_buffer: 'Buffer: {n}s',
  stats_bandwidth: 'BW: {n} kbps',

  // TopBar notifications
  topbar_streamlinkMissing: 'Streamlink not found — streams will not play',
  topbar_streamlinkChecking: 'Checking streamlink installation…',
  topbar_streamlinkDownloading: 'Downloading streamlink… {progress}%',
  topbar_streamlinkExtracting: 'Extracting streamlink… {progress}%',
  topbar_appUpdate: 'App update available: v{version}',
  topbar_streamlinkUpdate: 'Streamlink update available: v{version}',
  topbar_streamlinkUpdating: 'updating… {progress}%',
  topbar_streamlinkUpdated: 'updated',
  topbar_restartToInstall: 'Restart the app to install v{version}',
  topbar_restartToUpdate: 'Restart to update',
  topbar_appDownloading: 'downloading v{version}… {progress}%',
  topbar_alwaysOnTop: 'Always on top',
  topbar_live: '{n} live',
  topbar_paused: '{n} paused',

  // Help: new keyboard / trackpad rows
  help_keyDigits: 'Make tile 1–9 (0 = tile 10) main',
  help_keyArrows: 'Move focus between tiles',
  help_keyEnter: 'Make the focused tile main',
  help_mouseMuteButton: 'Speaker button on a tile (hover)',

  // Accessible names and tooltips of icon-only buttons
  a11y_close: 'Close',
  a11y_dismiss: 'Dismiss',
  a11y_help: 'Help (?)',
  a11y_settings: 'Settings',
  a11y_tile: 'Tile {n}: {channel}',
  a11y_tileMain: 'Tile {n}: {channel} (main)',
  a11y_grid: 'Back to grid (D)',
  a11y_mute: 'Mute',
  a11y_unmute: 'Unmute',
  a11y_volume: 'Volume',
  a11y_chat: 'Toggle chat (C)',
  a11y_pause: 'Pause',
  a11y_resume: 'Resume',
  a11y_refresh: 'Refresh stream',
  a11y_quality: 'Quality',
  a11y_addSlot: 'Add tile',
  a11y_removeSlot: 'Remove tile',
  a11y_addStream: 'Add stream to tile {n}',
  a11y_removeStream: 'Remove {channel}',
  a11y_renameList: 'Rename list',
  a11y_saveName: 'Save name',
  a11y_updateList: 'Replace list with current streams',
  a11y_deleteList: 'Delete list',
  a11y_cancel: 'Cancel',

  // Settings layout, list actions, About, top bar update states
  settings_quality: 'Quality',
  settings_audio: 'Audio',
  settings_audioMultiHint: 'Multi: any number of streams can play sound at once.',
  settings_audioSingleHint: 'Single: one stream plays sound, the rest stay muted.',
  settings_rememberQuality: 'Remember quality per channel',
  settings_clearQualitiesHint: 'Applies to streams you open next',
  settings_importList: 'Import list',
  settings_saveCurrentAs: 'Save current as…',
  settings_deleteConfirm: 'Delete?',
  settings_replaceConfirm: 'Replace "{name}"?',
  settings_yes: 'Yes',
  settings_no: 'No',
  settings_replaced: 'Replaced',
  settings_about: 'About',
  settings_appVersion: 'App version',
  settings_streamlinkVersion: 'Streamlink',
  settings_notFound: 'Not found',
  settings_versionAvailable: 'v{version} available',
  topbar_downloadingUpdate: 'Downloading update… {progress}%',
  topbar_updateFailed: 'Update failed: download v{version}',
  topbar_updatingStreamlink: 'Updating Streamlink… {progress}%',
  topbar_streamlinkUpdatedNote: 'Streamlink updated',

  // Tiles and keyboard: can't-play state, Add stream from a tile, tile tooltips, more shortcuts.
  slot_error: "Can't play",
  slot_errorReason_unauthorized: 'Twitch refused this stream (restricted)',
  slot_errorReason_not_found: 'No such channel',
  slot_errorReason_streamlink_missing: 'Streamlink not found',
  slot_errorReason_unknown: 'Streamlink could not start it',
  tile_hintMulti: 'Click: make main · Hold right-click: quick look · Middle-click: mute',
  tile_hintSingle: 'Click: make main · Hold right-click: quick look · Middle-click: audio source',
  help_keyRTile: 'Refresh (focused tile, else main)',
  help_keyP: 'Pause / resume (focused tile, else main)',
  help_keyQ: 'Open quality picker (focused tile, else main)',
  help_keyVolume: 'Volume up / down (focused tile, else main)',
  help_keyA: 'Add stream (focused or first empty tile)',
  help_keyZ: 'Hold: quick look (focused tile, else main)',

} as const;

type EnKey = keyof typeof en;

/** Counted strings: `<base>_one` and `<base>_other` in every locale; see `plural.ts`. */
type BaseOf<K> = K extends `${infer B}_other` ? B : never;
export type PluralBase = BaseOf<EnKey>;

export type Translations = { [key in EnKey]: string };

/** A locale's strings: every English key, plus `_few` / `_many` forms of counted strings where the language has them (Russian). */
export type LocaleTranslations = Translations & { [key in `${PluralBase}_${'few' | 'many'}`]?: string };
