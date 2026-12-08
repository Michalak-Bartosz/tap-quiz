import { type TranslationKey } from '../i18n';
import { type QuizColorId, type QuizIconId } from '../domain';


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
export const HOST_SESSION_KEY = 'tapquiz_host_session_v1';
export const SETTINGS_KEY = 'tapquiz_settings_v1';
export const QUIZ_ICON_LABELS: Record<QuizIconId, TranslationKey> = {
  koala: 'iconKoala',
  beaver: 'iconBeaver',
  sparkle: 'iconSparkle',
  book: 'iconBook',
  music: 'iconMusic',
  leaf: 'iconLeaf',
  globe: 'iconGlobe',
  trophy: 'iconTrophy',
};
export const QUIZ_COLOR_LABELS: Record<QuizColorId, TranslationKey> = {
  teal: 'colorTeal',
  coral: 'colorCoral',
  blue: 'colorBlue',
  violet: 'colorViolet',
  amber: 'colorAmber',
  rose: 'colorRose',
};


export const PRESENCE_POLL_MS = 3_000;
export const PRESENCE_TIMEOUT_MS = 7_000;

// Each Player adds peer-to-peer connections (the Trystero Room is a mesh), so cap the Room size.
export const MAX_PLAYERS_PER_ROOM = 60;
