export const en = {
  // AddStreamPanel
  addStream_title: 'Add Stream',
  addStream_placeholder: 'Channel name...',
  addStream_button: 'Add',
  addStream_followingLive: 'Following (live)',
  addStream_followingOffline: 'Following (offline)',

  // StreamSlot
  slot_offline: 'offline',

  // EditMode
  edit_title: 'Edit Streams',
  edit_slots: '{n} slots',
  edit_slotLabel: 'Slot {n}',
  edit_activeStatus: '{active} active / {total} configured',

  // HelpOverlay — keyboard descriptions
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
  help_keyD: 'Deselect main — return to equal grid',

  // HelpOverlay — mouse actions (first column)
  help_mouseClickSecondary: 'Click secondary',
  help_mouseDblMain: 'Double-click main',
  help_mouseRightHold: 'Right-hold secondary',
  help_mouseMidClick: 'Middle-click secondary',
  help_mouseRightMain: 'Right-click main',
  help_mouseHoverMain: 'Hover main',
  help_mouseHoverSecondary: 'Hover secondary',

  // HelpOverlay — mouse descriptions (second column)
  help_mouseClickSecondaryDesc: 'Swap to main slot',
  help_mouseDblMainDesc: 'Deselect main — equal grid',
  help_mouseRightHoldDesc: 'Magnify for quick look (release to dismiss)',
  help_mouseHoverMainDesc: 'Show: Grid, Audio, Chat, Pause, Refresh, Quality',
  help_mouseHoverSecondaryDesc: 'Show: Audio, Pause, Refresh, Quality',

  // HelpOverlay — mode-dependent mute description (mouse rows)
  help_muteMulti: 'Toggle mute',
  help_muteSingle: 'Set audio source',

  // SettingsPanel
  settings_title: 'Settings',
  settings_language: 'Language',
  settings_streams: 'Streams',
  settings_editStreams: 'Edit Streams',
  settings_defaultQuality: 'Default Quality',
  settings_streamQualityMemory: 'Stream Quality Memory',
  settings_saved: '{n} saved',
  settings_clearAll: 'Clear all',
  settings_audioMode: 'Audio Mode',
  settings_audioMulti: 'Multi-source',
  settings_audioSingle: 'Single source',
  settings_lowLatency: 'Low-Latency Mode',
  settings_lowLatencyHint: 'Restart streams to apply',
  settings_on: 'On',
  settings_off: 'Off',
  settings_savePause: 'Save Pause State on Restart',
  settings_saveQuality: 'Save Quality State on Restart',
  settings_presets: 'Presets',
  settings_noPresets: 'No saved presets',
  settings_loadConfirm: 'Load "{name}"?',
  settings_load: 'Load',
  settings_presetNamePlaceholder: 'Preset name...',
  settings_save: 'Save',
  settings_import: 'Import',
  settings_account: 'Account',
  settings_logout: 'Logout',
  settings_connectTwitch: 'Connect Twitch',

  // ImportPresetModal
  modal_title: 'Import Preset',
  modal_presetName: 'Preset name',
  modal_presetNamePlaceholder: 'My preset…',
  modal_streamsLabel: 'Streams — one per line (channel name or Twitch URL)',
  modal_noStreams: 'No streams entered',
  modal_streamCountOne: '1 stream',
  modal_streamCountMany: '{n} streams',
  modal_tooMany: '— max {max}',
  modal_trimExtra: 'Remove extra slots',
  modal_trimExtraHint: 'If you have more slots configured than streams imported, shrink the count to match',
  modal_cancel: 'Cancel',
  modal_importLoad: 'Import & Load',
  modal_errorName: 'Preset name is required',
  modal_errorMin: 'Add at least 1 stream',
  modal_errorMax: 'Maximum {max} streams allowed',

  // QualityPicker
  quality_best: 'Best',
  quality_worst: 'Worst',
} as const;

export type Translations = typeof en;
