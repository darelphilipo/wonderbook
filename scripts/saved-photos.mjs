/**
 * Helpers for the photo lists in content/photo-lists. A topic's Wikipedia page
 * also shows loosely related pictures (a parrot on the Digestion page), so only
 * photos that name the topic count. Plain functions, no packages.
 */

/** Words that say how a picture was made, or fit nearly every topic. */
const PLAIN_WORDS = new Set(
  `and the how what why your you work works kid kids life around world many with from
  human model models anatomical anatomy microscope electron macro section museum system
  sense view landscape photo aerial surface book food culture education cuisine games
  festival list night blue large ancient getting children childrens`.split(/\s+/),
);

/** "digestion" and "digestive" both become "digest". Short words stay whole. */
function stem(word) {
  if (word.length <= 6) return word.replace(/s$/, '');
  return word.slice(0, Math.max(5, word.length - 3));
}

function wordsOf(text) {
  return String(text ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f'’]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/);
}

export function topicStems(topic) {
  const text = [topic.title, topic.en_wiki, topic.media_query].flat().join(' ');
  return [
    ...new Set(
      wordsOf(text)
        .filter((word) => (word.length > 2 || word === '3d') && !PLAIN_WORDS.has(word))
        .map(stem),
    ),
  ];
}

export function isOnTopic(page, stems) {
  // From a Commons category chosen by hand for this topic.
  if (page.fits) return true;
  const meta = page.imageinfo?.[0]?.extmetadata ?? {};
  const words = wordsOf(
    `${page.title} ${meta.ImageDescription?.value ?? ''} ${meta.Categories?.value ?? ''}`,
  );
  return stems.some((start) => words.some((word) => word.startsWith(start)));
}

/**
 * The picker blocks words like "blood" and "3D" for every topic. A topic about
 * that very thing may use its own word, and only that word.
 */
const OWN_WORDS = {
  blood: /\bblood\b/gi,
  'beating-heart': /\bblood\b/gi,
  'germs-and-immune-system': /\bblood\b/gi,
  '3d-printers': /\b3d\b/gi,
  'money-around-the-world': /\b(currency|banknote)\b/gi,
};

export function withoutOwnWords(text, topicId) {
  const own = Object.hasOwn(OWN_WORDS, topicId) ? OWN_WORDS[topicId] : null;
  return own ? text.replace(own, ' ') : text;
}
