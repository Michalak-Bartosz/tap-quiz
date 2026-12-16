/** The wording of the AI prompt that depends on the person's choices: kinds, rules, who answers and media. English and Polish. */
import type { AutoKind } from '../domain';
import type { Locale } from '../i18n';
import type { RoomPresetId } from '../game/rulePresetIds';

/** The question types the prompt can ask for: the five that everybody answers, and the spoken one (the first to buzz in answers aloud). */
export type PromptKind = AutoKind | 'ORAL';
export const PROMPT_KINDS: readonly PromptKind[] = ['CHOICE', 'TRUE_FALSE', 'ORDERING', 'SLIDER', 'TEXT', 'ORAL'];
/** Who answers, when not everybody. */
export type PromptDelivery = 'buzzer' | 'single';
export const PROMPT_DELIVERIES: readonly PromptDelivery[] = ['buzzer', 'single'];
/** `auto`: the assistant picks (or leaves out) `suggestedRules`; `none`: the quiz suggests nothing. */
export type PromptRules = 'auto' | 'none' | RoomPresetId;

type Hints = {
  kinds: Record<PromptKind, string>;
  rules: Record<PromptRules, string>;
  deliveries: Record<PromptDelivery, string>;
  media: string;
  music: string;
  look: string;
};

const EN: Hints = {
  kinds: {
    CHOICE: 'CHOICE: 2-4 options, one correct; vary its position',
    TRUE_FALSE: 'TRUE_FALSE: a statement with exactly two options ("True"/"False")',
    ORDERING: 'ORDERING: 2-4 items listed in the correct order (the app shuffles them)',
    SLIDER: 'SLIDER: a numeric answer with "slider" {min,max,step,correct,tolerance}, options []',
    TEXT: 'TEXT: a short free answer with "acceptedAnswers" (synonyms), options []',
    ORAL: 'ORAL: answered aloud by the first player to buzz in, so "delivery":"buzzer", options [] and "parts" with what the host judges (label + value, e.g. Artist / Title; visibility "hidden", "hint" or "shown")',
  },
  rules: {
    auto: 'Room rules: set "suggestedRules" to the preset that fits this quiz best (LESSON, PARTY, MELODY, ELIMINATION, DUEL or SPRINT), or leave it out when none clearly fits.',
    none: 'Do not set "suggestedRules".',
    LESSON: 'Room rules: set "suggestedRules":"LESSON" (a classroom: everybody answers every question, calmly). Use CHOICE, TRUE_FALSE, TEXT and ORDERING with 20-30 second limits.',
    PARTY: 'Room rules: set "suggestedRules":"PARTY" (a lively game for friends, the first answer counts). Use short, fun CHOICE and TRUE_FALSE questions with 10-20 second limits.',
    MELODY: 'Room rules: set "suggestedRules":"MELODY" (name that tune: the first to buzz in answers). Make most questions "kind":"ORAL" (or "delivery":"buzzer"), with "parts" that the host can judge.',
    ELIMINATION: 'Room rules: set "suggestedRules":"ELIMINATION" (players answer one at a time and lose lives). Write at least 15 short questions that one player can answer alone (CHOICE, TRUE_FALSE, TEXT); no clips.',
    DUEL: 'Room rules: set "suggestedRules":"DUEL" (two players buzz in, one life each). Write short, unambiguous CHOICE, TRUE_FALSE or TEXT questions.',
    SPRINT: 'Room rules: set "suggestedRules":"SPRINT" (many fast questions, 10 seconds each). Use short TRUE_FALSE and CHOICE questions with "timeLimit":10.',
  },
  deliveries: {
    buzzer: 'About a quarter of the questions should be "delivery":"buzzer" (the first player to buzz in answers on their phone); only CHOICE, TRUE_FALSE and TEXT can, and set "buzzer":{"wrongPenalty":0.25} on them.',
    single: 'About a quarter of the questions should be "delivery":"single" (one picked player answers while the others watch); any kind but ORAL, optionally "single":{"pick":"rotate"}.',
  },
  media: 'Media: attach the links I give in the extra notes to the matching questions (imageUrl with a short imageAlt, audioUrl or youtubeVideoId; optionally audioStartSec and audioEndSec or audioDurationSec). Use ONLY links I supplied; never invent any.',
  music: 'Music: for a clip of a song use "audioSourceType":"youtube" with "youtubeMode":"audio" (so the picture does not give the answer away), a clip of 5-20 seconds ("audioStartSec" and "audioDurationSec") and "answerFromClipStart":true. Ask for the title or artist as TEXT, or as ORAL with "parts".',
  look: 'Also choose an "icon" and a "color" that suit the topic.',
};

const PL: Hints = {
  kinds: {
    CHOICE: 'CHOICE: 2-4 odpowiedzi, jedna poprawna; zmieniaj jej pozycję',
    TRUE_FALSE: 'TRUE_FALSE: twierdzenie i dokładnie dwie opcje ("Prawda"/"Fałsz")',
    ORDERING: 'ORDERING: 2-4 elementy w poprawnej kolejności (aplikacja je pomiesza)',
    SLIDER: 'SLIDER: odpowiedź liczbowa z obiektem "slider" {min,max,step,correct,tolerance}, options []',
    TEXT: 'TEXT: krótka odpowiedź tekstowa z "acceptedAnswers" (synonimy), options []',
    ORAL: 'ORAL: odpowiedź ustna pierwszego gracza, który wciśnie buzzer, więc "delivery":"buzzer", options [] i "parts" z tym, co ocenia prowadzący (label + value, np. Wykonawca / Tytuł; visibility "hidden", "hint" albo "shown")',
  },
  rules: {
    auto: 'Zasady pokoju: ustaw "suggestedRules" na zestaw, który najlepiej pasuje do quizu (LESSON, PARTY, MELODY, ELIMINATION, DUEL albo SPRINT), albo pomiń pole, gdy żaden wyraźnie nie pasuje.',
    none: 'Nie ustawiaj "suggestedRules".',
    LESSON: 'Zasady pokoju: ustaw "suggestedRules":"LESSON" (lekcja: wszyscy odpowiadają na każde pytanie, spokojnie). Użyj CHOICE, TRUE_FALSE, TEXT i ORDERING z limitami 20-30 sekund.',
    PARTY: 'Zasady pokoju: ustaw "suggestedRules":"PARTY" (żywa gra ze znajomymi, liczy się pierwsza odpowiedź). Użyj krótkich, zabawnych pytań CHOICE i TRUE_FALSE z limitami 10-20 sekund.',
    MELODY: 'Zasady pokoju: ustaw "suggestedRules":"MELODY" (jaka to melodia: odpowiada pierwszy, kto wciśnie buzzer). Większość pytań to "kind":"ORAL" (albo "delivery":"buzzer") z "parts", które prowadzący może ocenić.',
    ELIMINATION: 'Zasady pokoju: ustaw "suggestedRules":"ELIMINATION" (gracze odpowiadają po kolei i tracą życia). Napisz co najmniej 15 krótkich pytań, na które odpowie jedna osoba (CHOICE, TRUE_FALSE, TEXT); bez klipów.',
    DUEL: 'Zasady pokoju: ustaw "suggestedRules":"DUEL" (dwóch graczy z buzzerem, jedno życie każdy). Napisz krótkie, jednoznaczne pytania CHOICE, TRUE_FALSE lub TEXT.',
    SPRINT: 'Zasady pokoju: ustaw "suggestedRules":"SPRINT" (dużo szybkich pytań, po 10 sekund). Użyj krótkich pytań TRUE_FALSE i CHOICE z "timeLimit":10.',
  },
  deliveries: {
    buzzer: 'Około jedna czwarta pytań ma mieć "delivery":"buzzer" (odpowiada na telefonie pierwszy gracz, który wciśnie buzzer); mogą to być tylko CHOICE, TRUE_FALSE i TEXT, z "buzzer":{"wrongPenalty":0.25}.',
    single: 'Około jedna czwarta pytań ma mieć "delivery":"single" (odpowiada jeden wskazany gracz, reszta patrzy); każdy typ poza ORAL, opcjonalnie "single":{"pick":"rotate"}.',
  },
  media: 'Media: do pytań dołącz linki podane w dodatkowych życzeniach (imageUrl z krótkim imageAlt, audioUrl albo youtubeVideoId; opcjonalnie audioStartSec i audioEndSec albo audioDurationSec). Używaj WYŁĄCZNIE linków podanych przeze mnie, niczego nie wymyślaj.',
  music: 'Muzyka: dla fragmentu piosenki użyj "audioSourceType":"youtube" z "youtubeMode":"audio" (obraz nie zdradzi odpowiedzi), fragmentu 5-20 sekund ("audioStartSec" i "audioDurationSec") oraz "answerFromClipStart":true. Pytaj o tytuł lub wykonawcę jako TEXT albo ORAL z "parts".',
  look: 'Wybierz też "icon" i "color" pasujące do tematu.',
};

export const PROMPT_HINTS: Record<Locale, Hints> = { en: EN, pl: PL };
