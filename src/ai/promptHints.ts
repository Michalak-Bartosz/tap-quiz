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
/** Pictures, films and music: the assistant looks for them itself, uses only the person's links, or leaves them out. */
export type PromptMedia = 'find' | 'mine' | 'none';
export const PROMPT_MEDIA: readonly PromptMedia[] = ['find', 'mine', 'none'];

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
  title: (title: string) => string;
  appearance: (icon: string, color: string) => string;
  avoid: (text: string) => string;
  counts: (list: string) => string;
  /** Said first when the assistant searches: assistants that meet it only further down write a text quiz. */
  searchFirst: string;
  /** Headed block on where the media comes from. */
  media: Record<PromptMedia, string>;
  /** Headed block on songs: how to pick the fragment and what to ask. */
  music: string;
  /** Headed block on what makes a quiz good. */
  quality: string;
  /** Added to the output rule when the assistant searches: the one case in which no JSON is the right answer. */
  searchException: string;
  checkMedia: string;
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
    LESSON: 'Room rules: set "suggestedRules":"LESSON" (a classroom: everybody answers every question, calmly). Prefer calm questions with 20-30 second limits, unless I give other limits above.',
    PARTY: 'Room rules: set "suggestedRules":"PARTY" (a lively game for friends, the first answer counts). Prefer short, fun questions with 10-20 second limits, unless I give other limits above.',
    MELODY: 'Room rules: set "suggestedRules":"MELODY" (name that tune: the first to buzz in answers). Where the question types above allow it, make most questions "kind":"ORAL" (or "delivery":"buzzer") with "parts" that the host can judge.',
    ELIMINATION: 'Room rules: set "suggestedRules":"ELIMINATION" (players answer one at a time and lose lives). Write short questions that one player can answer alone.',
    DUEL: 'Room rules: set "suggestedRules":"DUEL" (two players buzz in, one life each). Write short, unambiguous questions.',
    SPRINT: 'Room rules: set "suggestedRules":"SPRINT" (many fast questions). Write short questions with "timeLimit":10, unless I give other limits above.',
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
    buzzer: 'Whatever the room rules say about who answers: EVERY question must have "delivery":"buzzer" (the first player to buzz in answers on their phone). Only CHOICE, MULTI, TRUE_FALSE, TEXT and ORAL can, so use only those types; set "buzzer":{"wrongPenalty":0.25} on the non-ORAL ones.',
    single: 'Whatever the room rules say about who answers: EVERY question must have "delivery":"single" (one picked player answers while the others watch), optionally "single":{"pick":"rotate"}. Do not use ORAL.',
  },
  everyone: 'Everybody answers every question at once: do not set "delivery", "buzzer" or "single" (only ORAL questions need "delivery":"buzzer").',
  links: (list) => `Links I supply (use them for the questions they fit, exactly as written; never change a link):\n${list}`,
  title: (title) => `Use exactly this quiz title: "${title}".`,
  appearance: (icon, color) => `${icon ? `Set "icon":"${icon}". ` : ''}${color ? `Set "color":"${color}". ` : ''}${icon && color ? '' : `Also choose ${icon ? 'a "color"' : color ? 'an "icon"' : 'an "icon" and a "color"'} that suit the topic.`}`.trim(),
  avoid: (text) => `Avoid: ${text}`,
  counts: (list) => `Question types and how many of each: ${list}. Mix them in the order of the quiz.`,
  searchFirst: 'SEARCH THE WEB FIRST. This quiz plays and shows things: before you write any question, search for the recordings and pictures, then build the questions around what you found. For a topic about music or film, EVERY question has a "youtubeVideoId" from your search. A music quiz made of text alone is wrong.',
  media: {
    find: `Pictures, videos and music: find them yourself
- Search the web for the pictures, videos and music that make the questions better, and attach them. Do not wait for me to send links. Every question about a song, a sound, a film scene, a painting, a place, an animal or a face has its clip or picture.
- Use a link only when you got it from a search result or a page you opened in this conversation, and check that its title is the thing you mean. Never type a link or a video id from memory and never make one up: a wrong link leaves the question empty on the screen.
- Video and music: YouTube ("audioSourceType":"youtube", "youtubeVideoId" set to the full watch link). Prefer official uploads (the channel of the artist or studio, or the "- Topic" audio): they stay online and allow playing outside YouTube.
- Pictures: "imageUrl" with a direct HTTPS link to the image file, best from Wikimedia Commons (https://commons.wikimedia.org/wiki/Special:FilePath/FILE_NAME?width=1280 with the exact file name you found). Never a thumbnail from a search engine (gstatic, bing). Only pictures the question is about, none for decoration, and no album covers, posters or anything else with the title or the name written on it. Add an "imageAlt" that does not give it away.
- Searching is part of this task: if you are able to search, just do it, without asking me first. Only if you have tried and have no way at all to search, and the quiz is built on clips or pictures, do not write it: tell me in one sentence to turn on web search. Otherwise write the quiz without media.`,
    mine: `Pictures, videos and music: only my links
- Attach the links I give (in the list of links or in the extra notes) to the matching questions: "imageUrl" with a short "imageAlt", "audioUrl" or "youtubeVideoId", optionally "audioStartSec" with "audioDurationSec".
- Use ONLY links I supplied; never invent or change one.`,
    none: 'Text questions only: no "imageUrl", "audioUrl" or "youtubeVideoId".',
  },
  music: `Songs
- Every question about a song plays it: "audioSourceType":"youtube", "youtubeMode":"audio" (the covered picture does not give the answer away), "audioStartSec" with "audioDurationSec" of 8-20 seconds. When the players are to name the song or who performs it, add "answerFromClipStart":true.
- Choose the part people recognise: the hook, the signature riff, a famous intro or the chorus. Never silence, a long build-up, applause or a spoken opening. Set "audioStartSec" to where that part begins in the very upload you link; you cannot hear it, so take the time from timed lyrics (for example lrclib.net) or the structure of the song. Start at 0 only when the recording opens straight with that part.
- When the question asks for the title, pick a fragment before the title is sung (intro, riff or verse).
- Never quote lyrics instead of a clip, never describe a song in words instead of playing it and never ask which song some words come from. Ask about what is playing: title, artist, year or the film it comes from, in the question types listed above. If there is no working link for a song, take another song.
- Each song and, where the topic allows, each artist appears once; spread the years and styles.
- A song question looks like this (in the kind you were asked for): {"id":"q1","kind":"ORAL","delivery":"buzzer","text":"What is playing?","options":[],"correctOptionIndex":0,"parts":[{"id":"p1","label":"…","value":"…"}],"audioSourceType":"youtube","youtubeVideoId":"LINK_FROM_SEARCH","youtubeMode":"audio","audioStartSec":48,"audioDurationSec":15,"answerFromClipStart":true}`,
  quality: `Make it a polished quiz, not a list of trivia
- First decide what each question is about, so that the quiz covers different sides of the topic and no two questions test the same thing.
- Write questions that are fun to answer: concrete, unambiguous, one idea each.
- Wrong options are believable, of the same kind and about the same length as the right one.
- Neither the question, its options nor its picture gives the answer away, and no question answers another.
- Do not quote song lyrics or other copyrighted text.`,
  searchException: 'The only exception: the one sentence asking me to turn on web search.',
  checkMedia: 'Every link comes from a search result or a page you opened (or from me) and shows or plays exactly what its question is about; every question about a song has its clip, and in a quiz about music or film every question has a "youtubeVideoId". If one is missing, search for it now.',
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
    LESSON: 'Zasady pokoju: ustaw "suggestedRules":"LESSON" (lekcja: wszyscy odpowiadają na każde pytanie, spokojnie). Wybieraj spokojne pytania z limitami 20-30 sekund, chyba że wyżej podaję inne limity.',
    PARTY: 'Zasady pokoju: ustaw "suggestedRules":"PARTY" (żywa gra ze znajomymi, liczy się pierwsza odpowiedź). Wybieraj krótkie, zabawne pytania z limitami 10-20 sekund, chyba że wyżej podaję inne limity.',
    MELODY: 'Zasady pokoju: ustaw "suggestedRules":"MELODY" (jaka to melodia: odpowiada pierwszy, kto wciśnie buzzer). Jeśli pozwalają na to typy pytań wyżej, większość pytań to "kind":"ORAL" (albo "delivery":"buzzer") z "parts", które prowadzący może ocenić.',
    ELIMINATION: 'Zasady pokoju: ustaw "suggestedRules":"ELIMINATION" (gracze odpowiadają po kolei i tracą życia). Pisz krótkie pytania, na które odpowie jedna osoba.',
    DUEL: 'Zasady pokoju: ustaw "suggestedRules":"DUEL" (dwóch graczy z buzzerem, jedno życie każdy). Pisz krótkie, jednoznaczne pytania.',
    SPRINT: 'Zasady pokoju: ustaw "suggestedRules":"SPRINT" (dużo szybkich pytań). Pisz krótkie pytania z "timeLimit":10, chyba że wyżej podaję inne limity.',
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
    buzzer: 'Niezależnie od tego, co o odpowiadających mówią zasady pokoju: KAŻDE pytanie musi mieć "delivery":"buzzer" (odpowiada na telefonie pierwszy gracz, który wciśnie buzzer). Mogą to być tylko CHOICE, MULTI, TRUE_FALSE, TEXT i ORAL, więc użyj wyłącznie tych typów; przy pytaniach innych niż ORAL ustaw "buzzer":{"wrongPenalty":0.25}.',
    single: 'Niezależnie od tego, co o odpowiadających mówią zasady pokoju: KAŻDE pytanie musi mieć "delivery":"single" (odpowiada jeden wskazany gracz, reszta patrzy), opcjonalnie "single":{"pick":"rotate"}. Nie używaj ORAL.',
  },
  everyone: 'Wszyscy odpowiadają na każde pytanie jednocześnie: nie ustawiaj "delivery", "buzzer" ani "single" (tylko pytania ORAL wymagają "delivery":"buzzer").',
  links: (list) => `Linki, które podaję (użyj ich w pasujących pytaniach, dokładnie tak, jak są zapisane; nie zmieniaj ich):\n${list}`,
  title: (title) => `Użyj dokładnie takiego tytułu quizu: "${title}".`,
  appearance: (icon, color) => `${icon ? `Ustaw "icon":"${icon}". ` : ''}${color ? `Ustaw "color":"${color}". ` : ''}${icon && color ? '' : `Wybierz też ${icon ? '"color"' : color ? '"icon"' : '"icon" i "color"'} pasujące do tematu.`}`.trim(),
  avoid: (text) => `Unikaj: ${text}`,
  counts: (list) => `Typy pytań i ich liczba: ${list}. Wymieszaj je w kolejności quizu.`,
  searchFirst: 'NAJPIERW WYSZUKAJ W SIECI. To quiz, który gra i pokazuje: zanim napiszesz pytania, znajdź w wyszukiwarce nagrania i zdjęcia, a pytania ułóż wokół tego, co znalazłeś. Przy temacie muzycznym lub filmowym KAŻDE pytanie ma "youtubeVideoId" z wyniku wyszukiwania. Quiz muzyczny z samym tekstem jest błędny.',
  media: {
    find: `Zdjęcia, filmy i muzyka: znajdź je sam
- Wyszukaj w sieci zdjęcia, filmy i muzykę, dzięki którym pytania będą lepsze, i dołącz je. Nie czekaj, aż przyślę linki. Każde pytanie o piosenkę, dźwięk, scenę z filmu, obraz, miejsce, zwierzę albo twarz ma swój klip lub zdjęcie.
- Użyj linku tylko wtedy, gdy masz go z wyniku wyszukiwania albo strony otwartej w tej rozmowie, i sprawdź, czy jej tytuł to właśnie to, o co chodzi. Nigdy nie wpisuj linku ani id filmu z pamięci i niczego nie zmyślaj: błędny link zostawia na ekranie puste pytanie.
- Filmy i muzyka: YouTube ("audioSourceType":"youtube", w "youtubeVideoId" pełny link do filmu). Wybieraj oficjalne publikacje (kanał wykonawcy lub studia albo nagranie „- Topic”): nie znikają i pozwalają się odtwarzać poza YouTube.
- Zdjęcia: "imageUrl" z bezpośrednim linkiem HTTPS do pliku, najlepiej z Wikimedia Commons (https://commons.wikimedia.org/wiki/Special:FilePath/NAZWA_PLIKU?width=1280 z dokładną nazwą znalezionego pliku). Nigdy miniatura z wyszukiwarki (gstatic, bing). Tylko zdjęcia, o które chodzi w pytaniu, żadnych dla ozdoby, i żadnych okładek płyt, plakatów ani niczego z napisanym tytułem lub nazwiskiem. Dodaj "imageAlt", który jej nie zdradza.
- Wyszukiwanie to część zadania: jeśli możesz szukać w sieci, po prostu szukaj, bez pytania mnie o zgodę. Tylko gdy po próbie okaże się, że w ogóle nie masz jak szukać, a quiz opiera się na klipach lub zdjęciach, nie pisz go: napisz mi jednym zdaniem, żebym włączył wyszukiwanie w sieci. W innym przypadku napisz quiz bez mediów.`,
    mine: `Zdjęcia, filmy i muzyka: tylko moje linki
- Dołącz do pasujących pytań linki, które podaję (na liście linków lub w dodatkowych życzeniach): "imageUrl" z krótkim "imageAlt", "audioUrl" albo "youtubeVideoId", opcjonalnie "audioStartSec" z "audioDurationSec".
- Używaj WYŁĄCZNIE linków podanych przeze mnie; niczego nie wymyślaj ani nie zmieniaj.`,
    none: 'Tylko pytania tekstowe: bez "imageUrl", "audioUrl" i "youtubeVideoId".',
  },
  music: `Piosenki
- Każde pytanie o piosenkę ją odtwarza: "audioSourceType":"youtube", "youtubeMode":"audio" (zasłonięty obraz nie zdradza odpowiedzi), "audioStartSec" z "audioDurationSec" 8-20 sekund. Gdy gracze mają nazwać utwór albo wykonawcę, dodaj "answerFromClipStart":true.
- Wybieraj fragment, po którym ludzie poznają utwór: hook, charakterystyczny riff, słynne intro albo refren. Nigdy ciszy, długiego wstępu, oklasków czy mówionego początku. W "audioStartSec" wpisz moment, w którym ten fragment zaczyna się w dokładnie tym nagraniu, które linkujesz; nie słyszysz go, więc weź czas z tekstu z czasami (np. lrclib.net) albo z budowy utworu. Od 0 zaczynaj tylko wtedy, gdy nagranie otwiera się od razu tym fragmentem.
- Gdy pytanie dotyczy tytułu, wybierz fragment, zanim tytuł zostanie zaśpiewany (intro, riff albo zwrotka).
- Nigdy nie cytuj tekstu piosenki zamiast klipu, nie opisuj jej słowami zamiast ją odtworzyć i nie pytaj, z jakiej piosenki są słowa. Pytaj o to, co gra: tytuł, wykonawcę, rok albo film, z którego pochodzi, w typach pytań wypisanych wyżej. Gdy dla piosenki nie ma działającego linku, wybierz inną.
- Każdy utwór, a jeśli temat pozwala także każdy wykonawca, pojawia się raz; różnicuj lata i style.
- Pytanie o piosenkę wygląda tak (w typie, o który proszę): {"id":"q1","kind":"ORAL","delivery":"buzzer","text":"Co teraz gra?","options":[],"correctOptionIndex":0,"parts":[{"id":"p1","label":"…","value":"…"}],"audioSourceType":"youtube","youtubeVideoId":"LINK_FROM_SEARCH","youtubeMode":"audio","audioStartSec":48,"audioDurationSec":15,"answerFromClipStart":true}`,
  quality: `Zrób dopracowany quiz, a nie listę ciekawostek
- Najpierw ustal, o czym będzie każde pytanie, tak żeby quiz pokazywał różne strony tematu i żadne dwa pytania nie sprawdzały tego samego.
- Pisz pytania, na które przyjemnie się odpowiada: konkretne, jednoznaczne, po jednej myśli.
- Błędne odpowiedzi są wiarygodne, tego samego rodzaju i podobnej długości co poprawna.
- Ani pytanie, ani odpowiedzi, ani zdjęcie nie zdradzają rozwiązania, a żadne pytanie nie odpowiada na inne.
- Nie cytuj tekstów piosenek ani innych utworów chronionych prawem autorskim.`,
  searchException: 'Jedyny wyjątek: to jedno zdanie z prośbą o włączenie wyszukiwania w sieci.',
  checkMedia: 'Każdy link pochodzi z wyniku wyszukiwania albo otwartej strony (lub ode mnie) i pokazuje lub odtwarza dokładnie to, o co chodzi w pytaniu; każde pytanie o piosenkę ma swój klip, a w quizie o muzyce lub filmie każde pytanie ma "youtubeVideoId". Jeśli któregoś brakuje, wyszukaj go teraz.',
};

export const PROMPT_HINTS: Record<Locale, Hints> = { en: EN, pl: PL };
