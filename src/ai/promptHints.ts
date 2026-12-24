/** The wording of the AI prompt that depends on the person's choices: kinds, rules, who answers and media. English and Polish. */
import type { AutoKind } from '../domain';
import type { Locale } from '../i18n';
import type { RoomPresetId } from '../game/rulePresetIds';

/** The question types the prompt can ask for: the six that everybody answers, and the spoken one (the first to buzz in answers aloud). */
export type PromptKind = AutoKind | 'ORAL';
export const PROMPT_KINDS: readonly PromptKind[] = ['CHOICE', 'MULTI', 'TRUE_FALSE', 'ORDERING', 'SLIDER', 'TEXT', 'ORAL'];
/** Who answers, when not everybody. */
export type PromptDelivery = 'buzzer' | 'single';
export const PROMPT_DELIVERIES: readonly PromptDelivery[] = ['buzzer', 'single'];
/** `auto`: the assistant picks (or leaves out) `suggestedRules`; `none`: the quiz suggests nothing. */
export type PromptRules = 'auto' | 'none' | RoomPresetId;
/** The voice of the questions. */
export type PromptTone = 'neutral' | 'playful' | 'formal' | 'kids';
export const PROMPT_TONES: readonly PromptTone[] = ['neutral', 'playful', 'formal', 'kids'];
/** Share of the questions (in percent) that use a way of answering other than "everybody". */
export const DELIVERY_SHARES = [10, 25, 50, 75] as const;
export type PromptLink = { url: string; note: string };

type Hints = {
  kinds: Record<PromptKind, string>;
  rules: Record<PromptRules, string>;
  deliveries: Record<PromptDelivery, (share: number) => string>;
  tones: Record<Exclude<PromptTone, 'neutral'>, string>;
  audience: (audience: string) => string;
  ramp: string;
  choiceOptions: (count: number) => string;
  timeLimit: (seconds: number) => string;
  timeLimits: (list: string) => string;
  deliveryOnly: Record<PromptDelivery, string>;
  everyone: string;
  links: (list: string) => string;
  /** The same list when the assistant also searches on its own. */
  ownLinks: (list: string) => string;
  findMedia: string[];
  checkMedia: string;
  noMedia: string;
  title: (title: string) => string;
  appearance: (icon: string, color: string) => string;
  avoid: (text: string) => string;
  counts: (list: string) => string;
  media: string;
  music: string;
};

const EN: Hints = {
  kinds: {
    CHOICE: 'CHOICE: 2-4 options, one correct; vary its position',
    MULTI: 'MULTI: 3-4 options with at least two correct ones listed in "correctOptionIndexes" (0-based), "correctOptionIndex": 0; players must pick all of them, so vary how many are correct',
    TRUE_FALSE: 'TRUE_FALSE: a statement with exactly two options ("True"/"False")',
    ORDERING: 'ORDERING: 2-4 items listed in the correct order (the app shuffles them)',
    SLIDER: 'SLIDER: a numeric answer with "slider" {min,max,step,correct,tolerance}, options []',
    TEXT: 'TEXT: a short free answer with "acceptedAnswers" (synonyms), options []',
    ORAL: 'ORAL: answered aloud by the first player to buzz in, so "delivery":"buzzer", options [] and "parts" with what the host judges (label + value, e.g. Artist / Title)',
  },
  rules: {
    auto: 'Room rules: set "suggestedRules" to the preset that fits this quiz best (LESSON, PARTY, MELODY, ELIMINATION, DUEL or SPRINT), or leave it out when none clearly fits.',
    none: 'Do not set "suggestedRules".',
    LESSON: 'Room rules: set "suggestedRules":"LESSON" (a classroom: everybody answers every question, calmly). Use CHOICE, MULTI, TRUE_FALSE, TEXT and ORDERING with 20-30 second limits.',
    PARTY: 'Room rules: set "suggestedRules":"PARTY" (a lively game for friends, the first answer counts). Use short, fun CHOICE and TRUE_FALSE questions with 10-20 second limits.',
    MELODY: 'Room rules: set "suggestedRules":"MELODY" (name that tune: the first to buzz in answers). Make most questions "kind":"ORAL" (or "delivery":"buzzer"), with "parts" that the host can judge.',
    ELIMINATION: 'Room rules: set "suggestedRules":"ELIMINATION" (players answer one at a time and lose lives). Write at least 15 short questions that one player can answer alone (CHOICE, TRUE_FALSE, TEXT); no clips.',
    DUEL: 'Room rules: set "suggestedRules":"DUEL" (two players buzz in, one life each). Write short, unambiguous CHOICE, TRUE_FALSE or TEXT questions.',
    SPRINT: 'Room rules: set "suggestedRules":"SPRINT" (many fast questions, 10 seconds each). Use short TRUE_FALSE and CHOICE questions with "timeLimit":10.',
  },
  deliveries: {
    buzzer: (share) => `About ${share}% of the questions should be "delivery":"buzzer" (the first player to buzz in answers on their phone); only CHOICE, MULTI, TRUE_FALSE and TEXT can, and set "buzzer":{"wrongPenalty":0.25} on them.`,
    single: (share) => `About ${share}% of the questions should be "delivery":"single" (one picked player answers while the others watch); any kind but ORAL, optionally "single":{"pick":"rotate"}.`,
  },
  tones: {
    playful: 'Tone: playful and fun, light humour is welcome, but never at the cost of accuracy.',
    formal: 'Tone: formal and precise, like an exam; no jokes.',
    kids: 'Tone: for children; simple words, short sentences, friendly wording.',
  },
  audience: (audience) => `Audience: ${audience}. Match the vocabulary and the difficulty of the questions to them.`,
  ramp: 'Order the questions from the easiest to the hardest, and give the harder ones a higher "pointsWeight".',
  choiceOptions: (count) => `Every CHOICE question has exactly ${count} options.`,
  timeLimit: (seconds) => `Use "timeLimit":${seconds} for typical questions; longer only where reading or thinking needs it (ORDERING, SLIDER, TEXT, ORAL).`,
  timeLimits: (list) => `Time limit ("timeLimit") by question type: ${list}. Use these for the matching questions.`,
  deliveryOnly: {
    buzzer: 'EVERY question must have "delivery":"buzzer" (the first player to buzz in answers on their phone). Only CHOICE, MULTI, TRUE_FALSE, TEXT and ORAL can, so use only those types; set "buzzer":{"wrongPenalty":0.25} on the non-ORAL ones.',
    single: 'EVERY question must have "delivery":"single" (one picked player answers while the others watch), optionally "single":{"pick":"rotate"}. Do not use ORAL.',
  },
  everyone: 'Everybody answers every question at once: do not set "delivery", "buzzer" or "single" (only ORAL questions need "delivery":"buzzer").',
  links: (list) => `Links I supply (use ONLY these, exactly as written; never invent or change a link):\n${list}`,
  ownLinks: (list) => `Links I supply (use these first, exactly as written, on the questions they belong to):\n${list}`,
  findMedia: [
    'Media: find them YOURSELF with web search, do not wait for me to send links. Add a clip or a picture wherever it makes a question better; a question about a song, a film, a series or what something looks like needs one (unless the rules above rule clips out).',
    '- Never invent, guess or rebuild a link or a video id from memory: copy it from a search result or a page you actually opened, and check that its title is the thing you mean.',
    '- Songs, films and series (YouTube, the full link goes in "youtubeVideoId"): prefer the official video or audio from the channel of the artist, label or studio. Pick the most recognisable 5-20 seconds (an intro riff, a chorus, a famous scene) and skip silent or talking openings: set "audioStartSec" and "audioDurationSec" from the structure of the song or from timed lyrics (for example lrclib.net). If the players are to name it, the clip must not contain its sung or spoken title; use "youtubeMode":"audio" and "answerFromClipStart":true for songs.',
    '- Pictures (Wikimedia Commons): "imageUrl":"https://commons.wikimedia.org/wiki/Special:FilePath/FILE_NAME?width=1280", with FILE_NAME copied exactly from the file\'s Commons page. The picture must not show the answer in a caption or a sign, and "imageAlt" must not name it.',
    '- Music: the players HEAR the song. Never quote or paraphrase lyrics and ask which song it is, and never describe a song in words instead of playing it. If you cannot find a working link for a song, take another song.',
    '- If you cannot search the web at all, never make links up. For a quiz that depends on clips or pictures, reply with one sentence asking me to turn web search on, instead of the JSON; any other quiz may be written without media.',
  ],
  checkMedia: 'Every link was supplied by me or copied from a page you found (none written from memory), every question about a song has its clip, and none quotes its lyrics.',
  noMedia: 'No media: do not add pictures, audio or video, and never quote song lyrics to ask which song it is.',
  title: (title) => `Use exactly this quiz title: "${title}".`,
  appearance: (icon, color) => `${icon ? `Set "icon":"${icon}". ` : ''}${color ? `Set "color":"${color}". ` : ''}${icon && color ? '' : `Also choose ${icon ? 'a "color"' : color ? 'an "icon"' : 'an "icon" and a "color"'} that suit the topic.`}`.trim(),
  avoid: (text) => `Avoid: ${text}`,
  counts: (list) => `Question types and how many of each: ${list}. Mix them in the order of the quiz.`,
  media: 'Media: attach the links I give (in the list of links or in the extra notes) to the matching questions (imageUrl with a short imageAlt, audioUrl or youtubeVideoId; optionally audioStartSec and audioEndSec or audioDurationSec). Use ONLY links I supplied; never invent any.',
  music: 'Name that tune: the players hear the song and name it, so never ask about quoted lyrics. For a clip of a song use "audioSourceType":"youtube" with "youtubeMode":"audio" (so the picture does not give the answer away), a clip of 5-20 seconds ("audioStartSec" and "audioDurationSec") and "answerFromClipStart":true. Ask for the title or artist as TEXT, or as ORAL with "parts".',
};

const PL: Hints = {
  kinds: {
    CHOICE: 'CHOICE: 2-4 odpowiedzi, jedna poprawna; zmieniaj jej pozycję',
    MULTI: 'MULTI: 3-4 odpowiedzi, co najmniej dwie poprawne wypisane w "correctOptionIndexes" (licząc od 0), "correctOptionIndex": 0; gracze zaznaczają wszystkie, więc zmieniaj liczbę poprawnych',
    TRUE_FALSE: 'TRUE_FALSE: twierdzenie i dokładnie dwie opcje ("Prawda"/"Fałsz")',
    ORDERING: 'ORDERING: 2-4 elementy w poprawnej kolejności (aplikacja je pomiesza)',
    SLIDER: 'SLIDER: odpowiedź liczbowa z obiektem "slider" {min,max,step,correct,tolerance}, options []',
    TEXT: 'TEXT: krótka odpowiedź tekstowa z "acceptedAnswers" (synonimy), options []',
    ORAL: 'ORAL: odpowiedź ustna pierwszego gracza, który wciśnie buzzer, więc "delivery":"buzzer", options [] i "parts" z tym, co ocenia prowadzący (label + value, np. Wykonawca / Tytuł)',
  },
  rules: {
    auto: 'Zasady pokoju: ustaw "suggestedRules" na zestaw, który najlepiej pasuje do quizu (LESSON, PARTY, MELODY, ELIMINATION, DUEL albo SPRINT), albo pomiń pole, gdy żaden wyraźnie nie pasuje.',
    none: 'Nie ustawiaj "suggestedRules".',
    LESSON: 'Zasady pokoju: ustaw "suggestedRules":"LESSON" (lekcja: wszyscy odpowiadają na każde pytanie, spokojnie). Użyj CHOICE, MULTI, TRUE_FALSE, TEXT i ORDERING z limitami 20-30 sekund.',
    PARTY: 'Zasady pokoju: ustaw "suggestedRules":"PARTY" (żywa gra ze znajomymi, liczy się pierwsza odpowiedź). Użyj krótkich, zabawnych pytań CHOICE i TRUE_FALSE z limitami 10-20 sekund.',
    MELODY: 'Zasady pokoju: ustaw "suggestedRules":"MELODY" (jaka to melodia: odpowiada pierwszy, kto wciśnie buzzer). Większość pytań to "kind":"ORAL" (albo "delivery":"buzzer") z "parts", które prowadzący może ocenić.',
    ELIMINATION: 'Zasady pokoju: ustaw "suggestedRules":"ELIMINATION" (gracze odpowiadają po kolei i tracą życia). Napisz co najmniej 15 krótkich pytań, na które odpowie jedna osoba (CHOICE, TRUE_FALSE, TEXT); bez klipów.',
    DUEL: 'Zasady pokoju: ustaw "suggestedRules":"DUEL" (dwóch graczy z buzzerem, jedno życie każdy). Napisz krótkie, jednoznaczne pytania CHOICE, TRUE_FALSE lub TEXT.',
    SPRINT: 'Zasady pokoju: ustaw "suggestedRules":"SPRINT" (dużo szybkich pytań, po 10 sekund). Użyj krótkich pytań TRUE_FALSE i CHOICE z "timeLimit":10.',
  },
  deliveries: {
    buzzer: (share) => `Około ${share}% pytań ma mieć "delivery":"buzzer" (odpowiada na telefonie pierwszy gracz, który wciśnie buzzer); mogą to być tylko CHOICE, MULTI, TRUE_FALSE i TEXT, z "buzzer":{"wrongPenalty":0.25}.`,
    single: (share) => `Około ${share}% pytań ma mieć "delivery":"single" (odpowiada jeden wskazany gracz, reszta patrzy); każdy typ poza ORAL, opcjonalnie "single":{"pick":"rotate"}.`,
  },
  tones: {
    playful: 'Ton: żartobliwy i zabawny, lekki humor mile widziany, ale nigdy kosztem poprawności.',
    formal: 'Ton: formalny i precyzyjny, jak na egzaminie; bez żartów.',
    kids: 'Ton: dla dzieci; proste słowa, krótkie zdania, przyjazne sformułowania.',
  },
  audience: (audience) => `Odbiorcy: ${audience}. Dopasuj słownictwo i trudność pytań do nich.`,
  ramp: 'Ułóż pytania od najłatwiejszych do najtrudniejszych i trudniejszym nadaj wyższe "pointsWeight".',
  choiceOptions: (count) => `Każde pytanie CHOICE ma dokładnie ${count} opcje (odpowiedzi).`,
  timeLimit: (seconds) => `Dla typowych pytań użyj "timeLimit":${seconds}; dłużej tylko tam, gdzie potrzeba czasu na czytanie lub namysł (ORDERING, SLIDER, TEXT, ORAL).`,
  timeLimits: (list) => `Limit czasu ("timeLimit") według typu pytania: ${list}. Stosuj go do pasujących pytań.`,
  deliveryOnly: {
    buzzer: 'KAŻDE pytanie musi mieć "delivery":"buzzer" (odpowiada na telefonie pierwszy gracz, który wciśnie buzzer). Mogą to być tylko CHOICE, MULTI, TRUE_FALSE, TEXT i ORAL, więc użyj wyłącznie tych typów; przy pytaniach innych niż ORAL ustaw "buzzer":{"wrongPenalty":0.25}.',
    single: 'KAŻDE pytanie musi mieć "delivery":"single" (odpowiada jeden wskazany gracz, reszta patrzy), opcjonalnie "single":{"pick":"rotate"}. Nie używaj ORAL.',
  },
  everyone: 'Wszyscy odpowiadają na każde pytanie jednocześnie: nie ustawiaj "delivery", "buzzer" ani "single" (tylko pytania ORAL wymagają "delivery":"buzzer").',
  links: (list) => `Linki, które podaję (używaj WYŁĄCZNIE ich, dokładnie tak, jak są zapisane; niczego nie wymyślaj ani nie zmieniaj):\n${list}`,
  ownLinks: (list) => `Linki, które podaję (użyj ich w pierwszej kolejności, dokładnie tak, jak są zapisane, przy pytaniach, których dotyczą):\n${list}`,
  findMedia: [
    'Media: znajdź je SAM, wyszukując w sieci, nie czekaj, aż przyślę linki. Dodaj klip albo obraz wszędzie, gdzie pytanie na tym zyska; pytanie o piosenkę, film, serial albo o to, jak coś wygląda, musi je mieć (chyba że zasady wyżej wykluczają klipy).',
    '- Nigdy nie wymyślaj, nie zgaduj i nie odtwarzaj z pamięci linku ani id filmu: skopiuj go z wyniku wyszukiwania lub strony, którą naprawdę otworzyłeś, i sprawdź, czy jej tytuł to właśnie to, o co chodzi.',
    '- Piosenki, filmy i seriale (YouTube, cały link wstaw w "youtubeVideoId"): wybieraj oficjalny teledysk lub nagranie z kanału wykonawcy, wytwórni albo studia. Weź najbardziej rozpoznawalne 5-20 sekund (riff z intro, refren, słynną scenę) i pomiń ciszę i gadane wstępy: ustaw "audioStartSec" i "audioDurationSec" na podstawie budowy utworu albo tekstu z czasami (np. lrclib.net). Gdy gracze mają go nazwać, fragment nie może zawierać zaśpiewanego ani wypowiedzianego tytułu; dla piosenek ustaw "youtubeMode":"audio" i "answerFromClipStart":true.',
    '- Obrazy (Wikimedia Commons): "imageUrl":"https://commons.wikimedia.org/wiki/Special:FilePath/NAZWA_PLIKU?width=1280", gdzie NAZWA_PLIKU jest skopiowana dokładnie ze strony pliku w Commons. Obraz nie może pokazywać odpowiedzi w podpisie ani na tablicy, a "imageAlt" nie może jej nazywać.',
    '- Muzyka: gracze SŁYSZĄ piosenkę. Nigdy nie cytuj ani nie streszczaj tekstu, żeby pytać, co to za utwór, i nie opisuj piosenki słowami zamiast ją odtworzyć. Jeśli nie możesz znaleźć działającego linku, wybierz inną piosenkę.',
    '- Jeśli w ogóle nie możesz wyszukiwać w sieci, nigdy nie wymyślaj linków. Gdy quiz opiera się na klipach lub obrazach, zamiast JSON odpisz jednym zdaniem, żebym włączył wyszukiwanie; każdy inny quiz możesz napisać bez mediów.',
  ],
  checkMedia: 'Każdy link podałem ja albo skopiowałeś go ze znalezionej strony (żaden z pamięci), każde pytanie o piosenkę ma swój klip i żadne nie cytuje jej tekstu.',
  noMedia: 'Bez mediów: nie dodawaj obrazów, dźwięku ani filmów i nigdy nie cytuj tekstów piosenek, żeby pytać, co to za utwór.',
  title: (title) => `Użyj dokładnie takiego tytułu quizu: "${title}".`,
  appearance: (icon, color) => `${icon ? `Ustaw "icon":"${icon}". ` : ''}${color ? `Ustaw "color":"${color}". ` : ''}${icon && color ? '' : `Wybierz też ${icon ? '"color"' : color ? '"icon"' : '"icon" i "color"'} pasujące do tematu.`}`.trim(),
  avoid: (text) => `Unikaj: ${text}`,
  counts: (list) => `Typy pytań i ich liczba: ${list}. Wymieszaj je w kolejności quizu.`,
  media: 'Media: do pytań dołącz linki, które podaję (na liście linków lub w dodatkowych życzeniach) (imageUrl z krótkim imageAlt, audioUrl albo youtubeVideoId; opcjonalnie audioStartSec i audioEndSec albo audioDurationSec). Używaj WYŁĄCZNIE linków podanych przeze mnie, niczego nie wymyślaj.',
  music: 'Jaka to melodia: gracze słyszą piosenkę i ją nazywają, więc nigdy nie pytaj o zacytowany tekst. Dla fragmentu piosenki użyj "audioSourceType":"youtube" z "youtubeMode":"audio" (obraz nie zdradzi odpowiedzi), fragmentu 5-20 sekund ("audioStartSec" i "audioDurationSec") oraz "answerFromClipStart":true. Pytaj o tytuł lub wykonawcę jako TEXT albo ORAL z "parts".',
};

export const PROMPT_HINTS: Record<Locale, Hints> = { en: EN, pl: PL };
