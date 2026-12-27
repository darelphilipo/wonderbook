#!/usr/bin/env node
/**
 * New look, step 2: title font and rounder corners (T-NEW2). Run once from
 * the repo root:
 *   node design/redesign/step2-font.mjs
 * Story text keeps Atkinson Hyperlegible and its plain 0.
 */
import fs from 'node:fs';
import { startStep } from './apply.mjs';

const step = startStep('Step 2, title font');
const TOKENS = 'src/styles/tokens.css';

step.swap(
  'src/styles/fonts.css',
  step.read('src/styles/fonts.css'),
  step.read('src/styles/fonts.css').includes("'Lexend'")
    ? step.read('src/styles/fonts.css')
    : `${step.read('src/styles/fonts.css').trimEnd()}

/* Lexend is the title and button font (OFL.txt). */
@font-face {
  font-family: 'Lexend';
  font-weight: 700;
  font-display: swap;
  src: url('./fonts/lexend-700.woff2?no-inline') format('woff2');
}
`,
);
step.swap(TOKENS, '  --radius-md: 16px;', '  --radius-md: 20px;');
step.swap(TOKENS, '  --radius-lg: 24px;', '  --radius-lg: 28px;');
if (!step.read(TOKENS).includes('--font-head')) {
  step.swap(TOKENS, '  --shadow-card:', "  --font-head: 'Lexend', var(--font-body);\n  --shadow-card:");
}
const RESET = 'h1,\nh2,\np,\nul {\n  margin: 0;\n}\n';
if (!step.read('src/styles/theme.css').includes('var(--font-head)')) {
  step.swap(
    'src/styles/theme.css',
    RESET,
    `${RESET}
h1,
h2,
h3,
.wb-btn,
.button-primary,
.tabbar__label {
  font-family: var(--font-head);
  font-weight: 700;
}
`,
  );
}
// The drawing page keeps small corners, or a stamp near a corner gets cut off
// and a tap there misses the paper.
const NOTEBOOK = 'src/styles/notebook.css';
const css = step.read(NOTEBOOK);
const board = css.indexOf('.notebook__stage {');
const boardEnd = css.indexOf('}', board);
step.set(
  NOTEBOOK,
  css.slice(0, board) +
    css.slice(board, boardEnd).replace('var(--radius-md)', 'var(--radius-sm)') +
    css.slice(boardEnd),
);
step.swap(
  'src/i18n/en.json',
  'Our plain 0 is made from it under the same license.",',
  'Our plain 0 is made from it under the same license. Lexend, the title font, uses the same license.",',
);
// Both fonts share one license, so OFL.txt names both.
const LICENSE = 'src/styles/fonts/OFL.txt';
const license = step.read(LICENSE);
if (!license.includes('Lexend')) {
  step.set(
    LICENSE,
    `Lexend: Copyright 2018 The Lexend Project Authors (https://github.com/googlefonts/lexend), with Reserved Font Name "RevReading Lexend".\n${license}`,
  );
}
step.finish();

fs.copyFileSync('design/redesign/lexend-700.woff2', 'src/styles/fonts/lexend-700.woff2');
