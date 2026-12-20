export const IPC = {
  // Renderer → Main (ipcRenderer.invoke → returns value)
  ADD_STREAM:          'stream:add',
  REMOVE_STREAM:       'stream:remove',
  REFRESH_STREAM:      'stream:refresh',
  SET_QUALITY:         'stream:set-quality',
  SET_MUTE:            'stream:set-mute',
  SET_VOLUME:          'stream:set-volume',
  SET_PAUSED:          'stream:set-paused',
  MAGNIFY_SLOT:        'stream:magnify',
  DEMAGNIFY_SLOT:      'stream:demagnify',
  SET_SLOT_COUNT:      'slot:set-count',
  SWAP_STREAMS:        'slot:swap',   // (a, b): two tiles trade streams without restarting them
  UPDATE_BOUNDS:       'layout:update-bounds',
  ENTER_EDIT_MODE:     'edit:enter',
  EXIT_EDIT_MODE:      'edit:exit',
  AUTH_LOGIN:          'auth:login',
  AUTH_LOGIN_CANCEL:   'auth:login-cancel',
  AUTH_LOGOUT:         'auth:logout',
  AUTH_GET:            'auth:get',
  GET_FOLLOWING:       'twitch:get-following',
  SAVE_SESSION:        'session:save',
  LOAD_SESSION:        'session:load',
  SAVE_PRESET:         'session:save-preset',
  DELETE_PRESET:       'session:delete-preset',
  SET_DEFAULT_QUALITY:    'prefs:set-default-quality',
  SET_AUDIO_MODE:         'prefs:set-audio-mode',
  SET_LOW_LATENCY:        'prefs:set-low-latency',
  SET_CATCH_UP:           'prefs:set-catch-up',
  SET_MIN_AUTO_QUALITY:   'prefs:set-min-auto-quality',
  SET_STREAM_QUALITY:     'prefs:set-stream-quality',
  CLEAR_STREAM_QUALITIES: 'prefs:clear-stream-qualities',
  SET_CHANNEL_VOLUME:     'prefs:set-channel-volume',
  CLEAR_CHANNEL_VOLUMES:  'prefs:clear-channel-volumes',
  SET_SAVE_PAUSE_STATE:   'prefs:set-save-pause-state',
  SET_SAVE_QUALITY_STATE:     'prefs:set-save-quality-state',
  SET_CHAT_PANEL_OPEN:        'prefs:set-chat-panel-open',
  SET_CHAT_PANEL_WIDTH:       'prefs:set-chat-panel-width', // (px): persisted, clamped by main
  GET_STREAM_INFO:            'stream:get-info',
  SET_LOCALE:                 'prefs:set-locale',
  SET_HARDWARE_ACCELERATION:  'prefs:set-hardware-acceleration',
  RESTART_APP:                'app:restart',
  OPEN_EXTERNAL:              'shell:open-external',
  CLIPBOARD_WRITE:            'clipboard:write-text',
  CHAT_UPDATE:                'chat:update',
  SET_MODAL_OPEN:             'chat:set-modal-open',
  CHAT_POPOUT:                'chat:popout',        // (channel): open (or reuse) the chat window for it
  SET_WINDOW_TITLE:           'win:set-title',      // (title): the main window's title (taskbar, Alt+Tab)
  RECENT_CHANNELS_GET:        'channels:recent-get', // string[]: channels last added to a tile, newest first
  SET_ALWAYS_ON_TOP:          'win:always-on-top', // applies and persists (Preferences.alwaysOnTop)

  // Stats
  SET_STATS_ENABLED:   'stream:set-stats-enabled',

  // Renderer → Main (update)
  INSTALL_UPDATE:     'update:install',     // quit, install the downloaded update and reopen
  CHECK_FOR_UPDATES:  'update:check',       // manual check (app + streamlink); UpdateCheckResult
  STREAMLINK_RECHECK: 'streamlink:recheck', // look for streamlink again; resolves true when found
  APP_INFO_GET:       'app:info-get',       // AppInfo: app version + streamlink's last status (or null)

  // Main → Renderer (one-way push)
  STREAMLINK_STATUS:  'streamlink:status',
  UPDATE_AVAILABLE:   'update:available',
  UPDATE_READY:       'update:ready',
  UPDATE_PROGRESS:    'update:progress',
  UPDATE_FAILED:      'update:failed',
  STREAM_STATUS:       'stream:status',
  STREAM_DELAY:        'stream:delay',
  STREAM_STATS:        'stream:stats',
  STREAM_RETRY:        'stream:retry',   // (slotIndex, nextRetryAt epoch ms | null)
  STREAM_QUALITIES:    'stream:qualities', // (slotIndex, rendition names highest first): the channel's renditions
  STREAM_META:         'stream:meta',    // (slotIndex, StreamMeta): title and category from streamlink, on every start
  STREAM_LEVEL:        'stream:level',   // (slotIndex, rendition name | null): what the player shows now, on change
  STREAM_FROZEN:       'stream:frozen',  // (slotIndex, frozen): no new frame for 10 s while playing, or frames again
  AUTH_CHANGED:        'auth:changed',
  AUTH_LOGIN_FAILED:   'auth:login-failed',
  PREFS_INIT:          'prefs:init',        // (prefs, presets, streamQualities, appVersion, appliedHardwareAcceleration, channelVolumes)

  // Main → Stream view WebContentsView
  PLAYER_LOAD:         'player:load',
  PLAYER_MUTE:         'player:mute',
  PLAYER_VOLUME:       'player:volume',
  PLAYER_PAUSE:        'player:pause',
  PLAYER_RESUME:       'player:resume',
  PLAYER_STATS_TOGGLE: 'player:stats-toggle',
  PLAYER_CATCH_UP:     'player:catch-up',
  PLAYER_MIN_AUTO_QUALITY: 'player:min-auto-quality', // (MinAutoQuality): floor for auto / match, applied at once
  PLAYER_SET_QUALITY:  'player:set-quality', // (Quality): switch rendition in place, no reload

  // Stream view → Main
  PLAYER_DELAY_REPORT:  'player:delay-report',
  PLAYER_STATUS_REPORT: 'player:status-report',
  PLAYER_FETCH_HLS:     'player:fetch-hls',
  PLAYER_ABORT_HLS:     'player:abort-hls',
  PLAYER_STATS_REPORT:  'player:stats-report',
  PLAYER_LEVELS_REPORT: 'player:levels-report', // (rendition names): the multivariant playlist's renditions
  PLAYER_LEVEL_REPORT:  'player:level-report',  // (rendition name | null): the rendition on screen, on change
  PLAYER_FROZEN_REPORT: 'player:frozen-report', // (frozen): the picture stopped / moves again
} as const;
