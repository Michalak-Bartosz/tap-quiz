

export const OPTION_ICONS = ['shapeTriangle', 'shapeDiamond', 'shapeCircle', 'shapeSquare'] as const;
export const OPTION_CLASSES = ['option-a', 'option-b', 'option-c', 'option-d'];
export const TEAM_PALETTE = [
  { name: 'Jade', color: '#16705e' },
  { name: 'Coral', color: '#c84b34' },
  { name: 'Cobalt', color: '#3567c8' },
  { name: 'Gold', color: '#946000' },
  { name: 'Orchid', color: '#7851a9' },
  { name: 'Fern', color: '#4c7f3b' },
];
export const PLAYER_SESSION_KEY = 'tapquiz_player_session_v1';
/** Per-room copy of the Player session in localStorage, so a closed tab or an in-app browser can come back. */
export const PLAYER_SESSION_LOCAL_PREFIX = 'tapquiz_player_session_v2:';
export const PLAYER_SESSION_TTL_MS = 12 * 60 * 60 * 1000;
export const LAST_NICKNAME_KEY = 'tapquiz_last_nickname_v1';
export const HOST_SESSION_KEY = 'tapquiz_host_session_v1';
export const SETTINGS_KEY = 'tapquiz_settings_v1';

export const PRESENCE_POLL_MS = 3_000;
export const PRESENCE_TIMEOUT_MS = 7_000;

export const ROOM_OPTIONS_KEY = 'tapquiz_room_options_v1';
