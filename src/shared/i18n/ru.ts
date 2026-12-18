import type { Translations } from './en';

export const ru: Translations = {
  // AddStreamPanel
  addStream_title: 'Добавить стрим',
  addStream_placeholder: 'Название канала...',
  addStream_button: 'Добавить',
  addStream_followingLive: 'Подписки (в эфире)',
  addStream_followingOffline: 'Подписки (не в эфире)',
  addStream_freeSlots: '{free} из {total} слотов свободно',
  addStream_addSelected: 'Добавить выбранные ({n})',

  // StreamSlot
  slot_offline: 'оффлайн',
  slot_network_error: 'ошибка сети',
  slot_delay: '{n} с',
  slot_durationHms: '{h} ч {m} мин {s} с',
  slot_durationMs: '{m} мин {s} с',
  slot_viewersThousands: '{n} тыс.',
  slot_viewersMillions: '{n} млн',

  // EditMode
  edit_title: 'Редактировать стримы',
  edit_slots: '{n} слотов',
  edit_slotLabel: 'Слот {n}',
  edit_activeStatus: '{active} активных / {total} настроено',

  // HelpOverlay - keyboard descriptions
  help_title: 'Управление',
  help_colKeyboard: 'Клавиатура',
  help_colMouse: 'Мышь',
  help_keyQuestion: 'Показать/скрыть справку',
  help_keyEsc: 'Закрыть панель / закрыть настройки',
  help_keyE: 'Войти / выйти из режима редактирования',
  help_keyC: 'Открыть/закрыть чат',
  help_keyMMulti: 'Выкл./вкл. звук (главный стрим)',
  help_keyMSingle: 'Выбрать источник звука (главный стрим)',
  help_keyR: 'Перезагрузить главный стрим',
  help_keyD: 'Снять выбор главного - равная сетка',

  // HelpOverlay - mouse actions
  help_mouseClickSecondary: 'Клик по второстепенному',
  help_mouseDblMain: 'Двойной клик по главному',
  help_mouseRightHold: 'Удерживать ПКМ на второстепенном',
  help_mouseMidClick: 'Средняя кнопка мыши',
  help_mouseRightMain: 'ПКМ по главному',
  help_mouseHoverMain: 'Наведение на главный',
  help_mouseHoverSecondary: 'Наведение на второстепенный',

  // HelpOverlay - mouse descriptions
  help_mouseClickSecondaryDesc: 'Сделать главным',
  help_mouseDblMainDesc: 'Снять выбор - равная сетка',
  help_mouseRightHoldDesc: 'Увеличить для просмотра (отпустить для закрытия)',
  help_mouseHoverMainDesc: 'Показать: Сетка, Звук, Чат, Пауза, Обновить, Качество',
  help_mouseHoverSecondaryDesc: 'Показать: Звук, Пауза, Обновить, Качество',

  // HelpOverlay - mode-dependent
  help_muteMulti: 'Выкл./вкл. звук',
  help_muteSingle: 'Выбрать источник звука',

  // SettingsPanel
  settings_title: 'Настройки',
  settings_language: 'Язык',
  settings_streams: 'Стримы',
  settings_editStreams: 'Редактировать стримы',
  settings_playback: 'Воспроизведение',
  settings_defaultQuality: 'Качество по умолчанию',
  settings_qualityMemory: 'Память качества',
  settings_saved: '{n} сохранено',
  settings_clearAll: 'Очистить всё',
  settings_audioMode: 'Режим звука',
  settings_audioMulti: 'Мульти',
  settings_audioSingle: 'Один',
  settings_lowLatency: 'Низкая задержка',
  settings_lowLatencyHint: 'Перезапустите стримы для применения',
  settings_hardwareAccel:     'Аппаратное ускорение',
  settings_hardwareAccelHint: 'Требует перезапуска.',
  settings_restartRequired:   'Для применения требуется перезапуск.',
  settings_restartNow:        'Перезапустить',
  settings_on: 'Вкл',
  settings_onRestart: 'При перезапуске',
  settings_savePause: 'Запоминать паузы',
  settings_saveQuality: 'Запоминать качество',
  settings_presets: 'Списки',
  settings_noPresets: 'Нет сохранённых списков',
  settings_loadConfirm: 'Загрузить "{name}"?',
  settings_load: 'Загрузить',
  settings_presetNamePlaceholder: 'Название списка...',
  settings_save: 'Сохранить',
  settings_import: 'Импорт',
  settings_account: 'Аккаунт Twitch',
  settings_logout: 'Выйти',
  settings_connectTwitch: 'Подключить Twitch',
  settings_connectTwitchDesc: 'Включает: список подписок, информацию о стримах и подсказки каналов.',
  settings_deviceCodePrompt: 'Введите этот код на странице активации Twitch:',
  settings_deviceCodeOpen: 'Открыть twitch.tv/activate',
  settings_deviceCodeWaiting: 'Ожидание подтверждения…',
  settings_deviceCodeCancel: 'Отмена',
  settings_deviceCodeCopy: 'Скопировать код',
  settings_deviceCodeCopyLink: 'Скопировать ссылку',
  settings_copied: 'Скопировано',
  settings_loginFailed: 'Вход не удался или код истёк. Попробуйте снова.',
  settings_addPresets: 'Добавить список',

  // ImportPresetModal
  modal_title: 'Добавить стримы',
  modal_presetName: 'Название списка',
  modal_presetNamePlaceholder: 'Мой список…',
  modal_streamsLabel: 'Стримы - по одному на строку (имя канала или ссылка на Twitch)',
  modal_noStreams: 'Стримы не введены',
  modal_streamCountOne: '1 стрим',
  modal_streamCountMany: '{n} стримов',
  modal_tooMany: '- макс. {max}',
  modal_trimExtra: 'Удалить лишние слоты',
  modal_trimExtraHint: 'Если слотов больше, чем импортируемых стримов, уменьшить их до совпадения',
  modal_cancel: 'Отмена',
  modal_importLoad: 'Импортировать и загрузить',
  modal_errorName: 'Требуется название пресета',
  modal_errorMin: 'Добавьте хотя бы 1 стрим',
  modal_errorMax: 'Максимум {max} стримов',

  // QualityPicker
  quality_best: 'Макс',
  quality_worst: 'Мин',

  // StreamInfo overlay
  info_viewers: '{count} зрителей',
  info_live: 'Онлайн {duration}',
  info_loading: 'Загрузка…',
  info_unavailable: 'Информация недоступна',
  info_statsTitle: 'Статистика стрима',

  // Playback stats overlay
  stats_title: 'Статистика воспроизведения',
  stats_buffer: 'Буфер: {n}с',
  stats_bandwidth: 'Скорость: {n} кбит/с',

  // TopBar notifications
  topbar_streamlinkMissing: 'Streamlink не найден — стримы не будут воспроизводиться',
  topbar_streamlinkChecking: 'Проверка установки streamlink…',
  topbar_streamlinkDownloading: 'Загрузка streamlink… {progress}%',
  topbar_streamlinkExtracting: 'Распаковка streamlink… {progress}%',
  topbar_appUpdate: 'Доступно обновление приложения: v{version}',
  topbar_streamlinkUpdate: 'Доступно обновление streamlink: v{version}',
  topbar_streamlinkUpdating: 'обновление… {progress}%',
  topbar_streamlinkUpdated: 'обновлён',
  topbar_restartToInstall: 'Перезапустить приложение и установить v{version}',
  topbar_restartToUpdate: 'Перезапустить и обновить',
  topbar_appDownloading: 'загрузка v{version}… {progress}%',
  topbar_alwaysOnTop: 'Поверх окон',
  topbar_live: '{n} в эфире',
  topbar_paused: '{n} на паузе',

};
