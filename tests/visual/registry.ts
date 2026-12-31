/**
 * The one list of every screen and state of the app. Each entry is walked by the suite (layout, accessibility, gallery) and
 * names the components it puts on screen; `src/visualCoverage.test.ts` fails when a component, app screen, question kind or
 * dialog is missing from it. Pure data: it is imported by both Vitest and Playwright.
 */
import type { Screen } from '../../src/app/types';
import type { QuestionKind } from '../../src/domain';

export type WalkName = 'library' | 'editor' | 'entry' | 'practice' | 'room' | 'recovery' | 'kinds' | 'teams' | 'buzzer' | 'turns' | 'media' | 'buttons';

export type State = {
  /** The number the gallery shows, so a remark such as "#39" keeps its meaning: a new state takes the next free one. */
  no: number;
  walk: WalkName;
  /** Gallery caption, Polish: the gallery is what people read before a release. */
  title: string;
  /** Proof that the state is really on screen. */
  ready: string;
  /** Which device shows it: the Host display is also checked on a TV. */
  who: 'host' | 'player' | 'any';
  /** Components (paths under src/, without the extension) this state puts on screen. */
  shows: string[];
  /** Short labels that must each stay on one line (skipped where the walk makes every text very long). */
  oneLine?: string;
  /** A Host display that must fit a TV without scrolling. */
  tv?: boolean;
  /** Elements that must be reachable without scrolling: on a phone held sideways, or on every phone. */
  reach?: { selector: string; on: 'landscape' | 'phone'; minHeight?: number };
  /** More window sizes of a touch device to look at. */
  extra?: Array<{ width: number; height: number }>;
  /** Offered only where there is a keyboard: a touch screen never gets to it. */
  keyboard?: true;
  /** Content that must keep clear of a TV's edges, which many sets cut off. */
  safeArea?: boolean;
  /** A menu, tooltip or countdown that a resize would close or that is over in seconds: checked at one size only. */
  transient?: boolean;
  /** An open popup portalled to <body> sits outside every landmark by design. */
  popup?: boolean;
};

/** Numbers of states that no longer exist: never give them to another one. */
export const RETIRED_NUMBERS: number[] = [];

export const STATES = {
  // Library, AI sheet, 404
  'library': { no: 1, walk: 'library', title: 'Biblioteka', ready: '.library-page .quiz-grid', who: 'any', shows: ['App', 'screens/LibraryScreen', 'components/LanguageToggle', 'components/QuizArtworkIcon', 'ui/Icon', 'ui/notify/NotifyProvider', 'ui/notify/ToastViewport'] },
  'library-add-menu': { no: 2, walk: 'library', title: 'Biblioteka: menu dodawania', ready: '[role="menu"]', who: 'any', shows: ['ui/ActionMenu'], transient: true, popup: true },
  'library-card-menu': { no: 3, walk: 'library', title: 'Biblioteka: menu quizu', ready: '[role="menu"]', who: 'any', shows: ['ui/ActionMenu'], transient: true, popup: true },
  'library-delete': { no: 4, walk: 'library', title: 'Biblioteka: potwierdzenie usunięcia', ready: '[role="alertdialog"]', who: 'any', shows: ['ui/notify/ConfirmDialog', 'ui/notify/Modal'] },
  'ai-build': { no: 5, walk: 'library', title: 'Generator AI: budowanie polecenia', ready: '.ai-sheet .ai-builder', who: 'any', shows: ['editor/ai/AiSheet', 'editor/ai/PromptBuilder'] },
  'ai-paste': { no: 6, walk: 'library', title: 'Generator AI: wklejanie odpowiedzi', ready: '.ai-sheet textarea', who: 'any', shows: ['editor/ai/AiSheet', 'editor/ai/PasteStep'] },
  'ai-paste-links': { no: 116, walk: 'library', title: 'Generator AI: sprawdzone linki z odpowiedzi', ready: '.ai-sheet .ai-media-bad', who: 'any', shows: ['editor/ai/PasteStep', 'editor/ai/MediaReport'] },
  'not-found': { no: 7, walk: 'library', title: 'Strona 404', ready: '.not-found', who: 'any', shows: [] },
  'chunk-error': { no: 8, walk: 'library', title: 'Błąd wczytania ekranu', ready: '.chunk-error', who: 'any', shows: ['chunks/ChunkErrorBoundary'] },

  // Editor
  'editor-new': { no: 9, walk: 'editor', title: 'Edytor: nowy quiz z szablonami', ready: '.editor-studio .template-strip', who: 'any', shows: ['screens/EditorScreen', 'editor/TemplateStrip', 'editor/QuestionForm', 'editor/AnswerEditor', 'editor/LanguageBar', 'ui/BackLink', 'ui/RequiredMark', 'ui/InfoTip'] },
  'editor-choice': { no: 10, walk: 'editor', title: 'Edytor: jedna odpowiedź', ready: '.question-editor .editor-option', who: 'any', shows: ['editor/QuestionHeader', 'editor/QuestionPager', 'editor/AnswerEditor', 'editor/DeliveryPanel', 'editor/NumberInput', 'editor/TipField'] },
  'editor-multi': { no: 11, walk: 'editor', title: 'Edytor: kilka poprawnych', ready: '.question-editor', who: 'any', shows: ['editor/AnswerEditor'] },
  'editor-true-false': { no: 12, walk: 'editor', title: 'Edytor: prawda / fałsz', ready: '.tf-choice', who: 'any', shows: ['editor/QuestionForm'] },
  'editor-ordering': { no: 13, walk: 'editor', title: 'Edytor: ułóż w kolejności', ready: '.order-row', who: 'any', shows: ['editor/QuestionForm'] },
  'editor-slider': { no: 14, walk: 'editor', title: 'Edytor: suwak', ready: '.question-editor', who: 'any', shows: ['editor/QuestionForm'] },
  'editor-text': { no: 15, walk: 'editor', title: 'Edytor: wpisywana odpowiedź', ready: '.question-editor', who: 'any', shows: ['editor/QuestionForm'] },
  'editor-oral': { no: 16, walk: 'editor', title: 'Edytor: odpowiedź ustna', ready: '.question-editor', who: 'any', shows: ['editor/QuestionForm'] },
  'editor-media': { no: 17, walk: 'editor', title: 'Edytor: obraz w pytaniu', ready: '.image-preview-wrap', who: 'any', shows: ['editor/MediaPanel', 'editor/ImageCard', 'editor/ClipCard'] },
  'editor-clip': { no: 110, walk: 'editor', title: 'Edytor: przycinanie nagrania', ready: '.clip-trimmer-actions', who: 'any', shows: ['editor/ClipCard', 'editor/ClipTrimmer', 'editor/ClipSlider'] },
  'editor-link': { no: 120, walk: 'editor', title: 'Edytor: nagranie z linku', ready: '.clip-source', who: 'any', shows: ['editor/ClipCard', 'editor/ClipTrimmer'] },
  'editor-link-refused': { no: 121, walk: 'editor', title: 'Edytor: link, którego nie da się odtworzyć', ready: '.media-card .form-error', who: 'any', shows: ['editor/ClipCard'] },
  'editor-crop': { no: 18, walk: 'editor', title: 'Edytor: kadrowanie obrazu', ready: '.crop-viewport img', who: 'any', shows: ['editor/ImageCropper'] },
  'editor-preview': { no: 19, walk: 'editor', title: 'Edytor: podgląd pytania', ready: '.studio-preview', who: 'any', shows: ['editor/QuestionPreview', 'components/AnswerOption', 'media/ImageStage'] },
  'editor-list': { no: 20, walk: 'editor', title: 'Edytor: lista pytań', ready: '.studio-sidebar', who: 'any', shows: ['editor/QuestionSidebar'] },
  'editor-details': { no: 21, walk: 'editor', title: 'Edytor: szczegóły quizu', ready: '.appearance-picker, .studio-main', who: 'any', shows: ['editor/DetailsForm', 'components/QuizAppearancePicker', 'components/rules/RulePresets', 'ui/Select'] },
  'editor-translation': { no: 22, walk: 'editor', title: 'Edytor: tłumaczenie', ready: '.language-status', who: 'any', shows: ['editor/TranslationForm', 'editor/LanguageBar'] },
  'editor-issues': { no: 23, walk: 'editor', title: 'Edytor: błędy przy zapisie', ready: '.issue-summary', who: 'any', shows: ['editor/IssueSummary'] },
  'editor-shortcuts': { no: 24, walk: 'editor', title: 'Edytor: skróty klawiszowe', ready: '.shortcuts-dialog', who: 'any', shows: ['editor/ShortcutsDialog'], keyboard: true },
  'editor-discard': { no: 25, walk: 'editor', title: 'Edytor: porzucenie zmian', ready: '[role="alertdialog"]', who: 'any', shows: ['ui/notify/ConfirmDialog'] },
  'editor-draft': { no: 26, walk: 'editor', title: 'Edytor: przywracanie szkicu', ready: '[role="alertdialog"]', who: 'any', shows: ['ui/notify/ConfirmDialog'] },
  'editor-conflict': { no: 114, walk: 'editor', title: 'Edytor: quiz zapisany w innej karcie', ready: '[role="alertdialog"]', who: 'any', shows: ['ui/notify/ConfirmDialog'] },

  // Joining
  'join': { no: 27, walk: 'entry', title: 'Dołączanie z zaproszenia', ready: '.join-page .join-card .eyebrow', who: 'player', shows: ['screens/JoinScreen'] },
  'join-code': { no: 28, walk: 'entry', title: 'Dołączanie kodem', ready: '.join-page .join-card', who: 'player', shows: ['screens/JoinScreen'] },
  'join-scan': { no: 122, walk: 'entry', title: 'Dołączanie: skanowanie kodu QR aparatem', ready: '.qr-scan video', who: 'player', shows: ['components/QrScannerDialog', 'ui/notify/Modal'] },
  'join-error': { no: 29, walk: 'entry', title: 'Dołączanie: brak Hosta', ready: '.connection-help', who: 'player', shows: ['components/ConnectionHelp'] },

  // Practice
  'practice-setup': { no: 30, walk: 'practice', title: 'Ćwiczenie: ustawienia', ready: '.practice-options', who: 'player', shows: ['practice/PracticeScreen', 'practice/PracticeOptionsView', 'components/rules/RuleFields', 'ui/CheckRow', 'ui/RadioCards'] },
  'practice-question': { no: 31, walk: 'practice', title: 'Ćwiczenie: pytanie', ready: '.answer-option', who: 'player', shows: ['practice/PracticeScreen', 'components/AnswerOption', 'components/CountdownRing'] },
  'practice-feedback': { no: 32, walk: 'practice', title: 'Ćwiczenie: po odpowiedzi', ready: '.practice-feedback', who: 'player', shows: ['practice/PracticeScreen', 'components/CorrectAnswer'] },
  'practice-exit': { no: 33, walk: 'practice', title: 'Ćwiczenie: potwierdzenie wyjścia', ready: '[role="alertdialog"]', who: 'player', shows: ['ui/notify/ConfirmDialog'] },
  'practice-result': { no: 34, walk: 'practice', title: 'Ćwiczenie: wynik', ready: '.practice-summary', who: 'player', shows: ['practice/PracticeScreen', 'components/VerdictList'] },

  // A game: Host display and two phones
  'setup': { no: 35, walk: 'room', title: 'Host: ustawienia pokoju', ready: '.setup-page .setup-options', who: 'host', shows: ['screens/SetupScreen', 'components/rules/RulesPanel', 'ui/RadioCards', 'ui/Select'] },
  'setup-advanced': { no: 36, walk: 'room', title: 'Host: opcje zaawansowane', ready: 'details.room-advanced[open]', who: 'host', shows: ['components/rules/RulesPanel', 'components/rules/RuleFields', 'components/rules/RulePresets', 'ui/CheckRow'] },
  'setup-rules-full': { no: 117, walk: 'room', title: 'Host: pełna lista zapisanych zasad', ready: '[role="alertdialog"]', who: 'host', shows: ['ui/notify/ConfirmDialog'] },
  'host-lobby-empty': { no: 37, walk: 'room', title: 'Host: pusta poczekalnia', ready: '.invite-panel', who: 'host', shows: ['screens/HostRoomScreen', 'ui/Skeleton'], tv: true },
  'host-lobby': { no: 38, walk: 'room', title: 'Host: poczekalnia z graczami', ready: '.roster-player', who: 'host', shows: ['screens/HostRoomScreen', 'components/RosterButton', 'components/ReactionLayer'], tv: true },
  'host-pick-quiz': { no: 118, walk: 'room', title: 'Host: wybór quizu w poczekalni', ready: '.pick-quiz-dialog', who: 'host', shows: ['components/lobby/LobbyPlan', 'components/lobby/QuizPickerDialog', 'ui/notify/Modal'] },
  'host-room-rules': { no: 119, walk: 'room', title: 'Host: zasady w poczekalni', ready: '.room-rules-dialog', who: 'host', shows: ['components/lobby/RoomRulesDialog', 'components/rules/RoomSetupFields'] },
  'player-lobby': { no: 39, walk: 'room', title: 'Gracz: poczekalnia', ready: '.player-waiting', who: 'player', shows: ['screens/PlayerLobbyScreen', 'components/ReactionBar', 'components/LeaveRoomButton'] },
  'host-countdown': { no: 40, walk: 'room', title: 'Host: odliczanie', ready: '.get-ready', who: 'host', shows: ['components/GetReady'], transient: true },
  'player-countdown': { no: 41, walk: 'room', title: 'Gracz: odliczanie', ready: '.get-ready', who: 'player', shows: ['components/GetReady'], transient: true },
  'host-question': { no: 42, walk: 'room', title: 'Host: pytanie', ready: '.host-stage .answer-option', who: 'host', shows: ['components/HostQuestionPanel', 'components/AnswerOption', 'components/CountdownRing'], tv: true },
  'player-answering': { no: 43, walk: 'room', title: 'Gracz: odpowiadanie', ready: '.answering-page .answer-option', who: 'player', shows: ['screens/AnsweringScreen', 'components/PlayerTopline', 'components/AnswerOption'], reach: { selector: '.answering-page .answer-option', on: 'landscape' } },
  'player-answered': { no: 44, walk: 'room', title: 'Gracz: odpowiedź wysłana', ready: '.answer-option.is-selected', who: 'player', shows: ['screens/AnsweringScreen'] },
  'host-paused': { no: 45, walk: 'room', title: 'Host: pauza', ready: '.host-stage', who: 'host', shows: ['components/HostQuestionPanel'], tv: true },
  'player-paused': { no: 46, walk: 'room', title: 'Gracz: pauza', ready: '.answering-page', who: 'player', shows: ['screens/AnsweringScreen'] },
  'host-results': { no: 47, walk: 'room', title: 'Host: wynik pytania', ready: '.answer-distribution', who: 'host', oneLine: '.answer-distribution > div > span', shows: ['components/HostQuestionPanel', 'components/CorrectAnswer', 'components/RankMove'], tv: true },
  'player-result': { no: 48, walk: 'room', title: 'Gracz: wynik pytania', ready: '.result-page', who: 'player', shows: ['screens/PlayerResultScreen', 'components/ReactionBar'] },
  'host-corrections': { no: 49, walk: 'room', title: 'Host: poprawianie wyniku', ready: '.manual-points', who: 'host', shows: ['components/RoundCorrections', 'components/VerdictList', 'ui/notify/Modal'] },
  'host-close-confirm': { no: 50, walk: 'room', title: 'Host: zamykanie pokoju', ready: '[role="alertdialog"]', who: 'host', shows: ['ui/notify/ConfirmDialog'] },
  'host-podium': { no: 51, walk: 'room', title: 'Host: podium', ready: '.podium-card', who: 'host', shows: ['screens/HostPodiumScreen', 'components/Podium', 'components/CountUp', 'components/Confetti', 'components/SharePodiumButton'] },
  'host-statistics': { no: 52, walk: 'room', title: 'Host: statystyki', ready: '.quiz-stats-card', who: 'host', oneLine: '.player-stats-table tbody th', shows: ['components/QuizStats', 'components/ResultsExport', 'components/PlayerStatsSection'] },
  'player-podium': { no: 53, walk: 'room', title: 'Gracz: podium', ready: '.player-podium', who: 'player', shows: ['screens/PlayerPodiumScreen'] },

  // Approval, removal, reconnecting and coming back
  'player-awaiting': { no: 54, walk: 'recovery', title: 'Gracz: czeka na akceptację', ready: '.spinner', who: 'player', shows: ['screens/JoinScreen'] },
  'host-join-request': { no: 55, walk: 'recovery', title: 'Host: prośba o dołączenie', ready: '.invite-panel', who: 'host', shows: ['components/PendingJoins'] },
  'player-removed': { no: 56, walk: 'recovery', title: 'Gracz: usunięty z pokoju', ready: '.join-page [role="alert"]', who: 'player', shows: ['screens/JoinScreen'] },
  'player-offline': { no: 57, walk: 'recovery', title: 'Gracz: utracone połączenie w poczekalni', ready: '.connection-recovery', who: 'player', shows: ['screens/PlayerLobbyScreen'] },
  'player-offline-game': { no: 58, walk: 'recovery', title: 'Gracz: utracone połączenie w grze', ready: '.toast-item', who: 'player', shows: ['components/PlayerConnectionBanner'] },
  'player-room-closed': { no: 59, walk: 'recovery', title: 'Gracz: pokój zamknięty', ready: '.join-page [role="alert"]', who: 'player', shows: ['screens/JoinScreen'] },
  'library-saved-room': { no: 60, walk: 'recovery', title: 'Biblioteka: przerwany pokój Hosta', ready: '.resume-banner', who: 'host', shows: ['components/SavedRoomBanner'] },
  'library-close-room': { no: 115, walk: 'recovery', title: 'Biblioteka: zamykanie przerwanego pokoju', ready: '[role="alertdialog"]', who: 'host', shows: ['ui/notify/ConfirmDialog'] },
  'setup-saved-room': { no: 61, walk: 'recovery', title: 'Host: powrót do pokoju', ready: '.setup-saved-room', who: 'host', shows: ['screens/SetupScreen', 'components/SavedRoomBanner'] },
  'library-resume': { no: 62, walk: 'recovery', title: 'Biblioteka: powrót do gry', ready: '.player-resume-card', who: 'player', shows: ['components/PlayerResumeCard'] },

  // Every other question kind
  'host-true-false': { no: 63, walk: 'kinds', title: 'Host: prawda / fałsz', ready: '.host-stage .answer-option', who: 'host', shows: ['components/HostQuestionPanel'], tv: true },
  'player-true-false': { no: 64, walk: 'kinds', title: 'Gracz: prawda / fałsz', ready: '.is-true-false .answer-option', who: 'player', shows: ['screens/AnsweringScreen'] },
  'host-true-false-results': { no: 65, walk: 'kinds', title: 'Host: wynik prawda / fałsz', ready: '.answer-distribution', who: 'host', shows: ['components/HostQuestionPanel'], tv: true },
  'host-multi': { no: 66, walk: 'kinds', title: 'Host: kilka poprawnych', ready: '.host-stage .answer-option', who: 'host', shows: ['components/HostQuestionPanel'], tv: true },
  'player-multi': { no: 67, walk: 'kinds', title: 'Gracz: kilka poprawnych', ready: '.multi-answer', who: 'player', shows: ['components/MultiAnswer'] },
  'host-multi-results': { no: 68, walk: 'kinds', title: 'Host: wynik kilku poprawnych', ready: '.host-stage', who: 'host', shows: ['components/CorrectAnswer'], tv: true },
  'player-multi-result': { no: 69, walk: 'kinds', title: 'Gracz: wynik kilku poprawnych', ready: '.result-page', who: 'player', shows: ['screens/PlayerResultScreen'] },
  'host-ordering': { no: 70, walk: 'kinds', title: 'Host: ułóż w kolejności', ready: '.host-stage', who: 'host', shows: ['components/HostQuestionPanel'], tv: true },
  'player-ordering': { no: 71, walk: 'kinds', title: 'Gracz: ułóż w kolejności', ready: '.order-answer', who: 'player', shows: ['components/OrderingAnswer'] },
  'host-ordering-results': { no: 72, walk: 'kinds', title: 'Host: wynik kolejności', ready: '.host-stage', who: 'host', shows: ['components/CorrectAnswer'], tv: true },
  'player-ordering-result': { no: 73, walk: 'kinds', title: 'Gracz: wynik kolejności', ready: '.result-page', who: 'player', shows: ['screens/PlayerResultScreen'] },
  'host-slider': { no: 74, walk: 'kinds', title: 'Host: suwak', ready: '.host-stage', who: 'host', shows: ['components/HostQuestionPanel'], tv: true },
  'player-slider': { no: 75, walk: 'kinds', title: 'Gracz: suwak', ready: '.slider-input', who: 'player', shows: ['components/FreeAnswerInputs'] },
  'host-slider-results': { no: 76, walk: 'kinds', title: 'Host: wynik suwaka z „Blisko”', ready: '.answer-distribution', who: 'host', shows: ['components/HostQuestionPanel'], tv: true },
  'player-slider-result': { no: 77, walk: 'kinds', title: 'Gracz: „Blisko”', ready: '.result-page', who: 'player', shows: ['screens/PlayerResultScreen'] },
  'host-text': { no: 78, walk: 'kinds', title: 'Host: wpisywana odpowiedź', ready: '.host-stage', who: 'host', shows: ['components/HostQuestionPanel'], tv: true },
  'player-text': { no: 79, walk: 'kinds', title: 'Gracz: wpisywana odpowiedź', ready: '.text-answer-input', who: 'player', shows: ['components/FreeAnswerInputs'] },
  'host-text-results': { no: 80, walk: 'kinds', title: 'Host: wynik wpisywanej', ready: '.host-stage', who: 'host', shows: ['components/CorrectAnswer'], tv: true },

  // Team mode
  'setup-teams': { no: 81, walk: 'teams', title: 'Host: ustawienia drużyn', ready: '.setup-options', who: 'host', shows: ['screens/SetupScreen'] },
  'join-team': { no: 82, walk: 'teams', title: 'Gracz: wybór drużyny', ready: '[role="listbox"]', who: 'player', shows: ['components/TeamSelector', 'ui/Select'], transient: true, popup: true },
  'host-team-lobby': { no: 83, walk: 'teams', title: 'Host: poczekalnia drużyn', ready: '.roster-player', who: 'host', shows: ['components/TeamLobby', 'components/TeamMark'], tv: true },
  'player-team-lobby': { no: 84, walk: 'teams', title: 'Gracz: poczekalnia w drużynie', ready: '.player-team-change', who: 'player', shows: ['screens/PlayerLobbyScreen', 'components/TeamSelector'] },
  'host-team-results': { no: 85, walk: 'teams', title: 'Host: wynik drużyn', ready: '.team-standings', who: 'host', oneLine: '.answer-distribution > div > span', shows: ['components/HostQuestionPanel', 'components/TeamMark'], tv: true },
  'player-team-result': { no: 86, walk: 'teams', title: 'Gracz: wynik w drużynie', ready: '.result-page', who: 'player', shows: ['screens/PlayerResultScreen'] },
  'host-team-podium': { no: 87, walk: 'teams', title: 'Host: podium drużyn', ready: '.podium-card', who: 'host', shows: ['components/Podium'] },

  // Buzzer, judge and auction
  'host-judge-invite': { no: 88, walk: 'buzzer', title: 'Host: zaproszenie Oceniającego', ready: '.invite-panel', who: 'host', shows: ['components/JudgeInvite'] },
  'judge-idle': { no: 89, walk: 'buzzer', title: 'Oceniający: czeka', ready: '.judge-page[data-status="live"]', who: 'player', shows: ['judge/JudgeApp'] },
  'host-buzzer': { no: 90, walk: 'buzzer', title: 'Host: buzzer otwarty', ready: '.buzzer-waiting', who: 'host', shows: ['components/BuzzerHostPanel'], tv: true },
  'player-buzzer': { no: 91, walk: 'buzzer', title: 'Gracz: buzzer', ready: '.buzzer-button', who: 'player', shows: ['components/BuzzerAnswering', 'components/BuzzerDome'], reach: { selector: '.buzzer-button', on: 'phone', minHeight: 112 }, extra: [{ width: 360, height: 640 }, { width: 375, height: 560 }, { width: 430, height: 932 }] },
  'host-buzzer-floor': { no: 92, walk: 'buzzer', title: 'Host: ktoś ma głos', ready: '.buzzer-holder', who: 'host', shows: ['components/BuzzerHostPanel', 'components/AnswerClock', 'components/DeadlineBar'], tv: true },
  'player-buzzer-turn': { no: 93, walk: 'buzzer', title: 'Gracz: twoja kolej', ready: '.buzzer-status', who: 'player', shows: ['components/BuzzerAnswering', 'components/AnswerClock', 'components/DeadlineBar'] },
  'judge-verdicts': { no: 94, walk: 'buzzer', title: 'Oceniający: werdykt', ready: '.judge-verdicts', who: 'player', shows: ['judge/JudgeApp', 'components/AnswerClock', 'components/DeadlineBar'] },
  'judge-fixes': { no: 95, walk: 'buzzer', title: 'Oceniający: poprawka odrzuconej odpowiedzi', ready: '.judge-fixes', who: 'player', shows: ['components/VerdictList'] },
  'player-buzzer-out': { no: 96, walk: 'buzzer', title: 'Gracz: po błędnej odpowiedzi', ready: '.buzzer-status', who: 'player', shows: ['components/BuzzerAnswering'] },
  'host-buzzer-summary': { no: 97, walk: 'buzzer', title: 'Host: wynik rundy buzzera', ready: '.buzzer-summary', who: 'host', shows: ['components/BuzzerHostPanel'], tv: true },
  'host-corrections-verdicts': { no: 111, walk: 'buzzer', title: 'Host: poprawianie werdyktów (przyjęty i odrzucony)', ready: '.verdict-list li[data-correct="true"]', who: 'host', shows: ['components/RoundCorrections', 'components/VerdictList', 'ui/notify/Modal'] },
  'host-corrections-unsaved': { no: 112, walk: 'buzzer', title: 'Host: niezapisane poprawki (przywróć, wyjdź bez zmian)', ready: '.corrections-undo', who: 'host', shows: ['components/RoundCorrections', 'components/VerdictList', 'ui/notify/Modal'] },
  'judge-fixes-accepted': { no: 113, walk: 'buzzer', title: 'Oceniający: poprawka przyjętej odpowiedzi', ready: '.judge-fixes li[data-correct="true"]', who: 'player', shows: ['components/VerdictList'] },
  'host-auction': { no: 98, walk: 'buzzer', title: 'Host: licytacja', ready: '.host-stage', who: 'host', shows: ['components/BuzzerHostPanel', 'components/HostQuestionPanel', 'components/BidClock', 'components/DeadlineBar'], tv: true },
  'player-auction': { no: 99, walk: 'buzzer', title: 'Gracz: licytacja', ready: '.bid-panel', who: 'player', shows: ['components/BidPanel', 'components/BidClock', 'components/DeadlineBar'] },

  // One Player at a time, lives, watching
  'host-single': { no: 100, walk: 'turns', title: 'Host: odpowiada jedna osoba', ready: '.single-target', who: 'host', shows: ['components/SingleHostBanner', 'components/Lives', 'components/PlayerMenu'], tv: true },
  'player-watching': { no: 101, walk: 'turns', title: 'Gracz: ogląda cudzą turę', ready: '.watching-card', who: 'player', shows: ['screens/WatchingScreen', 'components/Lives'] },
  'player-out-of-lives': { no: 102, walk: 'turns', title: 'Gracz: bez żyć', ready: '.result-page .lives', who: 'player', shows: ['screens/PlayerResultScreen', 'components/Lives'] },

  // Pictures and clips
  'host-picture': { no: 103, walk: 'media', title: 'Host: pytanie z obrazem', ready: '.host-stage img', who: 'host', shows: ['media/ImageStage', 'media/useCinemaMode'], tv: true, safeArea: true },
  'player-picture': { no: 104, walk: 'media', title: 'Gracz: pytanie z obrazem', ready: '.answering-page', who: 'player', shows: ['screens/AnsweringScreen'] },
  'host-picture-results': { no: 105, walk: 'media', title: 'Host: odsłonięcie obrazu', ready: '.host-summary-body', who: 'host', oneLine: '.answer-distribution > div > span', shows: ['components/RevealImage'], tv: true },
  'practice-picture': { no: 106, walk: 'media', title: 'Ćwiczenie: pytanie z obrazem', ready: '.practice-play', who: 'player', shows: ['practice/PracticeScreen', 'media/ImageStage'], safeArea: true, reach: { selector: '.answer-option', on: 'landscape' }, extra: [{ width: 568, height: 320 }, { width: 720, height: 360 }] },
  'host-clip': { no: 107, walk: 'media', title: 'Host: klip YouTube', ready: '.host-stage', who: 'host', shows: ['media/HostMediaPlayer', 'media/MediaClipBar', 'media/YouTubeIdleControls', 'media/YouTubeStage'], tv: true },

  // Physical buttons
  'host-buttons-lobby': { no: 108, walk: 'buttons', title: 'Host: fizyczne guziki w poczekalni', ready: '.roster-player', who: 'host', shows: ['components/LobbyButtons', 'components/RosterButton'] },
  'host-buttons-floor': { no: 109, walk: 'buttons', title: 'Host: guzik ma głos', ready: '.buzzer-holder', who: 'host', shows: ['components/BuzzerHostPanel'], tv: true },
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
  'components/QrScannerDialog': ['join-scan'],
  'screens/EditorScreen': ['editor-draft', 'editor-discard', 'editor-conflict'],
  'screens/HostRoomScreen': ['host-close-confirm'],
  'components/SavedRoomBanner': ['library-close-room'],
  'components/rules/RulePresets': ['setup-rules-full'],
  'practice/PracticeScreen': ['practice-exit'],
  'components/RoundCorrections': ['host-corrections'],
  'components/lobby/QuizPickerDialog': ['host-pick-quiz'],
  'components/lobby/RoomRulesDialog': ['host-room-rules'],
  'editor/ImageCropper': ['editor-crop'],
  'editor/ShortcutsDialog': ['editor-shortcuts'],
  'editor/ai/AiSheet': ['ai-build'],
};
