/**
 * Specs that need a working Room: they run against the build whose transport is an in-browser stub, in every config. A spec that
 * joins a phone and is missing here would signal over public relays (checked by src/mockTransportSpecs.test.ts).
 */
export const MOCK_TRANSPORT_SPECS: readonly string[] = [
  'auto-end', 'buzzer', 'buzzer-clock', 'answer-lock', 'live-game', 'join-edge', 'host-takeover', 'player-flow',
  'question-types', 'host-flow', 'invite-panel', 'demo-quizzes', 'free-answers', 'many-players', 'translations-play',
  'room-options', 'host-keyboard', 'host-tv', 'host-podium-edge', 'host-reveal', 'host-tv-media', 'player-edge', 'player-resume',
  'edge-flow', 'chaos-game', 'youtube-controls', 'youtube-practice', 'youtube-clip-modes', 'youtube-ad-cover', 'youtube-cut',
  'soundcloud', 'clip-answer-from-start', 'storage-blocked', 'toast-host-position', 'host-team-reveal-tv',
  'practice-answer-size', 'media-preload-toast', 'host-media-layout', 'host-cinema-actions', 'host-fit', 'host-fit-narrow',
  'host-floor-fit', 'countdown-haptics', 'reveal-image', 'reveal-image-host', 'image-crop-parity', 'back-button',
  'team-names-i18n', 'round-result', 'double-click', 'round-momentum', 'question-pause', 'get-ready', 'rematch', 'reactions',
  'host-lives-roster', 'practice-media-slot', 'host-buttons', 'host-buttons-game', 'game-flow', 'long-names', 'corrections',
  'phone-layout', 'lobby-controls', 'host-recovery', 'player-extras', 'clip-controls', 'rule-controls', 'host-crowd-ranking',
  'team-screens-fit', 'multi-answer', 'projector-fit', 'forced-colors', 'large-text', 'keyboard-focus', 'cinema-picture',
  'first-steps', 'host-result-fit', 'host-short-screen', 'host-window', 'qr-scan',
];
