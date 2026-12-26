#!/usr/bin/env node
/**
 * Plain Node checks for Read Aloud text helpers (T5b-3a-1).
 *
 * Runs `splitSentences`, `toSpoken` and `buildSpeech` over every bundled
 * story at both reading levels. No phone, browser or speech plugin needed.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildSpeech,
  splitSentences,
  toSpoken,
} from '../src/content/speechText.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pack = JSON.parse(
  fs.readFileSync(path.join(root, 'public/packs/starter/articles.json'), 'utf8'),
);
const articles = Array.isArray(pack.articles) ? pack.articles : [];

let failures = 0;
function check(condition, message) {
  if (!condition) {
    console.error(`FAIL: ${message}`);
    failures += 1;
  }
}

function sectionsFor(article, text) {
  const headings = (article.chunk_headings ?? [])
    .map((heading) => String(heading).trim())
    .filter(Boolean);
  const paragraphs = String(text)
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
  const sections = paragraphs.map((paragraph, index) => ({
    heading: headings[index] ?? '',
    text: paragraph,
  }));
  if (sections.length === 0) sections.push({ text: String(text) });
  return sections;
}

// 1. splitSentences keeps every character and never makes empty sentences.
let sentenceCount = 0;
let longest = 0;
for (const article of articles) {
  for (const [level, text] of [
    ['explorer', article.body],
    ['scholar', article.scholarBody],
  ]) {
    const pieces = splitSentences(text);
    check(
      pieces.join('') === text,
      `${article.id} ${level}: split sentences changed the text`,
    );
    for (const piece of pieces) {
      sentenceCount += 1;
      longest = Math.max(longest, piece.length);
      if (piece.trim().length === 0) {
        check(false, `${article.id} ${level}: empty sentence piece`);
      }
    }
  }
}
// No fixed totals here: stories are added all the time.
check(articles.length > 0, 'no stories found');
check(
  sentenceCount > articles.length * 10,
  `expected over 10 sentences a story, got ${sentenceCount}`,
);
check(longest <= 300, `a sentence is ${longest} letters long, so a split was missed`);
check(splitSentences('T. rex was big. It ate meat.').join('') === 'T. rex was big. It ate meat.');
check(
  splitSentences('T. rex was big. It ate meat.').length === 2,
  'T. rex must not split after the single letter',
);
check(
  splitSentences('S. fatalis had long teeth. It was a cat.').length === 2,
  'S. fatalis must not split after the single letter',
);

// 2. toSpoken conversion cases.
const spokenCases = [
  ['T. rex had a big skull.', 'T rex had a big skull.'],
  ['S. fatalis and Q. lawsoni and V. mongoliensis.', 'S fatalis and Q lawsoni and V mongoliensis.'],
  ['-201 degrees', 'minus 201 degrees'],
  [
    'Neptune is about -201 degrees C, making it cold.',
    'Neptune is about minus 201 degrees Celsius, making it cold.',
  ],
  ['It was 21,196.18 km long.', 'It was 21,196.18 kilometers long.'],
  ['1 km', '1 kilometer'],
  ['2 km', '2 kilometers'],
  ['1 m', '1 meter'],
  ['2 m', '2 meters'],
  ['1 cm', '1 centimeter'],
  ['2 cm', '2 centimeters'],
  ['1 mm', '1 millimeter'],
  ['2 mm', '2 millimeters'],
  ['1 kg', '1 kilogram'],
  ['2 kg', '2 kilograms'],
  ['1 km/h', '1 kilometer per hour'],
  ['2 km/h', '2 kilometers per hour'],
  ['1%', '1 percent'],
  ['20%', '20 percent'],
  ['2 degrees C', '2 degrees Celsius'],
  ['In 776 BC and 106 AD.', 'In 776 B C and 106 A D.'],
  ['By the 3rd century AD, it was old.', 'By the 3rd century A D, it was old.'],
  ['NASA and UNESCO study DNA.', 'NASA and UNESCO study DNA.'],
  ['Moai statues', 'moh eye statues'],
  ['Chicxulub crater', 'cheek shoe loob crater'],
  ['Quetzalcoatlus flew.', 'ket sahl koh at luss flew.'],
  ['Therizinosaurus had claws.', 'thair ih zeen oh sore us had claws.'],
];
for (const [input, expected] of spokenCases) {
  const actual = toSpoken(input);
  check(
    actual === expected,
    `toSpoken(${JSON.stringify(input)}) = ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`,
  );
}
check(toSpoken('moais') === 'moais', 'whole-word list must not touch "moais"');
check(
  toSpoken('mid-16th century and 1990-2000') ===
    'mid-16th century and 1990-2000',
  'hyphenated words and number ranges must not become minus',
);
check(toSpoken('1 million years') === '1 million years', 'm inside million must stay');

// 3. buildSpeech covers every story at both levels.
const LEFT_UNIT =
  /\d[\d,]*(?:\.\d+)?\s*(?:km\/h|km|cm|mm|kg|m|%|degrees C)(?![\w/])/;
let speechItems = 0;
let titles = 0;
let headings = 0;
let bodyItems = 0;

for (const article of articles) {
  for (const [level, text] of [
    ['explorer', article.body],
    ['scholar', article.scholarBody],
  ]) {
    const sections = sectionsFor(article, text);
    const items = buildSpeech(article.title, sections);
    check(items.length > 0, `${article.id} ${level}: empty speech list`);
    const first = items[0];
    check(
      first?.kind === 'title' && first.sentence === article.title.trim(),
      `${article.id} ${level}: speech list must start with title`,
    );
    check(
      first?.spoken === toSpoken(article.title),
      `${article.id} ${level}: title spoken text mismatch`,
    );
    check(first?.section === -1, `${article.id} ${level}: title section must be -1`);

    const expectedHeadings = sections
      .map((section, sectionIndex) =>
        section.heading ? `${sectionIndex}:${section.heading}` : null,
      )
      .filter(Boolean);
    const actualHeadings = items
      .filter((item) => item.kind === 'heading')
      .map((item) => `${item.section}:${item.sentence}`);
    check(
      JSON.stringify(actualHeadings) === JSON.stringify(expectedHeadings),
      `${article.id} ${level}: heading speech items mismatch`,
    );
    sections.forEach((section, sectionIndex) => {
      const expectedSentences = splitSentences(section.text).map((piece) =>
        piece.trim(),
      );
      const actualSentences = items
        .filter(
          (item) =>
            item.kind === 'body' && item.section === sectionIndex,
        )
        .map((item) => item.sentence);
      check(
        JSON.stringify(actualSentences) === JSON.stringify(expectedSentences),
        `${article.id} ${level}: body sentences mismatch in section ${sectionIndex}`,
      );
    });

    for (const item of items) {
      speechItems += 1;
      if (item.kind === 'title') titles += 1;
      if (item.kind === 'heading') headings += 1;
      if (item.kind === 'body') bodyItems += 1;
      check(
        typeof item.sentence === 'string' && item.sentence.trim().length > 0,
        `${article.id} ${level}: empty sentence in speech list`,
      );
      check(
        typeof item.spoken === 'string' && item.spoken.trim().length > 0,
        `${article.id} ${level}: empty spoken text in speech list`,
      );
      check(
        item.spoken === toSpoken(item.sentence),
        `${article.id} ${level}: spoken text must come from toSpoken`,
      );
      check(
        !LEFT_UNIT.test(item.spoken),
        `${article.id} ${level}: unit left after a number in "${item.spoken}"`,
      );
    }
  }
}

const expectedHeadings = articles.reduce(
  (sum, article) =>
    sum +
    [article.body, article.scholarBody].reduce(
      (count, text) =>
        count +
        sectionsFor(article, text).filter((section) => section.heading).length,
      0,
    ),
  0,
);
check(
  titles === articles.length * 2,
  `expected one title per story and level, got ${titles}`,
);
check(
  headings === expectedHeadings,
  `expected ${expectedHeadings} heading items, got ${headings}`,
);
check(
  bodyItems === sentenceCount,
  `expected ${sentenceCount} body items, got ${bodyItems}`,
);

const rex = articles.find((article) => article.id === 'tyrannosaurus-rex');
const rexSpeech = buildSpeech(rex.title, sectionsFor(rex, rex.body));
const rexSentence = rexSpeech.find((item) =>
  item.sentence.startsWith('T. rex had a big skull'),
);
check(
  rexSentence?.spoken.startsWith('T rex had a big skull'),
  'T. rex sentence must be spoken as "T rex"',
);

const wall = articles.find((article) => article.id === 'great-wall');
const wallSpeech = buildSpeech(wall.title, sectionsFor(wall, wall.scholarBody));
const lengthItem = wallSpeech.find((item) => item.sentence.includes('21,196.18 km'));
check(
  lengthItem?.spoken.includes('21,196.18 kilometers'),
  '21,196.18 km must be spoken as "21,196.18 kilometers"',
);

const neptune = articles.find(
  (article) => article.id === 'neptune-diamond-rain',
);
const neptuneSpeech = buildSpeech(
  neptune.title,
  sectionsFor(neptune, neptune.scholarBody),
);
const coldItem = neptuneSpeech.find((item) => item.sentence.includes('-201 degrees'));
check(
  coldItem?.spoken.includes('minus 201 degrees Celsius'),
  '-201 degrees C must be spoken as "minus 201 degrees Celsius"',
);

if (failures > 0) {
  console.error(`\ntest-speech-text: ${failures} failure(s)`);
  process.exit(1);
}
console.log(
  `test-speech-text: OK (${articles.length} stories, ${sentenceCount} sentences, ${speechItems} speech items)`,
);
