export const IPC = {
  // Renderer → Main (ipcRenderer.invoke → returns value)
  ADD_STREAM:          'stream:add',
  REMOVE_STREAM:       'stream:remove',
  REFRESH_STREAM:      'stream:refresh',
  SET_QUALITY:         'stream:set-quality',
  SET_MUTE:            'stream:set-mute',
  SWAP_STREAMS:        'stream:swap',
  SET_SLOT_COUNT:      'slot:set-count',
  UPDATE_BOUNDS:       'layout:update-bounds',
  ENTER_EDIT_MODE:     'edit:enter',
  EXIT_EDIT_MODE:      'edit:exit',
  AUTH_LOGIN:          'auth:login',
  AUTH_LOGOUT:         'auth:logout',
  GET_FOLLOWING:       'twitch:get-following',
  SAVE_SESSION:        'session:save',
  LOAD_SESSION:        'session:load',
  SAVE_PRESET:         'session:save-preset',
  LOAD_PRESET:         'session:load-preset',
  DELETE_PRESET:       'session:delete-preset',
  SET_DEFAULT_QUALITY: 'prefs:set-default-quality',
  SET_AUDIO_MODE:      'prefs:set-audio-mode',

  // Main → Renderer (one-way push)
  STREAM_STATUS:       'stream:status',
  STREAM_DELAY:        'stream:delay',
  AUTH_CHANGED:        'auth:changed',
  FOLLOWING_LIST:      'twitch:following-list',

  // Main → Stream view WebContentsView
  PLAYER_LOAD:         'player:load',
  PLAYER_MUTE:         'player:mute',
  PLAYER_PAUSE:        'player:pause',
  PLAYER_RESUME:       'player:resume',
  PLAYER_STOP:         'player:stop',

  // Stream view → Main
  PLAYER_DELAY_REPORT:  'player:delay-report',
  PLAYER_STATUS_REPORT: 'player:status-report',
} as const;
