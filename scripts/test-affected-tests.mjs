#!/usr/bin/env node
/** Checks the helper that finds the tests a change touches. */
import assert from 'node:assert/strict';
import { changedNames, namesIn, ruleAbove, searchWords, testsIn } from './affected-tests.mjs';

assert.deepEqual(
  [...namesIn('<b className="wb-btn wb-btn--gold hero-card__cta" data-sound-toggle={x} />')].sort(),
  ['.wb-btn', 'data-sound-toggle', 'hero-card__cta', 'wb-btn--gold'],
  'finds classes, class parts and data names',
);
assert.deepEqual([...namesIn('.topbar .wb-btn:active,')], ['.topbar', '.wb-btn'], 'finds plain classes in a style rule');
assert.equal(namesIn('await content.click();').size, 0, 'plain code words are not class names');
assert.equal(namesIn('  gap: var(--space-2);\n  --edge-mid: 3px;').size, 0, 'style tokens are not class names');

const { removed, touched } = changedNames(
  [
    '--- a/src/old__file.css',
    '+++ b/src/new__file.css',
    '@@ -4 +4 @@ .top10-card__rank {',
    '-  color: red;',
    '+  color: blue;',
    '@@ -9 +9 @@',
    '-<i className="wordmark__mark" />',
    '+<i className="ring__photo" />',
  ].join('\n'),
);
assert.deepEqual([...removed], ['wordmark__mark'], 'only taken out lines count as removed');
assert.deepEqual([...touched], ['top10-card__rank', 'wordmark__mark', 'ring__photo'], 'the style rule around a change counts');

assert.equal(ruleAbove('.a__b,\n.c__d {\n  gap: 1px;\n}\n', 3), '.a__b, .c__d {', 'finds the rule a line sits in');
assert.equal(ruleAbove('.a__b {\n  gap: 1px;\n}\n\n/* note */\n', 5), '', 'a line between rules has none');

const tests = testsIn("test.beforeEach(() => {});\ntest('one (a)', () => {\n  a();\n});\n  test(\n    `two ${size} wide`,\n    () => b(),\n  );\n");
assert.deepEqual(tests.map(({ line, name }) => [line, name]), [[2, 'one (a)'], [5, 'two ${size} wide']]);
assert.ok(tests[0].text.includes('a();') && !tests[0].text.includes('b()'), 'a test ends where the next one starts');
assert.equal(searchWords('one (a)'), 'one \\(a\\)');
assert.equal(searchWords('two ${size} wide open'), 'wide open');

console.log('affected-tests: OK');
