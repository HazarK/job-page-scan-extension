// Small text helpers shared by Facts and Verdict logic.

const L = '[\\p{L}\\p{N}_]';

export const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&');

/** Whole-word pattern for a Keyword. "*" is a wildcard for word endings (Entwickler*). */
export function termPattern(term) {
  const body = escapeRe(term.trim()).replace(/\\\*/g, `${L}*`);
  return `(?<!${L})${body}(?!${L})`;
}

export const termRegex = (term, flags = 'iu') => new RegExp(termPattern(term), flags);

/** Split page text into tidy lines / sentences. */
export function toLines(text) {
  return text
    .split(/\n+/)
    .flatMap((l) => l.split(/(?<=[.!?;])\s+(?=[A-ZÄÖÜ])/))
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter((l) => l.length > 1);
}

/** Short snippet of a line, centred on the first match of re. */
export function around(line, re, len = 170) {
  if (line.length <= len) return line;
  const m = line.match(re);
  const at = m ? m.index : 0;
  const start = Math.max(0, at - 60);
  const end = Math.min(line.length, start + len);
  return (start > 0 ? '…' : '') + line.slice(start, end) + (end < line.length ? '…' : '');
}

export function firstLine(lines, re) {
  for (const l of lines) if (re.test(l)) return around(l, re);
  return null;
}

/** Lower-case and strip accents, for loose place-name comparison. */
export const fold = (s) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');

const WORD_NUMS = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  ein: 1, eins: 1, einem: 1, einen: 1, zwei: 2, drei: 3, vier: 4, 'fünf': 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10,
};
const WORD_NUM_RE = new RegExp(`(?<!${L})(${Object.keys(WORD_NUMS).join('|')})(?!${L})`, 'giu');

/** "three years" -> "3 years" */
export const wordsToDigits = (s) => s.replace(WORD_NUM_RE, (w) => String(WORD_NUMS[w.toLowerCase()]));
