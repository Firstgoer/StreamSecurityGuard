export const en = {
  // AddStreamPanel
  addStream_title: 'Add Stream',
  addStream_placeholder: 'Channel name...',
  addStream_button: 'Add',
  addStream_followingLive: 'Following (live)',
  addStream_followingOffline: 'Following (offline)',
  addStream_freeSlots: '{free} of {total} slots free',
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
  edit_title: 'Edit Streams',
  edit_slots: '{n} slots',
  edit_slotLabel: 'Slot {n}',
  edit_activeStatus: '{active} active / {total} configured',

  // HelpOverlay - keyboard descriptions
  help_title: 'Controls',
  help_colKeyboard: 'Keyboard',
  help_colMouse: 'Mouse',
  help_keyQuestion: 'Toggle this help overlay',
  help_keyEsc: 'Close overlay / close settings',
  help_keyE: 'Enter / exit edit mode',
  help_keyC: 'Toggle chat panel',
  help_keyMMulti: 'Toggle mute (main stream)',
  help_keyMSingle: 'Set audio source (main stream)',
  help_keyR: 'Refresh main stream',
  help_keyD: 'Deselect main - return to equal grid',

  // HelpOverlay - mouse actions (first column)
  help_mouseClickSecondary: 'Click secondary',
  help_mouseDblMain: 'Double-click main',
  help_mouseRightHold: 'Right-hold secondary',
  help_mouseMidClick: 'Middle-click secondary',
  help_mouseRightMain: 'Right-click main',
  help_mouseHoverMain: 'Hover main',
  help_mouseHoverSecondary: 'Hover secondary',

  // HelpOverlay - mouse descriptions (second column)
  help_mouseClickSecondaryDesc: 'Swap to main slot',
  help_mouseDblMainDesc: 'Deselect main - equal grid',
  help_mouseRightHoldDesc: 'Magnify for quick look (release to dismiss)',
  help_mouseHoverMainDesc: 'Show: Grid, Audio, Chat, Pause, Refresh, Quality',
  help_mouseHoverSecondaryDesc: 'Show: Audio, Pause, Refresh, Quality',

  // HelpOverlay - mode-dependent mute description (mouse rows)
  help_muteMulti: 'Toggle mute',
  help_muteSingle: 'Set audio source',

  // SettingsPanel
  settings_title: 'Settings',
  settings_language: 'Language',
  settings_streams: 'Streams',
  settings_editStreams: 'Edit Streams',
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
  settings_hardwareAccel:     'Hardware Acceleration',
  settings_hardwareAccelHint: 'Requires restart to apply.',
  settings_restartRequired:   'Restart required to apply.',
  settings_restartNow:        'Restart Now',
  settings_on: 'On',
  settings_onRestart: 'On Restart',
  settings_savePause: 'Save pause state',
  settings_saveQuality: 'Save quality state',
  settings_presets: 'Lists',
  settings_noPresets: 'No saved lists',
  settings_loadConfirm: 'Load "{name}"?',
  settings_load: 'Load',
  settings_presetNamePlaceholder: 'List name...',
  settings_save: 'Save',
  settings_import: 'Import',
  settings_account: 'Twitch Account',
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
  settings_addPresets: 'Add List',

  // ImportPresetModal
  modal_title: 'Add streams',
  modal_presetName: 'List name',
  modal_presetNamePlaceholder: 'My list…',
  modal_streamsLabel: 'Streams - one per line (channel name or Twitch URL)',
  modal_noStreams: 'No streams entered',
  modal_streamCountOne: '1 stream',
  modal_streamCountMany: '{n} streams',
  modal_tooMany: '- max {max}',
  modal_trimExtra: 'Remove extra slots',
  modal_trimExtraHint: 'If you have more slots configured than streams imported, shrink the count to match',
  modal_cancel: 'Cancel',
  modal_importLoad: 'Import & Load',
  modal_errorName: 'List name is required',
  modal_errorMin: 'Add at least 1 stream',
  modal_errorMax: 'Maximum {max} streams allowed',

  // QualityPicker
  quality_best: 'Best',
  quality_worst: 'Worst',

  // StreamInfo overlay
  info_viewers: '{count} viewers',
  info_live: 'Live {duration}',
  info_loading: 'Loading…',
  info_unavailable: 'Info unavailable',
  info_statsTitle: 'Stream stats',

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

} as const;

export type Translations = {
  [key in keyof typeof en]: string;
};
