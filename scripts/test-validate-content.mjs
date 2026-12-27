#!/usr/bin/env node
/**
 * Small fixture test for T14a-3c story-part checks in validate-content.mjs.
 * Loads starter-article-valid.json, applies each bad fixture override, and
 * asserts the validator reports the expected error for that new story part.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  checkAnswerSpread,
  checkShippedIds,
  checkTop10Data,
  countStoryWords,
  factOnlyRepeats,
  findMissingNumberComma,
  findUnsafeWord,
  splitStorySentences,
  validateArticleForTest,
  whyOnlyRepeats,
} from './validate-content.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIXTURES_DIR = path.join(ROOT, 'scripts', 'fixtures');
const BASE_PATH = path.join(FIXTURES_DIR, 'starter-article-valid.json');
const BAD_FIXTURES = [
  'bad-chunk-headings.json',
  'bad-size-it-up.json',
  'bad-weird-but-true.json',
  'bad-guess.json',
  'bad-quiz-questions.json',
  'bad-quiz-slots.json',
  'bad-imperial-unit.json',
  'bad-number-commas.json',
  'bad-number-unit.json',
  'bad-guess-repeat.json',
  'bad-quiz-number.json',
  'bad-search-words-count.json',
  'bad-search-words-digit.json',
  'bad-word-to-know-count.json',
  'bad-us-spelling.json',
  'bad-unknown-explorer-word.json',
  'bad-related-same-shelf.json',
  'bad-more-photos-missing-file.json',
  'bad-more-photos-missing-credit.json',
  'bad-more-photos-three.json',
  'bad-long-sentence.json',
  'bad-curly-quotes.json',
  'bad-easy-unit.json',
  'bad-quiz-answer-length.json',
];

const base = JSON.parse(fs.readFileSync(BASE_PATH, 'utf8'));
const context = {
  pack: 'starter',
  manifestById: new Map([
    ['blue-whale', { category: 'animals' }],
    ['giant-squid', { category: 'animals' }],
    ['narwhal', { category: 'animals' }],
    ['petra', { category: 'history' }],
  ]),
  categories: new Set(['animals']),
  knownIds: new Set(['blue-whale', 'giant-squid', 'narwhal', 'petra']),
  categoryById: new Map([
    ['blue-whale', 'animals'],
    ['giant-squid', 'animals'],
    ['narwhal', 'animals'],
    ['petra', 'history'],
  ]),
  manifestTags: new Set(['ocean', 'giants', 'animal-talk']),
  attributionByArticle: new Map([['blue-whale', { article: 'blue-whale' }]]),
  fileExists: () => false,
};

let failures = 0;

const baseErrors = validateArticleForTest(base, context);
if (baseErrors.length > 0) {
  console.error('valid fixture failed:');
  for (const message of baseErrors) console.error(`  - ${message}`);
  failures += 1;
}

for (const name of BAD_FIXTURES) {
  const fixture = JSON.parse(fs.readFileSync(path.join(FIXTURES_DIR, name), 'utf8'));
  const article = { ...base, ...(fixture.overrides ?? {}) };
  const errors = validateArticleForTest(article, context);
  const matched = errors.some((message) => message.includes(fixture.expected_error));
  if (!matched) {
    console.error(`${name}: expected an error containing "${fixture.expected_error}", got:`);
    for (const message of errors) console.error(`  - ${message}`);
    failures += 1;
  } else {
    console.log(`${name}: OK (caught ${errors.length} error(s))`);
  }
}

// My Body stories may say blood, no other shelf may, and scary words stay out.
for (const [text, body, expected] of [
  ['The heart pumps blood to your body', true, null],
  ['Dead skin cells fall off', true, null],
  ['The heart pumps blood', false, 'blood'],
  ['A bloody nose', true, 'bloody'],
  ['The dead king', true, 'dead'],
]) {
  const found = findUnsafeWord(text, { body })?.toLowerCase() ?? null;
  if (found !== expected) {
    console.error(`unsafe word in "${text}": expected ${expected}, got ${found}`);
    failures += 1;
  }
}

// Only the new shelves may leave out the mystery.
for (const [category, allowed] of [['animals', false], ['body', true]]) {
  const { mystery: _none, ...rest } = base;
  const found = validateArticleForTest({ ...rest, category }, context).some((m) =>
    m.includes('missing mystery'),
  );
  if (found === allowed) {
    console.error(`missing mystery on ${category}: wrong result`);
    failures += 1;
  }
}

// T-SCALE6: 3-6 unique tags drawn from the manifest shared tag list.
const tagCases = [
  {
    name: 'tags: two tags fail',
    tags: ['ocean', 'giants'],
    expected: 'tags must contain 3-6 tags',
  },
  {
    name: 'tags: seven tags fail',
    tags: ['ocean', 'giants', 'animal-talk', 'underwater', 'breathing', 'hearing', 'teeth'],
    expected: 'tags must contain 3-6 tags',
  },
  {
    name: 'tags: tag outside the shared list fails',
    tags: ['ocean', 'giants', 'unknown-tag'],
    expected: 'tag "unknown-tag" is not in the manifest shared tag list',
  },
];
for (const testCase of tagCases) {
  const errors = validateArticleForTest(
    { ...base, tags: testCase.tags },
    context,
  );
  if (!errors.some((message) => message.includes(testCase.expected))) {
    console.error(`${testCase.name}: expected "${testCase.expected}", got:`);
    for (const message of errors) console.error(`  - ${message}`);
    failures += 1;
  }
}
console.log(`tag rule checks: ${tagCases.length} cases checked.`);

// Pack-wide spread rule (T-FIX29): needs 10+ stories, no slot over half.
function makePack(quizSlots, guessSlots) {
  return quizSlots.map((slots, i) => ({
    id: `story-${i}`,
    quiz: slots.map((slot, q) => ({
      prompt: `Question ${i}-${q}?`,
      choices: ['A', 'B', 'C'],
      answer: slot,
    })),
    guess: { question: `Guess ${i}?`, choices: ['A', 'B', 'C'], answer: guessSlots[i] },
  }));
}

const spreadCases = [
  {
    name: 'pack spread: 16 of 30 quiz answers and 6 of 10 guess answers in slot 0',
    quizSlots: [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 1, 2], [2, 1, 2], [1, 1, 2], [1, 2, 2], [1, 2, 2]],
    guessSlots: [0, 0, 0, 0, 0, 0, 1, 1, 2, 2],
    expected: ['16 of 30 quiz answers sit in slot 0', '6 of 10 guess answers sit in slot 0'],
  },
  {
    name: 'pack spread: 5 stories are skipped even when one slot is heavy',
    quizSlots: [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]],
    guessSlots: [0, 0, 0, 0, 0],
    expected: [],
  },
  {
    name: 'pack spread: balanced pack of 10 stories passes',
    quizSlots: [[0, 1, 2], [0, 1, 2], [0, 1, 2], [0, 1, 2], [0, 1, 2], [0, 1, 2], [0, 1, 2], [0, 1, 2], [0, 1, 2], [0, 1, 2]],
    guessSlots: [0, 1, 2, 0, 1, 2, 0, 1, 2, 0],
    expected: [],
  },
];

for (const testCase of spreadCases) {
  const messages = checkAnswerSpread(makePack(testCase.quizSlots, testCase.guessSlots), 'pack:starter');
  for (const needle of testCase.expected) {
    if (!messages.some((message) => message.includes(needle))) {
      console.error(`${testCase.name}: expected "${needle}", got:`);
      for (const message of messages) console.error(`  - ${message}`);
      failures += 1;
    }
  }
  if (testCase.expected.length === 0 && messages.length > 0) {
    console.error(`${testCase.name}: expected no errors, got:`);
    for (const message of messages) console.error(`  - ${message}`);
    failures += 1;
  }
}
console.log(`answer spread checks: ${spreadCases.length} cases checked.`);

// More photos (T-PHOTO1a-1): exact attribution/credit checks and a valid pair.
const extraPhoto = {
  file: 'blue-whale-2.webp',
  alt: 'A blue whale swims beside a small boat',
  caption: 'Small boat beside a whale',
};
const extraAttribution = {
  file: 'public/media/articles/blue-whale-2.webp',
  article: 'blue-whale',
  title: 'Blue whale test photo',
  author: 'NOAA',
  license: 'Public domain',
  source: 'NOAA',
};
const morePhotoCases = [
  {
    name: 'more photos: valid extra photo passes',
    context: {
      ...context,
      fileExists: () => true,
      attributionByFile: new Map([['blue-whale-2.webp', extraAttribution]]),
    },
    photo: extraPhoto,
    expected: [],
  },
  {
    name: 'more photos: missing credit fails even when the file exists',
    context: {
      ...context,
      fileExists: () => true,
      attributionByFile: new Map(),
    },
    photo: extraPhoto,
    expected: ['more_photos[0] missing attribution record'],
  },
  {
    name: 'more photos: missing author fails',
    context: {
      ...context,
      fileExists: () => true,
      attributionByFile: new Map([
        ['blue-whale-2.webp', { ...extraAttribution, author: '' }],
      ]),
    },
    photo: extraPhoto,
    expected: ['more_photos[0] attribution record needs an author and an allowlisted license'],
  },
  {
    name: 'more photos: non-allowlisted license fails',
    context: {
      ...context,
      fileExists: () => true,
      attributionByFile: new Map([
        ['blue-whale-2.webp', { ...extraAttribution, license: 'CC BY-NC 4.0' }],
      ]),
    },
    photo: extraPhoto,
    expected: ['more_photos[0] attribution record needs an author and an allowlisted license'],
  },
];
for (const testCase of morePhotoCases) {
  const errors = validateArticleForTest(
    { ...base, more_photos: [testCase.photo] },
    testCase.context,
  );
  for (const needle of testCase.expected) {
    if (!errors.some((message) => message.includes(needle))) {
      console.error(`${testCase.name}: expected "${needle}", got:`);
      for (const message of errors) console.error(`  - ${message}`);
      failures += 1;
    }
  }
  if (testCase.expected.length === 0 && errors.length > 0) {
    console.error(`${testCase.name}: expected no errors, got:`);
    for (const message of errors) console.error(`  - ${message}`);
    failures += 1;
  }
}
console.log(`more photo checks: ${morePhotoCases.length} cases checked.`);

// T-CU0: new pack stories need a Why/How question hook, and Kids Around the
// World plus new History stories need an "If you were a kid in ..." part.
const newPackContext = { ...context, pack: 'human-body-brain' };
const worldPackContext = { ...context, pack: 'world-wonders-countries' };
const historyContext = {
  ...context,
  pack: 'mega-machines',
  categories: new Set(['animals', 'history']),
  manifestById: new Map([['blue-whale', { category: 'history' }]]),
  categoryById: new Map([
    ['blue-whale', 'history'],
    ['giant-squid', 'animals'],
    ['narwhal', 'animals'],
    ['petra', 'history'],
  ]),
};
const onShelf = (category) => ({
  ...context,
  pack: 'starter',
  categories: new Set([...context.categories, category]),
  manifestById: new Map([...context.manifestById, ['blue-whale', { category }]]),
  categoryById: new Map([...context.categoryById, ['blue-whale', category]]),
});
const newPackCases = [
  {
    name: 'new shelf in the Starter file: the Why/How hook rule still applies',
    article: { ...base, category: 'body', hook: 'What is the biggest animal in the sea?' },
    packContext: onShelf('body'),
    expected: ['hook must start with Why or How'],
  },
  {
    name: 'Kids Around the World in the Starter file: kid life part is required',
    article: { ...base, category: 'world' },
    packContext: onShelf('world'),
    expected: ['chunk_heading part'],
  },
  {
    name: 'new pack: Why/How question hook passes',
    article: base,
    packContext: newPackContext,
    expected: [],
  },
  {
    name: 'new pack: hook must start with Why or How',
    article: { ...base, hook: 'What is the biggest animal in the sea?' },
    packContext: newPackContext,
    expected: ['hook must start with Why or How'],
  },
  {
    name: 'new pack: hook must end with a question mark',
    article: { ...base, hook: 'Why is the blue whale so huge' },
    packContext: newPackContext,
    expected: ['hook must be a question ending with ?'],
  },
  {
    name: 'world pack: missing kid life part fails',
    article: base,
    packContext: worldPackContext,
    expected: ['missing "If you were a kid in <place>"'],
  },
  {
    name: 'world pack: kid life heading passes',
    article: {
      ...base,
      chunk_headings: ['What is it?', 'How does it eat?', 'If you were a kid in Japan'],
    },
    packContext: worldPackContext,
    expected: [],
  },
  {
    name: 'new History story: missing kid life part fails',
    article: { ...base, category: 'history' },
    packContext: historyContext,
    expected: ['missing "If you were a kid in <place>"'],
  },
  {
    name: 'starter pack: other question hooks still pass',
    article: { ...base, hook: 'What is the biggest animal in the sea?' },
    packContext: context,
    expected: [],
  },
];
for (const testCase of newPackCases) {
  const errors = validateArticleForTest(testCase.article, testCase.packContext);
  for (const needle of testCase.expected) {
    if (!errors.some((message) => message.includes(needle))) {
      console.error(`${testCase.name}: expected "${needle}", got:`);
      for (const message of errors) console.error(`  - ${message}`);
      failures += 1;
    }
  }
  if (testCase.expected.length === 0 && errors.length > 0) {
    console.error(`${testCase.name}: expected no errors, got:`);
    for (const message of errors) console.error(`  - ${message}`);
    failures += 1;
  }
}
console.log(`new pack checks: ${newPackCases.length} cases checked.`);

// Number commas (T-FIX31): 5+ digits always need commas, 4 digits only before
// a unit, and years stay as they are.
const numberCommaCases = [
  { text: 'It was built in 1969.', needsComma: false },
  { text: 'The comet comes back in 2061.', needsComma: false },
  { text: 'It is 4,800 km long.', needsComma: false },
  { text: 'It is 150,000,000 km away.', needsComma: false },
  { text: 'It can weigh about 90 kg.', needsComma: false },
  { text: 'It is 4800 km long.', needsComma: true },
  { text: 'It is 4800 meters long.', needsComma: true },
  { text: 'It weighs 120000 kg.', needsComma: true },
  { text: 'It has 1000000 tiny teeth.', needsComma: true },
];

for (const testCase of numberCommaCases) {
  const found = findMissingNumberComma(testCase.text) !== null;
  if (found !== testCase.needsComma) {
    console.error(
      `number commas: "${testCase.text}" expected ${testCase.needsComma ? 'an error' : 'no error'}`,
    );
    failures += 1;
  }
}
console.log(`number comma checks: ${numberCommaCases.length} cases checked.`);

// Shipped story ids (T-SCALE1): saved kid progress is keyed by id, so a renamed
// or removed shipped id fails, and an unlisted new pack id fails.
const shippedIdCases = [
  {
    name: 'shipped ids: matching list passes',
    shippedIds: ['blue-whale', 'giant-squid'],
    packIds: ['blue-whale', 'giant-squid'],
    expected: [],
  },
  {
    name: 'shipped ids: renamed story id fails',
    shippedIds: ['blue-whale', 'giant-squid'],
    packIds: ['blue-whale', 'giant-squid-renamed'],
    expected: [
      'shipped id "giant-squid" is missing from the packs',
      'pack story id "giant-squid-renamed" is not in content/shipped-ids.json',
    ],
  },
  {
    name: 'shipped ids: unlisted new story id fails',
    shippedIds: ['blue-whale', 'giant-squid'],
    packIds: ['blue-whale', 'giant-squid', 'brand-new-story'],
    expected: ['pack story id "brand-new-story" is not in content/shipped-ids.json'],
  },
];

for (const testCase of shippedIdCases) {
  const messages = checkShippedIds(testCase.shippedIds, testCase.packIds);
  for (const needle of testCase.expected) {
    if (!messages.some((message) => message.includes(needle))) {
      console.error(`${testCase.name}: expected "${needle}", got:`);
      for (const message of messages) console.error(`  - ${message}`);
      failures += 1;
    }
  }
  if (testCase.expected.length === 0 && messages.length > 0) {
    console.error(`${testCase.name}: expected no errors, got:`);
    for (const message of messages) console.error(`  - ${message}`);
    failures += 1;
  }
}
console.log(`shipped id checks: ${shippedIdCases.length} cases checked.`);

// Top 10 records (T8a): the shipped file passes, and one broken copy fails
// every rule (count, duplicate, order, missing story, proof text, em dash).
const recordsPath = path.join(ROOT, 'src', 'content', 'records.json');
const recordsData = JSON.parse(fs.readFileSync(recordsPath, 'utf8'));
const starterIndex = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'public', 'packs', 'starter', 'index.json'), 'utf8'),
);
const recordStoryIds = new Set(starterIndex.articles.map((article) => article.id));
const recordsOptions = {
  knownStoryIds: recordStoryIds,
  storyJsonFor: (id) => {
    const file = path.join(ROOT, 'public', 'packs', 'starter', 'stories', `${id}.json`);
    return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  },
  storyTextFor: (id) => {
    const file = path.join(ROOT, 'content', 'sources', `${id}.txt`);
    return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  },
};
const validRecordsErrors = checkTop10Data(recordsData, recordsOptions);
if (validRecordsErrors.length > 0) {
  console.error('top 10 records: shipped file should pass, got:');
  for (const message of validRecordsErrors) console.error(`  - ${message}`);
  failures += 1;
}
const brokenRecords = structuredClone(recordsData);
brokenRecords.lists[0].records[0].story = 'not-a-real-story';
brokenRecords.lists[0].records[1].amount = 99999999999;
brokenRecords.lists[1].records[2].story = brokenRecords.lists[1].records[1].story;
brokenRecords.lists[2].records[0].from = 'not in any story';
brokenRecords.lists[3].title = '10 Long Things \u2014 wow';
brokenRecords.lists[4].records.pop();
const brokenRecordsErrors = checkTop10Data(brokenRecords, recordsOptions);
const expectedRecordErrors = [
  'story "not-a-real-story" does not exist',
  'amount goes from biggest to smallest',
  'appears twice in this list',
  'from text "not in any story" was not found in story',
  'title contains an em dash',
  'expected 10 records, found 9',
];
const tooFewLists = structuredClone(recordsData);
tooFewLists.lists = tooFewLists.lists.slice(0, 4);
const extraLists = structuredClone(recordsData.lists).slice(0, 4);
const tooManyLists = {
  lists: [...recordsData.lists, ...extraLists].map((list, index) => ({
    ...list,
    id: `${list.id}-copy-${index}`,
  })),
};
for (const [label, data, count] of [
  ['few', tooFewLists, 4],
  ['many', tooManyLists, recordsData.lists.length + extraLists.length],
]) {
  const listCountErrors = checkTop10Data(data, recordsOptions);
  if (!listCountErrors.some((message) => message.includes(`expected 5 to 9 lists, found ${count}`))) {
    console.error(`top 10 ${label} lists: expected a list count error, got:`);
    for (const message of listCountErrors) console.error(`  - ${message}`);
    failures += 1;
  }
}
for (const needle of expectedRecordErrors) {
  if (!brokenRecordsErrors.some((message) => message.includes(needle))) {
    console.error(`top 10 broken copy: expected "${needle}", got:`);
    for (const message of brokenRecordsErrors) console.error(`  - ${message}`);
    failures += 1;
  }
}
console.log(`top 10 records: shipped file passes, broken copy caught (${expectedRecordErrors.length} rules).`);

// T-POLISH24: decimals and T. rex do not end a body sentence, and numbers with
// commas count as one word.
const sentenceCases = [
  { text: 'A T. rex was huge. It was 6.5 meters long.', sentences: 2 },
  { text: 'It was 6.5 meters long in T. rex times.', sentences: 1 },
  { text: 'It sat 1,500,000 kilometers away. A sunshield kept it cold.', sentences: 2 },
];
for (const testCase of sentenceCases) {
  const sentences = splitStorySentences(testCase.text);
  if (sentences.length !== testCase.sentences) {
    console.error(
      `sentence split: "${testCase.text}" expected ${testCase.sentences} sentence(s), got ${sentences.length}`,
    );
    failures += 1;
  }
}
const wordCount = countStoryWords('It is about 1,500,000 km and 6.5 meters long.');
if (wordCount !== 9) {
  console.error(`story word count: expected 9 words, got ${wordCount}`);
  failures += 1;
}
const teeth = {
  prompt: 'How many teeth does a great white shark have?',
  choices: ['About 300', 'About 30', 'About 3'],
  answer: 0,
};
const whyCases = [
  ['A great white shark has about 300 teeth.', true],
  ['The story says a great white shark has about 300 teeth.', true],
  ['New teeth move forward when old ones fall out.', false],
];
for (const [because, expected] of whyCases) {
  if (whyOnlyRepeats({ ...teeth, because }) !== expected) {
    console.error(`quiz why check: wrong answer for "${because}"`);
    failures += 1;
  }
}
const whale = 'One blue whale was about 30 meters long. It eats tiny krill.';
const factCases = [
  ['A blue whale can grow about 30 meters long.', true],
  ['Its heart can weigh as much as a small car.', false],
];
for (const [fact, expected] of factCases) {
  if (factOnlyRepeats(fact, whale) !== expected) {
    console.error(`repeat fact check: wrong answer for "${fact}"`);
    failures += 1;
  }
}
console.log(`sentence split checks: ${sentenceCases.length} cases checked.`);

if (failures > 0) {
  process.exit(1);
}
console.log(`validate-content fixtures: ${BAD_FIXTURES.length} bad fixtures caught, valid fixture passes.`);
