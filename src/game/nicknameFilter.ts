/**
 * Nickname checks: a word-boundary profanity filter (no Scunthorpe problem) and a confusable-safe duplicate key.
 *
 * Profanity is matched per word, not as a substring of the whole nickname, so real names such as "Dick", "Nazimova",
 * "Scunthorpe", "Kamila" or "Sebastian" pass, while spaced, leet-speak and stretched spellings are still caught.
 * Only a short list of long, unambiguous roots is matched inside longer words ("fuckyou", "xXkurwaXx").
 */

const CONFUSABLES: Record<string, string> = {
  // Cyrillic and Greek lookalikes of Latin letters
  а: 'a', в: 'b', с: 'c', е: 'e', н: 'h', і: 'i', ј: 'j', к: 'k', м: 'm', о: 'o', р: 'p', ѕ: 's', т: 't', у: 'y', х: 'x',
  α: 'a', β: 'b', ε: 'e', η: 'n', ι: 'i', κ: 'k', μ: 'u', ν: 'v', ο: 'o', ρ: 'p', τ: 't', υ: 'u', χ: 'x', ϲ: 'c',
  // Letters that do not decompose
  ł: 'l', ø: 'o', đ: 'd', ß: 's', ı: 'i',
};

const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '@': 'a', '$': 's', '!': 'i', '|': 'i', '€': 'e', '+': 't' };

function stripDiacritics(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '');
}

function foldConfusables(value: string): string {
  return value.replace(/./gu, (char) => CONFUSABLES[char] ?? char);
}

/** NFKC, no invisible characters, lowercase, no accents, lookalike letters mapped to Latin. */
function baseFold(value: string): string {
  return foldConfusables(stripDiacritics(value.normalize('NFKC').replace(/[\p{Cf}]/gu, '')).toLowerCase());
}

/**
 * Key for "is this nickname already taken": ignores case, accents, spacing, invisible characters and Cyrillic/Greek
 * lookalikes, so "Ola", "ОLА" (Cyrillic) and "o l a" count as the same name.
 */
export function nicknameKey(nickname: string): string {
  return baseFold(nickname).replace(/[\s._\-]+/g, '');
}

/** Each letter may be stretched ("fuuuck"); the word as a whole must still match. */
const stretch = (word: string): string => [...word].map((char) => `${char}+`).join('');
const group = (words: string[]): string => words.map(stretch).join('|');

const EN_SUFFIX = '(?:s|es|ed|er|ers|ing|y)?';
const EN_WORDS = [
  'fuck', 'shit', 'bitch', 'cunt', 'pussy', 'asshole', 'whore', 'slut', 'dickhead', 'bastard', 'cock', 'twat', 'wanker',
  'faggot', 'fag', 'nigger', 'nigga', 'nazi', 'motherfucker', 'bullshit',
];
// Only words that are real names or common words without a suffix.
const EN_EXACT_ONLY = ['nigger', 'nigga', 'nazi', 'fag', 'cock', 'twat'];
const EN_INFLECTED = EN_WORDS.filter((word) => !EN_EXACT_ONLY.includes(word));

const PL_PREFIXES = ['kurw', 'chuj', 'huj', 'pierdol', 'pierdal', 'jebi', 'jeban', 'jebac', 'jebn', 'pizd', 'skurw', 'spierdal', 'dziwk', 'cipk', 'ssij'];
const PL_EXACT = ['dupek', 'dupki', 'szmata', 'szmaty', 'szmato', 'pedal', 'pedaly', 'kutas', 'kutasy', 'cipa', 'cipy'];

const WORD_END_RE = new RegExp(
  `^(?:(?:(?:${group(EN_INFLECTED)})${EN_SUFFIX}|(?:${group(EN_EXACT_ONLY)})s?|(?:${group(PL_EXACT)}))$|(?:${group(PL_PREFIXES)}))`,
  'u',
);

/** Long, unambiguous roots caught even inside a longer word without separators. */
const STRONG_ROOTS = ['fuck', 'kurw', 'pierdol', 'pizd', 'chuj', 'nigger', 'nigga', 'motherfuck', 'bitch', 'asshole'];
const STRONG_RE = new RegExp(group(STRONG_ROOTS), 'u');

function variantsOf(token: string): string[] {
  const letters = token.replace(/[^a-z]/g, '');
  const leet = token.replace(/[0-9@$!|€+]/g, (char) => LEET[char] ?? char).replace(/[^a-z]/g, '');
  return [letters, leet].filter(Boolean);
}

function tokenize(nickname: string): string[] {
  // Split CamelCase before lowercasing so "FuckYou" becomes two words.
  const spaced = nickname.normalize('NFKC').replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2');
  const tokens = baseFold(spaced).split(/[\s._\-,;:/\\*#~^()[\]{}<>=&%?'"`]+/u).filter(Boolean);
  // "f u c k" / "f_u_c_k": join runs of single characters into one word.
  const merged: string[] = [];
  let run = '';
  for (const token of tokens) {
    if ([...token].length === 1) { run += token; continue; }
    if (run) { merged.push(run); run = ''; }
    merged.push(token);
  }
  if (run) merged.push(run);
  return merged;
}

/** True when the nickname contains a blocked word (whole-word match; leet, accents, spacing and stretching are folded). */
export function containsProfanity(nickname: string): boolean {
  const tokens = tokenize(nickname);
  for (const token of [...tokens, tokens.join('')]) {
    for (const variant of variantsOf(token)) {
      if (WORD_END_RE.test(variant) || STRONG_RE.test(variant)) return true;
    }
  }
  return false;
}

type GraphemeSegmenter = new (locale?: string, options?: { granularity: 'grapheme' }) => { segment(text: string): Iterable<{ segment: string }> };

/** The avatar initial: the first user-perceived character (an emoji or a family emoji stays whole), upper-cased. */
export function nicknameInitial(nickname: string): string {
  const Segmenter = (Intl as unknown as { Segmenter?: GraphemeSegmenter }).Segmenter;
  const first = Segmenter
    ? [...new Segmenter(undefined, { granularity: 'grapheme' }).segment(nickname)][0]?.segment
    : Array.from(nickname)[0];
  return (first ?? '').toUpperCase();
}
