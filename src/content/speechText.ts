/**
 * T5b-3a-1: plain text helpers for Read Aloud.
 *
 * No React and no speech plugin here, so every rule can be checked on all
 * bundled stories in Node. `splitSentences` keeps every character of the
 * original text (so sentence spans never change the story); `toSpoken`
 * produces the voice-only wording with units, one-letter names and era
 * letters spelled the way a kid expects to hear them.
 */

/** One story section: an optional short heading and its body text. */
export type SpeechSection = {
  heading?: string;
  text: string;
};

export type SpeechKind = 'title' | 'heading' | 'body';

/** One item the voice reads, in order, with the section it belongs to. */
export type SpeechItem = {
  /** Section index; `-1` is the story title. */
  section: number;
  /** Display/original sentence text, trimmed. */
  sentence: string;
  /** Voice-only text after `toSpoken`; never shown. */
  spoken: string;
  kind: SpeechKind;
};

/**
 * Splits text after `.`, `!` or `?` (plus any closing quote or bracket) when
 * a space and then a capital letter, digit or opening quote follows. It never
 * splits after a single capital letter (`T. rex`, `S. fatalis`), and the
 * pieces joined back together are exactly the input text.
 */
export function splitSentences(text: string): string[] {
  if (typeof text !== 'string' || text.length === 0) return [];
  const sentence =
    /[\s\S]*?(?:[.!?]+["\u2019\u201d)]*(?=\s+["\u2018\u201c(]?[A-Z0-9])(?<!\b[A-Z]\.)\s+|$)/g;
  const pieces: string[] = [];
  for (const match of text.matchAll(sentence)) {
    if (match[0].trim().length > 0) pieces.push(match[0]);
  }
  return pieces;
}

/** Whole-word spoken forms agreed for the first stories (case-insensitive). */
const SAY_IT_LIKE_THIS: ReadonlyArray<readonly [string, string]> = [
  ['moai', 'moh eye'],
  ['Chicxulub', 'cheek shoe loob'],
  ['Quetzalcoatlus', 'ket sahl koh at luss'],
  ['Therizinosaurus', 'thair ih zeen oh sore us'],
];

const SAY_IT_REGEX = new RegExp(
  `\\b(${SAY_IT_LIKE_THIS.map(([word]) => word).join('|')})\\b`,
  'gi',
);
const SAY_IT_MAP = new Map(
  SAY_IT_LIKE_THIS.map(([word, spoken]) => [word.toLowerCase(), spoken]),
);

type UnitForms = {
  one: string;
  many: string;
};

const UNIT_FORMS: Readonly<Record<string, UnitForms>> = {
  'km/h': { one: 'kilometer per hour', many: 'kilometers per hour' },
  km: { one: 'kilometer', many: 'kilometers' },
  cm: { one: 'centimeter', many: 'centimeters' },
  mm: { one: 'millimeter', many: 'millimeters' },
  kg: { one: 'kilogram', many: 'kilograms' },
  m: { one: 'meter', many: 'meters' },
  '%': { one: 'percent', many: 'percent' },
  'degrees C': { one: 'degree Celsius', many: 'degrees Celsius' },
};

const UNIT_REGEX =
  /(\d[\d,]*(?:\.\d+)?)(\s*)(degrees C|km\/h|km|cm|mm|kg|m|%)(?![A-Za-z0-9/])/g;

function replaceUnits(text: string): string {
  return text.replace(
    UNIT_REGEX,
    (whole, number: string, _space: string, unit: string) => {
      const forms = UNIT_FORMS[unit];
      if (!forms) return whole;
      const value = Number(number.replace(/,/g, ''));
      return `${number} ${value === 1 ? forms.one : forms.many}`;
    },
  );
}

/**
 * Wording sent to the voice only. Units after a number are written in full,
 * a leading minus is "minus", one-letter genus names lose their dot, `BC`
 * and `AD` after a number are spelled as letters, and the short agreed
 * pronunciation list is applied to whole words. Acronyms such as NASA,
 * UNESCO and DNA are left alone.
 */
export function toSpoken(sentence: string): string {
  if (typeof sentence !== 'string' || sentence.length === 0) return '';
  let text = sentence;

  // -201 degrees -> minus 201 degrees (never touch hyphenated words/ranges).
  text = text.replace(/(^|[\s([{"'\u2018\u201c])-(?=\d)/g, '$1minus ');
  text = replaceUnits(text);

  // T. rex / S. fatalis -> T rex / S fatalis, and the same for other
  // one-letter genus names.
  text = text.replace(/\b([A-Z])\.\s*(?=[a-z])/g, '$1 ');

  // BC always as two letters; AD after a number (including an ordinal
  // century) so it is never read as the word "ad".
  text = text.replace(/\bBC\b/g, 'B C');
  text = text.replace(
    /(\b\d+(?:st|nd|rd|th)?(?:\s+century)?\s+)AD\b/g,
    '$1A D',
  );

  // Small pronunciation list, whole words only.
  text = text.replace(SAY_IT_REGEX, (word) => {
    return SAY_IT_MAP.get(word.toLowerCase()) ?? word;
  });

  return text;
}

/**
 * Builds the ordered speech list for one story: title first, then each
 * section heading and every body sentence in reading order.
 */
export function buildSpeech(
  title: string,
  sections: readonly SpeechSection[],
): SpeechItem[] {
  const items: SpeechItem[] = [];
  const cleanTitle = typeof title === 'string' ? title.trim() : '';
  if (cleanTitle) {
    items.push({
      section: -1,
      sentence: cleanTitle,
      spoken: toSpoken(cleanTitle),
      kind: 'title',
    });
  }

  sections.forEach((section, index) => {
    const heading =
      typeof section?.heading === 'string' ? section.heading.trim() : '';
    if (heading) {
      items.push({
        section: index,
        sentence: heading,
        spoken: toSpoken(heading),
        kind: 'heading',
      });
    }
    const body = typeof section?.text === 'string' ? section.text : '';
    for (const raw of splitSentences(body)) {
      const sentence = raw.trim();
      if (!sentence) continue;
      items.push({
        section: index,
        sentence,
        spoken: toSpoken(sentence),
        kind: 'body',
      });
    }
  });

  return items;
}
