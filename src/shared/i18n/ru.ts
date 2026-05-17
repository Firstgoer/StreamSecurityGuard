import type { Translations } from './index';

export const ru: Translations = {
  // AddStreamPanel
  addStream_title: 'Добавить стрим',
  addStream_placeholder: 'Название канала...',
  addStream_button: 'Добавить',
  addStream_followingLive: 'Подписки (в эфире)',
  addStream_followingOffline: 'Подписки (не в эфире)',

  // StreamSlot
  slot_offline: 'офлайн',

  // EditMode
  edit_title: 'Редактировать стримы',
  edit_slots: '{n} слотов',
  edit_slotLabel: 'Слот {n}',
  edit_activeStatus: '{active} активных / {total} настроено',

  // HelpOverlay — keyboard descriptions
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
  help_keyD: 'Снять выбор главного — равная сетка',

  // HelpOverlay — mouse actions
  help_mouseClickSecondary: 'Клик по второстепенному',
  help_mouseDblMain: 'Двойной клик по главному',
  help_mouseRightHold: 'Удерживать ПКМ на второстепенном',
  help_mouseMidClick: 'Средняя кнопка мыши',
  help_mouseRightMain: 'ПКМ по главному',
  help_mouseHoverMain: 'Наведение на главный',
  help_mouseHoverSecondary: 'Наведение на второстепенный',

  // HelpOverlay — mouse descriptions
  help_mouseClickSecondaryDesc: 'Сделать главным',
  help_mouseDblMainDesc: 'Снять выбор — равная сетка',
  help_mouseRightHoldDesc: 'Увеличить для просмотра (отпустить для закрытия)',
  help_mouseHoverMainDesc: 'Показать: Сетка, Звук, Чат, Пауза, Обновить, Качество',
  help_mouseHoverSecondaryDesc: 'Показать: Звук, Пауза, Обновить, Качество',

  // HelpOverlay — mode-dependent
  help_muteMulti: 'Выкл./вкл. звук',
  help_muteSingle: 'Выбрать источник звука',

  // SettingsPanel
  settings_title: 'Настройки',
  settings_language: 'Язык',
  settings_streams: 'Стримы',
  settings_editStreams: 'Редактировать стримы',
  settings_defaultQuality: 'Качество по умолчанию',
  settings_streamQualityMemory: 'Память качества стримов',
  settings_saved: '{n} сохранено',
  settings_clearAll: 'Очистить всё',
  settings_audioMode: 'Режим звука',
  settings_audioMulti: 'Мультиисточник',
  settings_audioSingle: 'Один источник',
  settings_lowLatency: 'Режим низкой задержки',
  settings_lowLatencyHint: 'Перезапустите стримы для применения',
  settings_on: 'Вкл',
  settings_off: 'Выкл',
  settings_savePause: 'Запоминать паузы при перезапуске',
  settings_saveQuality: 'Запоминать качество при перезапуске',
  settings_presets: 'Пресеты',
  settings_noPresets: 'Нет сохранённых пресетов',
  settings_loadConfirm: 'Загрузить "{name}"?',
  settings_load: 'Загрузить',
  settings_presetNamePlaceholder: 'Название пресета...',
  settings_save: 'Сохранить',
  settings_import: 'Импорт',
  settings_account: 'Аккаунт',
  settings_logout: 'Выйти',
  settings_connectTwitch: 'Подключить Twitch',

  // ImportPresetModal
  modal_title: 'Импорт пресета',
  modal_presetName: 'Название пресета',
  modal_presetNamePlaceholder: 'Мой пресет…',
  modal_streamsLabel: 'Стримы — по одному на строку (имя канала или ссылка на Twitch)',
  modal_noStreams: 'Стримы не введены',
  modal_streamCountOne: '1 стрим',
  modal_streamCountMany: '{n} стримов',
  modal_tooMany: '— макс. {max}',
  modal_trimExtra: 'Удалить лишние слоты',
  modal_trimExtraHint: 'Если слотов больше, чем импортируемых стримов, уменьшить их до совпадения',
  modal_cancel: 'Отмена',
  modal_importLoad: 'Импортировать и загрузить',
  modal_errorName: 'Требуется название пресета',
  modal_errorMin: 'Добавьте хотя бы 1 стрим',
  modal_errorMax: 'Максимум {max} стримов',

  // QualityPicker
  quality_best: 'Лучшее',
  quality_worst: 'Худшее',
};
