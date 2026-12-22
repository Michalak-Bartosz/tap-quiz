/** The Master stores names in 12 bytes. */
const NAME_BYTES = 12;

/** A name as the Master can keep it: no quotes, backslashes or control characters, cut at a whole letter to 12 bytes. */
export function deviceName(name: string): string {
  const encoder = new TextEncoder();
  let result = '';
  let bytes = 0;
  // Composed first, so a letter is not cut from its accent.
  for (const letter of name.normalize('NFC').replace(/["\\\p{Cc}]/gu, '').trim()) {
    bytes += encoder.encode(letter).length;
    if (bytes > NAME_BYTES) break;
    result += letter;
  }
  return result.trim();
}
