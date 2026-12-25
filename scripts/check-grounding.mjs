#!/usr/bin/env node
/**
 * WonderBook fact & word grounding gate (T14a-3b).
 *
 * Checks every story in every public/packs/<pack>/articles.json against its plain
 * Wikipedia snapshot in content/sources/<id>.txt (falling back to
 * .content-cache/sources/ only when a plain file is missing), so it works
 * with no network and in CI (CONTENT_RULES.md sections 2 and 7):
 *   1. Every number in hook, body, scholarBody, facts, at_a_glance, mystery,
 *      size_it_up, weird_but_true, guess and quiz must appear in the cached
 *      source text. Digits match 1,000 / 1000 / 1 000 and decimals, and number
 *      words in the source (e.g. "three") count for the matching digit value.
 *   2. The word_to_know term (or its plural) must appear in body or
 *      scholarBody, and the guess answer must appear in body.
 *   3. Each quiz has 2-3 questions, 3 choices, one valid right answer, and the
 *      right answer's main word or number appears in the story text.
 *
 * Usage:
 *   node scripts/check-grounding.mjs [--root <dir>]
 *
 * Exits 1 with one line per failure (story id, field, number or word).
 * If content/sources/ and .content-cache/ are both missing it prints the
 * fetch command and exits 1.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

function parseRoot() {
  const index = process.argv.indexOf('--root');
  if (index >= 0 && process.argv[index + 1]) {
    return path.resolve(process.argv[index + 1]);
  }
  return path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
}

const ROOT = parseRoot();
const PACKS_DIR = path.join(ROOT, 'public', 'packs');
const CACHE_DIR = path.join(ROOT, '.content-cache');
const SOURCE_DIR = path.join(CACHE_DIR, 'sources');
const PLAIN_SOURCE_DIR = path.join(ROOT, 'content', 'sources');

const errors = [];

function error(scope, message) {
  errors.push(`[${scope}] ${message}`);
}

// ----------------------------------------------------------- Number helpers
const NUMBER_RE =
  /\d{1,3}(?:[,\u00A0\u202F ]\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?/g;

function normalizeNumber(raw) {
  const cleaned = String(raw).replace(/[,\u00A0\u202F\s]/g, '');
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : null;
}

function findNumbers(text) {
  const results = [];
  const source = String(text ?? '');
  const re = new RegExp(NUMBER_RE.source, 'g');
  let match;
  while ((match = re.exec(source)) !== null) {
    const value = normalizeNumber(match[0]);
    if (value !== null) results.push({ raw: match[0], value });
  }
  return results;
}

const SMALL_NUMBERS = {
  zero: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
};
const TENS_NUMBERS = {
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
};
const SCALE_NUMBERS = {
  hundred: 100,
  hundreds: 100,
  thousand: 1000,
  thousands: 1000,
  million: 1_000_000,
  millions: 1_000_000,
  billion: 1_000_000_000,
  billions: 1_000_000_000,
  trillion: 1_000_000_000_000,
  trillions: 1_000_000_000_000,
};

function wordsToNumber(words) {
  let total = 0;
  let current = 0;
  let any = false;
  for (const word of words) {
    if (word === 'and') continue;
    if (Object.hasOwn(SMALL_NUMBERS, word)) {
      current += SMALL_NUMBERS[word];
      any = true;
    } else if (Object.hasOwn(TENS_NUMBERS, word)) {
      current += TENS_NUMBERS[word];
      any = true;
    } else if (Object.hasOwn(SCALE_NUMBERS, word)) {
      const scale = SCALE_NUMBERS[word];
      if (scale === 100) {
        current = (current || 1) * scale;
      } else {
        total += (current || 1) * scale;
        current = 0;
      }
      any = true;
    }
  }
  return any ? total + current : null;
}

function findWordNumbers(text) {
  const results = [];
  const segments = String(text ?? '').split(/[.,;:!?()[\]{}\n\r\t]+/);
  for (const segment of segments) {
    const tokens = segment
      .toLowerCase()
      .replace(/[-–]/g, ' ')
      .match(/[a-z]+/g);
    if (!tokens) continue;
    const isNumberWord = (token) =>
      token === 'and' ||
      Object.hasOwn(SMALL_NUMBERS, token) ||
      Object.hasOwn(TENS_NUMBERS, token) ||
      Object.hasOwn(SCALE_NUMBERS, token);
    let run = [];
    const flush = () => {
      if (run.some((token) => token !== 'and')) {
        const value = wordsToNumber(run);
        if (value !== null) results.push({ raw: run.join(' '), value });
      }
      run = [];
    };
    for (const token of tokens) {
      if (isNumberWord(token)) {
        if (token === 'and' && !run.some((item) => item !== 'and')) continue;
        run.push(token);
      } else {
        flush();
      }
    }
    flush();
  }
  return results;
}

function collectNumbersInText(text) {
  const found = findNumbers(text);
  for (const item of findWordNumbers(text)) found.push(item);
  return found;
}

// ----------------------------------------------------------- Text helpers
function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function containsPhrase(haystack, needle) {
  const target = String(needle ?? '').trim();
  if (!target) return false;
  const re = new RegExp(
    `(?:^|[^A-Za-z0-9])${escapeRegex(target)}(?![A-Za-z0-9])`,
    'i',
  );
  return re.test(String(haystack ?? ''));
}

function pluralizeLastWord(phrase) {
  const parts = String(phrase).trim().split(/\s+/);
  if (parts.length === 0) return [];
  const last = parts[parts.length - 1];
  const head = parts.slice(0, -1);
  const variants = new Set([last]);
  const lower = last.toLowerCase();

  variants.add(`${last}s`);
  if (/(s|x|z|ch|sh)$/i.test(last)) variants.add(`${last}es`);
  if (/[^aeiou]y$/i.test(lower)) {
    variants.add(`${last.slice(0, -1)}ies`);
  }
  if (/fe$/i.test(last)) variants.add(`${last.slice(0, -2)}ves`);
  else if (/f$/i.test(last)) variants.add(`${last.slice(0, -1)}ves`);

  return [...variants].map((variant) =>
    head.length > 0 ? `${head.join(' ')} ${variant}` : variant,
  );
}

function wordVariants(word) {
  const lower = String(word).toLowerCase();
  const variants = new Set([lower, `${lower}s`, `${lower}es`]);
  if (lower.endsWith('s')) variants.add(lower.slice(0, -1));
  if (lower.endsWith('es')) variants.add(lower.slice(0, -2));
  if (lower.endsWith('ies')) variants.add(`${lower.slice(0, -3)}y`);
  if (/[^aeiou]y$/.test(lower)) variants.add(`${lower.slice(0, -1)}ies`);
  if (lower.endsWith('ves')) {
    variants.add(`${lower.slice(0, -3)}f`);
    variants.add(`${lower.slice(0, -3)}fe`);
  }
  return variants;
}

function englishWords(text) {
  return new Set(
    (String(text ?? '').toLowerCase().match(/[a-z]+/g) ?? []).filter(Boolean),
  );
}

function hasAnyWordVariant(word, wordSet) {
  for (const variant of wordVariants(word)) {
    if (wordSet.has(variant)) return true;
  }
  return false;
}

// ----------------------------------------------------------- Field walking
function walkStrings(fieldPath, value, output) {
  if (typeof value === 'string') {
    output.push({ field: fieldPath, text: value });
  } else if (Array.isArray(value)) {
    value.forEach((item, index) =>
      walkStrings(`${fieldPath}[${index}]`, item, output),
    );
  } else if (value && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) {
      walkStrings(`${fieldPath}.${key}`, item, output);
    }
  }
}

const NUMBER_FIELDS = [
  'hook',
  'body',
  'scholarBody',
  'facts',
  'at_a_glance',
  'mystery',
  'size_it_up',
  'weird_but_true',
  'guess',
  'quiz',
];

const QUIZ_STOPWORDS = new Set([
  'a', 'an', 'the', 'of', 'and', 'or', 'to', 'in', 'on', 'at', 'for', 'with',
  'is', 'are', 'was', 'were', 'be', 'been', 'being', 'by', 'from', 'as', 'it',
  'its', 'that', 'this', 'these', 'those', 'their', 'his', 'her', 'them',
  'they', 'he', 'she', 'we', 'you', 'i', 'me', 'my', 'our', 'your', 'about',
  'into', 'than', 'then', 'very', 'more', 'most', 'only', 'also', 'just',
  'some', 'any', 'all', 'each', 'every', 'can', 'could', 'may', 'might',
  'will', 'would', 'should', 'must', 'have', 'has', 'had', 'do', 'does', 'did',
  'not', 'no', 'yes', 'but', 'if', 'so', 'up', 'down', 'out', 'over', 'under',
  'near', 'around', 'across', 'through', 'between', 'during', 'before',
  'after', 'above', 'below', 'off', 'back', 'again', 'once', 'too', 'own',
  'same', 'such', 'both', 'few', 'many', 'much', 'other', 'another', 'one',
  'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'longer', 'longest', 'bigger', 'biggest', 'smaller', 'smallest', 'faster',
  'fastest', 'slower', 'slowest', 'larger', 'largest', 'shorter', 'shortest',
  'taller', 'tallest', 'heavier', 'heaviest', 'older', 'oldest', 'younger',
  'youngest', 'about', 'just', 'like', 'about',
]);

function quizQuestions(quiz) {
  if (Array.isArray(quiz)) return quiz;
  if (quiz && typeof quiz === 'object' && Array.isArray(quiz.questions)) {
    return quiz.questions;
  }
  return null;
}

// ----------------------------------------------------------- Source cache
function loadPlainSourceText(articleId) {
  const file = path.join(PLAIN_SOURCE_DIR, `${articleId}.txt`);
  if (!fs.existsSync(file)) return '';
  try {
    return fs.readFileSync(file, 'utf8').trim();
  } catch (err) {
    error(articleId, `could not read plain source: ${err.message}`);
    return '';
  }
}

function loadCachedText(articleId) {
  const plainText = loadPlainSourceText(articleId);
  if (plainText) return plainText;
  const parts = [];
  for (const wiki of ['en', 'simple']) {
    const file = path.join(SOURCE_DIR, wiki, `${articleId}.json`);
    if (!fs.existsSync(file)) continue;
    try {
      const record = JSON.parse(fs.readFileSync(file, 'utf8'));
      for (const key of ['text', 'lead']) {
        if (typeof record?.[key] === 'string' && record[key].trim()) {
          parts.push(record[key]);
        }
      }
    } catch (err) {
      error(articleId, `could not parse cached ${wiki} source: ${err.message}`);
    }
  }
  return parts.join('\n').trim();
}

function checkArticle(article) {
  if (!article || typeof article !== 'object' || Array.isArray(article)) {
    error('starter', 'article must be an object');
    return;
  }
  const id = typeof article.id === 'string' && article.id.trim()
    ? article.id.trim()
    : '(missing-id)';

  const body =
    typeof article.body === 'string'
      ? article.body
      : typeof article.explorerBody === 'string'
        ? article.explorerBody
        : '';
  const scholarBody = typeof article.scholarBody === 'string' ? article.scholarBody : '';
  const storyText = `${body}\n${scholarBody}`;

  const cachedText = loadCachedText(id);
  if (!cachedText) {
    error(
      id,
      'source: no source text found in content/sources/ or .content-cache/sources/',
    );
  }
  const cachedNumbers = new Set(
    collectNumbersInText(cachedText).map((item) => item.value),
  );

  // (1) Every number in the listed fields must appear in the cached source.
  const stringFields = [];
  for (const field of NUMBER_FIELDS) {
    const value =
      field === 'body' && article.body === undefined
        ? article.explorerBody
        : article[field];
    if (value === undefined) continue;
    walkStrings(field, value, stringFields);
  }
  for (const { field, text } of stringFields) {
    for (const number of findNumbers(text)) {
      if (!cachedNumbers.has(number.value)) {
        error(id, `${field}: number ${number.raw} not found in cached source`);
      }
    }
  }

  // (2) word_to_know term (or its plural) in body or scholarBody.
  const rawTerm = Array.isArray(article.word_to_know)
    ? article.word_to_know[0]
    : article.word_to_know ?? article.glossary;
  let term = null;
  if (typeof rawTerm === 'string') term = rawTerm;
  else if (rawTerm && typeof rawTerm === 'object') {
    term = rawTerm.word ?? rawTerm.term ?? null;
  }
  if (typeof term === 'string' && term.trim()) {
    const candidates = pluralizeLastWord(term.trim());
    const appears = candidates.some((candidate) =>
      containsPhrase(storyText, candidate),
    );
    if (!appears) {
      error(
        id,
        `word_to_know: "${term.trim()}" (or its plural) not found in body or scholarBody`,
      );
    }
  } else {
    error(id, 'word_to_know: missing term');
  }

  // (2b) guess answer must appear in body.
  const guess = article.guess;
  if (guess && typeof guess === 'object' && !Array.isArray(guess)) {
    let answerText = null;
    if (typeof guess.answer === 'string') {
      answerText = guess.answer.trim();
    } else if (
      Number.isInteger(guess.answer) &&
      Array.isArray(guess.choices) &&
      typeof guess.choices[guess.answer] === 'string'
    ) {
      answerText = guess.choices[guess.answer].trim();
    }
    if (answerText) {
      if (!containsPhrase(body, answerText)) {
        error(id, `guess.answer: "${answerText}" not found in body`);
      }
    } else {
      error(id, 'guess.answer: missing answer');
    }
  } else if (guess !== undefined) {
    error(id, 'guess: must be an object');
  }

  // (3) Quiz structure, 2-3 questions, one right answer, answer grounded.
  const questions = quizQuestions(article.quiz);
  if (!questions) {
    error(id, 'quiz: must be an array of questions');
    return;
  }
  if (questions.length < 2 || questions.length > 3) {
    error(id, `quiz: has ${questions.length} questions (expected 2-3)`);
  }
  const storyWordSet = englishWords(storyText);
  const storyNumbers = new Set(
    collectNumbersInText(storyText).map((item) => item.value),
  );

  questions.forEach((question, index) => {
    if (!question || typeof question !== 'object') {
      error(id, `quiz[${index}]: question must be an object`);
      return;
    }
    if (
      !Array.isArray(question.choices) ||
      question.choices.length !== 3 ||
      question.choices.some(
        (choice) => typeof choice !== 'string' || choice.trim().length === 0,
      )
    ) {
      error(id, `quiz[${index}].choices: needs exactly 3 non-empty choices`);
      return;
    }
    if (
      !Number.isInteger(question.answer) ||
      question.answer < 0 ||
      question.answer >= question.choices.length
    ) {
      error(id, `quiz[${index}].answer: needs exactly 1 right answer index (0-2)`);
      return;
    }
    const correct = question.choices[question.answer].trim();
    const answerNumbers = findNumbers(correct);
    if (answerNumbers.length > 0) {
      const grounded = answerNumbers.some((number) =>
        storyNumbers.has(number.value),
      );
      if (!grounded) {
        error(
          id,
          `quiz[${index}].answer: right answer "${correct}" number ${answerNumbers[0].raw} not found in story text`,
        );
      }
      return;
    }
    const words = (correct.toLowerCase().match(/[a-z]+/g) ?? []).filter(
      (word) => word.length >= 2 && !QUIZ_STOPWORDS.has(word),
    );
    if (words.length === 0) {
      error(
        id,
        `quiz[${index}].answer: right answer "${correct}" has no main word or number`,
      );
      return;
    }
    const grounded = words.some((word) => hasAnyWordVariant(word, storyWordSet));
    if (!grounded) {
      const ordered = [...words].sort((a, b) => b.length - a.length);
      error(
        id,
        `quiz[${index}].answer: right answer main word "${ordered[0]}" from "${correct}" not found in story text`,
      );
    }
  });
}

function hasPlainSources() {
  if (!fs.existsSync(PLAIN_SOURCE_DIR)) return false;
  try {
    return fs
      .readdirSync(PLAIN_SOURCE_DIR)
      .some((name) => name.endsWith('.txt'));
  } catch {
    return false;
  }
}

function main() {
  const hasCache = fs.existsSync(CACHE_DIR) && fs.existsSync(SOURCE_DIR);
  if (!hasPlainSources() && !hasCache) {
    console.error('check-grounding: content/sources/ and .content-cache/ are missing.');
    console.error('Run node scripts/fetch-starter-sources.mjs first');
    process.exit(1);
  }

  const packs = fs.existsSync(PACKS_DIR)
    ? fs
        .readdirSync(PACKS_DIR)
        .sort()
        .filter((pack) => fs.existsSync(path.join(PACKS_DIR, pack, 'articles.json')))
    : [];
  if (packs.length === 0) {
    console.log('check-grounding: no public/packs/<pack>/articles.json yet.');
    process.exit(0);
  }

  let count = 0;
  for (const pack of packs) {
    const label = `${pack}/articles.json`;
    let data;
    try {
      data = JSON.parse(fs.readFileSync(path.join(PACKS_DIR, pack, 'articles.json'), 'utf8'));
    } catch (err) {
      console.error(`check-grounding: could not parse ${label}: ${err.message}`);
      process.exit(1);
    }
    const articles = Array.isArray(data) ? data : data?.articles;
    if (!Array.isArray(articles)) {
      console.error(`check-grounding: ${label} must be an array or { articles: [...] }`);
      process.exit(1);
    }
    for (const article of articles) checkArticle(article);
    count += articles.length;
  }

  if (errors.length > 0) {
    console.error(`check-grounding: ${errors.length} problem(s) found:`);
    for (const message of errors) console.error(`  - ${message}`);
    process.exit(1);
  }

  console.log(
    `check-grounding: OK (${count} stories in ${packs.length} pack(s) grounded in content/sources/)`,
  );
}

const isDirectRun =
  typeof process.argv[1] === 'string' &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) main();
