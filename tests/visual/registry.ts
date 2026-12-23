/**
 * The one list of every screen and state of the app. Each entry is walked by the suite (layout, accessibility, gallery) and
 * names the components it puts on screen; `src/visualCoverage.test.ts` fails when a component, app screen, question kind or
 * dialog is missing from it. Pure data: it is imported by both Vitest and Playwright.
 */
import type { Screen } from '../../src/app/types';
import type { QuestionKind } from '../../src/domain';

export type WalkName = 'library' | 'editor' | 'entry' | 'practice' | 'room' | 'recovery' | 'kinds' | 'teams' | 'buzzer' | 'turns' | 'media' | 'buttons';

export type State = {
  walk: WalkName;
  /** Gallery caption, Polish: the gallery is what people read before a release. */
  title: string;
  /** Proof that the state is really on screen. */
  ready: string;
  /** Which device shows it: the Host display is also checked on a TV. */
  who: 'host' | 'player' | 'any';
  /** Components (paths under src/, without the extension) this state puts on screen. */
  shows: string[];
  /** A Host display that must fit a TV without scrolling. */
  tv?: boolean;
  /** Elements that must be reachable without scrolling: on a phone held sideways, or on every phone. */
  reach?: { selector: string; on: 'landscape' | 'phone'; minHeight?: number };
  /** More window sizes of a touch device to look at. */
  extra?: Array<{ width: number; height: number }>;
  /** Content that must keep clear of a TV's edges, which many sets cut off. */
  safeArea?: boolean;
  /** A menu, tooltip or countdown that a resize would close or that is over in seconds: checked at one size only. */
  transient?: boolean;
  /** An open popup portalled to <body> sits outside every landmark by design. */
  popup?: boolean;
};

export const STATES = {
  // Library, AI sheet, 404
  'library': { walk: 'library', title: 'Biblioteka', ready: '.library-page .quiz-grid', who: 'any', shows: ['App', 'screens/LibraryScreen', 'components/LanguageToggle', 'components/QuizArtworkIcon', 'ui/Icon', 'ui/notify/NotifyProvider', 'ui/notify/ToastViewport'] },
  'library-add-menu': { walk: 'library', title: 'Biblioteka: menu dodawania', ready: '[role="menu"]', who: 'any', shows: ['ui/ActionMenu'], transient: true, popup: true },
  'library-card-menu': { walk: 'library', title: 'Biblioteka: menu quizu', ready: '[role="menu"]', who: 'any', shows: ['ui/ActionMenu'], transient: true, popup: true },
  'library-delete': { walk: 'library', title: 'Biblioteka: potwierdzenie usunięcia', ready: '[role="alertdialog"]', who: 'any', shows: ['ui/notify/ConfirmDialog', 'ui/notify/Modal'] },
  'ai-build': { walk: 'library', title: 'Generator AI: budowanie polecenia', ready: '.ai-sheet .ai-builder', who: 'any', shows: ['editor/ai/AiSheet', 'editor/ai/PromptBuilder'] },
  'ai-paste': { walk: 'library', title: 'Generator AI: wklejanie odpowiedzi', ready: '.ai-sheet textarea', who: 'any', shows: ['editor/ai/AiSheet', 'editor/ai/PasteStep'] },
  'not-found': { walk: 'library', title: 'Strona 404', ready: '.not-found', who: 'any', shows: [] },
  'chunk-error': { walk: 'library', title: 'Błąd wczytania ekranu', ready: '.chunk-error', who: 'any', shows: ['chunks/ChunkErrorBoundary'] },

  // Editor
  'editor-new': { walk: 'editor', title: 'Edytor: nowy quiz z szablonami', ready: '.editor-studio .template-strip', who: 'any', shows: ['screens/EditorScreen', 'editor/TemplateStrip', 'editor/QuestionForm', 'editor/AnswerEditor', 'editor/LanguageBar', 'ui/BackLink', 'ui/RequiredMark', 'ui/InfoTip'] },
  'editor-choice': { walk: 'editor', title: 'Edytor: jedna odpowiedź', ready: '.question-editor .editor-option', who: 'any', shows: ['editor/AnswerEditor', 'editor/DeliveryPanel', 'editor/NumberInput', 'editor/TipField'] },
  'editor-multi': { walk: 'editor', title: 'Edytor: kilka poprawnych', ready: '.question-editor', who: 'any', shows: ['editor/AnswerEditor'] },
  'editor-true-false': { walk: 'editor', title: 'Edytor: prawda / fałsz', ready: '.tf-choice', who: 'any', shows: ['editor/QuestionForm'] },
  'editor-ordering': { walk: 'editor', title: 'Edytor: ułóż w kolejności', ready: '.order-row', who: 'any', shows: ['editor/QuestionForm'] },
  'editor-slider': { walk: 'editor', title: 'Edytor: suwak', ready: '.question-editor', who: 'any', shows: ['editor/QuestionForm'] },
  'editor-text': { walk: 'editor', title: 'Edytor: wpisywana odpowiedź', ready: '.question-editor', who: 'any', shows: ['editor/QuestionForm'] },
  'editor-oral': { walk: 'editor', title: 'Edytor: odpowiedź ustna', ready: '.question-editor', who: 'any', shows: ['editor/QuestionForm'] },
  'editor-media': { walk: 'editor', title: 'Edytor: obraz w pytaniu', ready: '.image-preview-wrap', who: 'any', shows: ['editor/MediaPanel'] },
  'editor-crop': { walk: 'editor', title: 'Edytor: kadrowanie obrazu', ready: '.crop-viewport img', who: 'any', shows: ['editor/ImageCropper'] },
  'editor-preview': { walk: 'editor', title: 'Edytor: podgląd pytania', ready: '.studio-preview', who: 'any', shows: ['editor/QuestionPreview', 'components/AnswerOption', 'media/ImageStage'] },
  'editor-list': { walk: 'editor', title: 'Edytor: lista pytań', ready: '.studio-sidebar', who: 'any', shows: ['editor/QuestionSidebar'] },
  'editor-details': { walk: 'editor', title: 'Edytor: szczegóły quizu', ready: '.appearance-picker, .studio-main', who: 'any', shows: ['editor/DetailsForm', 'components/QuizAppearancePicker', 'components/rules/RulePresets', 'ui/Select'] },
  'editor-translation': { walk: 'editor', title: 'Edytor: tłumaczenie', ready: '.language-status', who: 'any', shows: ['editor/TranslationForm', 'editor/LanguageBar'] },
  'editor-issues': { walk: 'editor', title: 'Edytor: błędy przy zapisie', ready: '.issue-summary', who: 'any', shows: ['editor/IssueSummary'] },
  'editor-shortcuts': { walk: 'editor', title: 'Edytor: skróty klawiszowe', ready: '.shortcuts-dialog', who: 'any', shows: ['editor/ShortcutsDialog'] },
  'editor-discard': { walk: 'editor', title: 'Edytor: porzucenie zmian', ready: '[role="alertdialog"]', who: 'any', shows: ['ui/notify/ConfirmDialog'] },
  'editor-draft': { walk: 'editor', title: 'Edytor: przywracanie szkicu', ready: '[role="alertdialog"]', who: 'any', shows: ['ui/notify/ConfirmDialog'] },

  // Joining
  'join': { walk: 'entry', title: 'Dołączanie z zaproszenia', ready: '.join-page .invite-link-note', who: 'player', shows: ['screens/JoinScreen'] },
  'join-code': { walk: 'entry', title: 'Dołączanie kodem', ready: '.join-page .join-card', who: 'player', shows: ['screens/JoinScreen'] },
  'join-error': { walk: 'entry', title: 'Dołączanie: brak Hosta', ready: '.connection-help', who: 'player', shows: ['components/ConnectionHelp'] },

  // Practice
  'practice-setup': { walk: 'practice', title: 'Ćwiczenie: ustawienia', ready: '.practice-options', who: 'player', shows: ['practice/PracticeScreen', 'practice/PracticeOptionsView', 'components/rules/RuleFields', 'ui/CheckRow', 'ui/RadioCards'] },
  'practice-question': { walk: 'practice', title: 'Ćwiczenie: pytanie', ready: '.answer-option', who: 'player', shows: ['practice/PracticeScreen', 'components/AnswerOption', 'components/CountdownRing'] },
  'practice-feedback': { walk: 'practice', title: 'Ćwiczenie: po odpowiedzi', ready: '.practice-feedback', who: 'player', shows: ['practice/PracticeScreen', 'components/CorrectAnswer'] },
  'practice-exit': { walk: 'practice', title: 'Ćwiczenie: potwierdzenie wyjścia', ready: '[role="alertdialog"]', who: 'player', shows: ['ui/notify/ConfirmDialog'] },
  'practice-result': { walk: 'practice', title: 'Ćwiczenie: wynik', ready: '.practice-summary', who: 'player', shows: ['practice/PracticeScreen', 'components/VerdictList'] },

  // A game: Host display and two phones
  'setup': { walk: 'room', title: 'Host: ustawienia pokoju', ready: '.setup-page .setup-options', who: 'host', shows: ['screens/SetupScreen', 'components/rules/RulesPanel', 'ui/RadioCards', 'ui/Select'] },
  'setup-advanced': { walk: 'room', title: 'Host: opcje zaawansowane', ready: 'details.room-advanced[open]', who: 'host', shows: ['components/rules/RulesPanel', 'components/rules/RuleFields', 'components/rules/RulePresets', 'ui/CheckRow'] },
  'host-lobby-empty': { walk: 'room', title: 'Host: pusta poczekalnia', ready: '.invite-panel', who: 'host', shows: ['screens/HostRoomScreen', 'ui/Skeleton'], tv: true },
  'host-lobby': { walk: 'room', title: 'Host: poczekalnia z graczami', ready: '.roster-player', who: 'host', shows: ['screens/HostRoomScreen', 'components/RosterButton', 'components/ReactionLayer'], tv: true },
  'player-lobby': { walk: 'room', title: 'Gracz: poczekalnia', ready: '.player-waiting', who: 'player', shows: ['screens/PlayerLobbyScreen', 'components/ReactionBar', 'components/LeaveRoomButton'] },
  'host-countdown': { walk: 'room', title: 'Host: odliczanie', ready: '.get-ready', who: 'host', shows: ['components/GetReady'], transient: true },
  'player-countdown': { walk: 'room', title: 'Gracz: odliczanie', ready: '.get-ready', who: 'player', shows: ['components/GetReady'], transient: true },
  'host-question': { walk: 'room', title: 'Host: pytanie', ready: '.host-stage .answer-option', who: 'host', shows: ['components/HostQuestionPanel', 'components/AnswerOption', 'components/CountdownRing'], tv: true },
  'player-answering': { walk: 'room', title: 'Gracz: odpowiadanie', ready: '.answering-page .answer-option', who: 'player', shows: ['screens/AnsweringScreen', 'components/PlayerTopline', 'components/AnswerOption'], reach: { selector: '.answering-page .answer-option', on: 'landscape' } },
  'player-answered': { walk: 'room', title: 'Gracz: odpowiedź wysłana', ready: '.answer-option.is-selected', who: 'player', shows: ['screens/AnsweringScreen'] },
  'host-paused': { walk: 'room', title: 'Host: pauza', ready: '.host-stage', who: 'host', shows: ['components/HostQuestionPanel'], tv: true },
  'player-paused': { walk: 'room', title: 'Gracz: pauza', ready: '.answering-page', who: 'player', shows: ['screens/AnsweringScreen'] },
  'host-results': { walk: 'room', title: 'Host: wynik pytania', ready: '.answer-distribution', who: 'host', shows: ['components/HostQuestionPanel', 'components/CorrectAnswer', 'components/RankMove'], tv: true },
  'player-result': { walk: 'room', title: 'Gracz: wynik pytania', ready: '.result-page', who: 'player', shows: ['screens/PlayerResultScreen'] },
  'host-corrections': { walk: 'room', title: 'Host: poprawianie wyniku', ready: '.manual-points', who: 'host', shows: ['components/RoundCorrections', 'components/VerdictList', 'ui/notify/Modal'] },
  'host-close-confirm': { walk: 'room', title: 'Host: zamykanie pokoju', ready: '[role="alertdialog"]', who: 'host', shows: ['ui/notify/ConfirmDialog'] },
  'host-podium': { walk: 'room', title: 'Host: podium', ready: '.podium-card', who: 'host', shows: ['screens/HostPodiumScreen', 'components/Podium', 'components/Confetti', 'components/SharePodiumButton'] },
  'host-statistics': { walk: 'room', title: 'Host: statystyki', ready: '.quiz-stats-card', who: 'host', shows: ['components/QuizStats', 'components/ResultsExport', 'components/PlayerStatsSection'] },
  'player-podium': { walk: 'room', title: 'Gracz: podium', ready: '.player-podium', who: 'player', shows: ['screens/PlayerPodiumScreen'] },

  // Approval, removal, reconnecting and coming back
  'player-awaiting': { walk: 'recovery', title: 'Gracz: czeka na akceptację', ready: '.spinner', who: 'player', shows: ['screens/JoinScreen'] },
  'host-join-request': { walk: 'recovery', title: 'Host: prośba o dołączenie', ready: '.invite-panel', who: 'host', shows: ['components/PendingJoins'] },
  'player-removed': { walk: 'recovery', title: 'Gracz: usunięty z pokoju', ready: '.join-page [role="alert"]', who: 'player', shows: ['screens/JoinScreen'] },
  'player-offline': { walk: 'recovery', title: 'Gracz: utracone połączenie w poczekalni', ready: '.connection-recovery', who: 'player', shows: ['screens/PlayerLobbyScreen'] },
  'player-offline-game': { walk: 'recovery', title: 'Gracz: utracone połączenie w grze', ready: '.toast-item', who: 'player', shows: ['components/PlayerConnectionBanner'] },
  'player-room-closed': { walk: 'recovery', title: 'Gracz: pokój zamknięty', ready: '.join-page [role="alert"]', who: 'player', shows: ['screens/JoinScreen'] },
  'library-saved-room': { walk: 'recovery', title: 'Biblioteka: przerwany pokój Hosta', ready: '.resume-banner', who: 'host', shows: ['components/SavedRoomBanner'] },
  'setup-saved-room': { walk: 'recovery', title: 'Host: powrót do pokoju', ready: '.setup-saved-room', who: 'host', shows: ['screens/SetupScreen', 'components/SavedRoomBanner'] },
  'library-resume': { walk: 'recovery', title: 'Biblioteka: powrót do gry', ready: '.player-resume-card', who: 'player', shows: ['components/PlayerResumeCard'] },

  // Every other question kind
  'host-true-false': { walk: 'kinds', title: 'Host: prawda / fałsz', ready: '.host-stage .answer-option', who: 'host', shows: ['components/HostQuestionPanel'], tv: true },
  'player-true-false': { walk: 'kinds', title: 'Gracz: prawda / fałsz', ready: '.is-true-false .answer-option', who: 'player', shows: ['screens/AnsweringScreen'] },
  'host-true-false-results': { walk: 'kinds', title: 'Host: wynik prawda / fałsz', ready: '.answer-distribution', who: 'host', shows: ['components/HostQuestionPanel'], tv: true },
  'host-multi': { walk: 'kinds', title: 'Host: kilka poprawnych', ready: '.host-stage .answer-option', who: 'host', shows: ['components/HostQuestionPanel'], tv: true },
  'player-multi': { walk: 'kinds', title: 'Gracz: kilka poprawnych', ready: '.multi-answer', who: 'player', shows: ['components/MultiAnswer'] },
  'host-multi-results': { walk: 'kinds', title: 'Host: wynik kilku poprawnych', ready: '.host-stage', who: 'host', shows: ['components/CorrectAnswer'], tv: true },
  'player-multi-result': { walk: 'kinds', title: 'Gracz: wynik kilku poprawnych', ready: '.result-page', who: 'player', shows: ['screens/PlayerResultScreen'] },
  'host-ordering': { walk: 'kinds', title: 'Host: ułóż w kolejności', ready: '.host-stage', who: 'host', shows: ['components/HostQuestionPanel'], tv: true },
  'player-ordering': { walk: 'kinds', title: 'Gracz: ułóż w kolejności', ready: '.order-answer', who: 'player', shows: ['components/OrderingAnswer'] },
  'host-ordering-results': { walk: 'kinds', title: 'Host: wynik kolejności', ready: '.host-stage', who: 'host', shows: ['components/CorrectAnswer'], tv: true },
  'player-ordering-result': { walk: 'kinds', title: 'Gracz: wynik kolejności', ready: '.result-page', who: 'player', shows: ['screens/PlayerResultScreen'] },
  'host-slider': { walk: 'kinds', title: 'Host: suwak', ready: '.host-stage', who: 'host', shows: ['components/HostQuestionPanel'], tv: true },
  'player-slider': { walk: 'kinds', title: 'Gracz: suwak', ready: '.slider-input', who: 'player', shows: ['components/FreeAnswerInputs'] },
  'host-slider-results': { walk: 'kinds', title: 'Host: wynik suwaka z „Blisko”', ready: '.answer-distribution', who: 'host', shows: ['components/HostQuestionPanel'], tv: true },
  'player-slider-result': { walk: 'kinds', title: 'Gracz: „Blisko”', ready: '.result-page', who: 'player', shows: ['screens/PlayerResultScreen'] },
  'host-text': { walk: 'kinds', title: 'Host: wpisywana odpowiedź', ready: '.host-stage', who: 'host', shows: ['components/HostQuestionPanel'], tv: true },
  'player-text': { walk: 'kinds', title: 'Gracz: wpisywana odpowiedź', ready: '.text-answer-input', who: 'player', shows: ['components/FreeAnswerInputs'] },
  'host-text-results': { walk: 'kinds', title: 'Host: wynik wpisywanej', ready: '.host-stage', who: 'host', shows: ['components/CorrectAnswer'], tv: true },

  // Team mode
  'setup-teams': { walk: 'teams', title: 'Host: ustawienia drużyn', ready: '.setup-options', who: 'host', shows: ['screens/SetupScreen'] },
  'join-team': { walk: 'teams', title: 'Gracz: wybór drużyny', ready: '[role="listbox"]', who: 'player', shows: ['components/TeamSelector', 'ui/Select'], transient: true, popup: true },
  'host-team-lobby': { walk: 'teams', title: 'Host: poczekalnia drużyn', ready: '.roster-player', who: 'host', shows: ['components/TeamLobby', 'components/TeamMark'], tv: true },
  'player-team-lobby': { walk: 'teams', title: 'Gracz: poczekalnia w drużynie', ready: '.player-team-change', who: 'player', shows: ['screens/PlayerLobbyScreen', 'components/TeamSelector'] },
  'host-team-results': { walk: 'teams', title: 'Host: wynik drużyn', ready: '.team-standings', who: 'host', shows: ['components/HostQuestionPanel', 'components/TeamMark'], tv: true },
  'player-team-result': { walk: 'teams', title: 'Gracz: wynik w drużynie', ready: '.result-page', who: 'player', shows: ['screens/PlayerResultScreen'] },
  'host-team-podium': { walk: 'teams', title: 'Host: podium drużyn', ready: '.podium-card', who: 'host', shows: ['components/Podium'] },

  // Buzzer, judge and auction
  'host-judge-invite': { walk: 'buzzer', title: 'Host: zaproszenie Oceniającego', ready: '.invite-panel', who: 'host', shows: ['components/JudgeInvite'] },
  'judge-idle': { walk: 'buzzer', title: 'Oceniający: czeka', ready: '.judge-page[data-status="live"]', who: 'player', shows: ['judge/JudgeApp'] },
  'host-buzzer': { walk: 'buzzer', title: 'Host: buzzer otwarty', ready: '.buzzer-waiting', who: 'host', shows: ['components/BuzzerHostPanel'], tv: true },
  'player-buzzer': { walk: 'buzzer', title: 'Gracz: buzzer', ready: '.buzzer-button', who: 'player', shows: ['components/BuzzerAnswering'], reach: { selector: '.buzzer-button', on: 'phone', minHeight: 112 }, extra: [{ width: 360, height: 640 }, { width: 375, height: 560 }, { width: 430, height: 932 }] },
  'host-buzzer-floor': { walk: 'buzzer', title: 'Host: ktoś ma głos', ready: '.buzzer-holder', who: 'host', shows: ['components/BuzzerHostPanel', 'components/AnswerClock'], tv: true },
  'player-buzzer-turn': { walk: 'buzzer', title: 'Gracz: twoja kolej', ready: '.buzzer-status', who: 'player', shows: ['components/BuzzerAnswering', 'components/AnswerClock'] },
  'judge-verdicts': { walk: 'buzzer', title: 'Oceniający: werdykt', ready: '.judge-verdicts', who: 'player', shows: ['judge/JudgeApp', 'components/AnswerClock'] },
  'judge-fixes': { walk: 'buzzer', title: 'Oceniający: poprawki', ready: '.judge-fixes', who: 'player', shows: ['components/VerdictList'] },
  'player-buzzer-out': { walk: 'buzzer', title: 'Gracz: po błędnej odpowiedzi', ready: '.buzzer-status', who: 'player', shows: ['components/BuzzerAnswering'] },
  'host-buzzer-summary': { walk: 'buzzer', title: 'Host: wynik rundy buzzera', ready: '.buzzer-summary', who: 'host', shows: ['components/BuzzerHostPanel'], tv: true },
  'host-auction': { walk: 'buzzer', title: 'Host: licytacja', ready: '.host-stage', who: 'host', shows: ['components/BidPanel', 'components/HostQuestionPanel'], tv: true },
  'player-auction': { walk: 'buzzer', title: 'Gracz: licytacja', ready: '.bid-panel', who: 'player', shows: ['components/BidPanel'] },

  // One Player at a time, lives, watching
  'host-single': { walk: 'turns', title: 'Host: odpowiada jedna osoba', ready: '.single-target', who: 'host', shows: ['components/SingleHostBanner', 'components/Lives'], tv: true },
  'player-watching': { walk: 'turns', title: 'Gracz: ogląda cudzą turę', ready: '.watching-card', who: 'player', shows: ['screens/WatchingScreen', 'components/Lives'] },
  'player-out-of-lives': { walk: 'turns', title: 'Gracz: bez żyć', ready: '.result-page .lives', who: 'player', shows: ['screens/PlayerResultScreen', 'components/Lives'] },

  // Pictures and clips
  'host-picture': { walk: 'media', title: 'Host: pytanie z obrazem', ready: '.host-stage img', who: 'host', shows: ['media/ImageStage', 'media/useCinemaMode'], tv: true, safeArea: true },
  'player-picture': { walk: 'media', title: 'Gracz: pytanie z obrazem', ready: '.answering-page', who: 'player', shows: ['screens/AnsweringScreen'] },
  'host-picture-results': { walk: 'media', title: 'Host: odsłonięcie obrazu', ready: '.host-summary-body', who: 'host', shows: ['components/RevealImage'], tv: true },
  'practice-picture': { walk: 'media', title: 'Ćwiczenie: pytanie z obrazem', ready: '.practice-play', who: 'player', shows: ['practice/PracticeScreen', 'media/ImageStage'], safeArea: true, reach: { selector: '.answer-option', on: 'landscape' } },
  'host-clip': { walk: 'media', title: 'Host: klip YouTube', ready: '.host-stage', who: 'host', shows: ['media/HostMediaPlayer', 'media/MediaClipBar', 'media/YouTubeIdleControls'], tv: true },

  // Physical buttons
  'host-buttons-lobby': { walk: 'buttons', title: 'Host: fizyczne guziki w poczekalni', ready: '.roster-player', who: 'host', shows: ['components/LobbyButtons', 'components/RosterButton'] },
  'host-buttons-floor': { walk: 'buttons', title: 'Host: guzik ma głos', ready: '.buzzer-holder', who: 'host', shows: ['components/BuzzerHostPanel'], tv: true },
} satisfies Record<string, State>;

export type StateId = keyof typeof STATES;

/** Every screen of the app (the `screen` state), with the states that show it. A new screen fails the type check here. */
export const SCREEN_STATES: Record<Screen, StateId[]> = {
  library: ['library'],
  editor: ['editor-new'],
  setup: ['setup'],
  lobby: ['host-lobby'],
  question: ['host-question'],
  summary: ['host-results'],
  podium: ['host-podium'],
  join: ['join'],
  playerLobby: ['player-lobby'],
  answering: ['player-answering'],
  playerResult: ['player-result'],
  playerPodium: ['player-podium'],
  practice: ['practice-question'],
};

/** Every question kind, as the Host and a phone show it. A new kind fails the type check here. */
export const KIND_STATES: Record<QuestionKind, { editor: StateId; host: StateId; player: StateId }> = {
  CHOICE: { editor: 'editor-choice', host: 'host-question', player: 'player-answering' },
  MULTI: { editor: 'editor-multi', host: 'host-multi', player: 'player-multi' },
  TRUE_FALSE: { editor: 'editor-true-false', host: 'host-true-false', player: 'player-true-false' },
  ORDERING: { editor: 'editor-ordering', host: 'host-ordering', player: 'player-ordering' },
  SLIDER: { editor: 'editor-slider', host: 'host-slider', player: 'player-slider' },
  TEXT: { editor: 'editor-text', host: 'host-text', player: 'player-text' },
  ORAL: { editor: 'editor-oral', host: 'host-buzzer', player: 'player-buzzer' },
};

/** Components that never put anything of their own on screen. */
export const NOT_SCREENS: Record<string, string> = {
  main: 'boots the app',
};

/** One entry per dialog a file opens (ConfirmDialog, Modal or its own role="dialog"): the states that show them. */
export const DIALOGS: Record<string, StateId[]> = {
  'screens/LibraryScreen': ['library-delete'],
  'screens/EditorScreen': ['editor-draft', 'editor-discard'],
  'screens/HostRoomScreen': ['host-close-confirm'],
  'practice/PracticeScreen': ['practice-exit'],
  'components/RoundCorrections': ['host-corrections'],
  'editor/ImageCropper': ['editor-crop'],
  'editor/ShortcutsDialog': ['editor-shortcuts'],
  'editor/ai/AiSheet': ['ai-build'],
};
