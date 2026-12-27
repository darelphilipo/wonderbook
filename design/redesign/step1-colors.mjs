#!/usr/bin/env node
/**
 * New look, step 1: colors (T-NEW1). Run once from the repo root:
 *   node design/redesign/step1-colors.mjs
 * Run step0-prepare.mjs first. Changes both looks. Drawing paints, papers and stamp rings stay as they are.
 */
import fs from 'node:fs';
import { startStep } from './apply.mjs';

const TOKENS = 'src/styles/tokens.css';
const SPACE = ":root[data-theme='space']";

const DAY = {
  '--bg-canvas': '#eef2fa',
  '--bg-header': '#10203f',
  '--bg-header-raised': '#1c3059',
  '--ink-on-header': '#ffffff',
  '--ink-on-header-soft': '#c9d2f2',
  '--surface-card': '#ffffff',
  '--surface-raised': '#f7f9fd',
  '--surface-sunk': '#e4eaf5',
  '--border-card': '#cdd6e6',
  '--lip-card': '#b9c5da',
  '--ink-primary': '#10203f',
  '--ink-secondary': '#43516f',
  '--ink-faint': '#5a6785',
  '--accent-gold': '#ffc72e',
  '--accent-gold-ink': '#7a5200',
  '--accent-brass': '#ffc72e',
  '--accent-brass-deep': '#9a6400',
  '--ink-on-gold': '#10203f',
  '--brand': '#24467f',
  '--brand-deep': '#1a3566',
  '--brand-lip': '#10203f',
  '--ink-on-jewel': '#ffffff',
  '--look-storybook-canvas': '#6fb7e8',
  '--look-storybook-card': '#ffffff',
  '--look-storybook-header': '#10203f',
  '--look-storybook-gold': '#ffc72e',
  '--look-space-canvas': '#0c1233',
  '--look-space-card': '#1a2350',
  '--look-space-header': '#070b22',
  '--look-space-gold': '#ffc72e',
  '--gold-btn-light': '#ffc72e',
  '--gold-btn-dark': '#ffc72e',
  '--sound-brass-light': '#b4c1ea',
  '--sound-brass-dark': '#98a9dc',
  '--sound-brass-lip': '#5b6ca6',
  '--jewel-brass-light': '#ffc72e',
  '--jewel-brass-dark': '#9a6400',
  '--jewel-brass-lip': '#6b4500',
  '--jewel-explore-light': '#22915f',
  '--jewel-explore-dark': '#157347',
  '--jewel-explore-lip': '#0d4f30',
  '--jewel-sounds-light': '#cf6418',
  '--jewel-sounds-dark': '#a94b08',
  '--jewel-sounds-lip': '#773405',
  '--jewel-top10-light': '#b87a08',
  '--jewel-top10-dark': '#8f5a00',
  '--jewel-top10-lip': '#633e00',
  '--jewel-notebook-light': '#5a61e0',
  '--jewel-notebook-dark': '#3a41c6',
  '--jewel-notebook-lip': '#262b8c',
  '--jewel-dino-light': '#12948e',
  '--jewel-dino-dark': '#0a7470',
  '--jewel-dino-lip': '#07524f',
  '--jewel-wonders-light': '#d6554a',
  '--jewel-wonders-dark': '#b8372d',
  '--jewel-wonders-lip': '#82241c',
  '--jewel-body-light': '#935fe0',
  '--jewel-body-dark': '#7440c4',
  '--jewel-body-lip': '#50298c',
  '--jewel-earth-light': '#cf6418',
  '--jewel-earth-dark': '#a94b08',
  '--jewel-earth-lip': '#773405',
  '--jewel-machines-light': '#5a7a96',
  '--jewel-machines-dark': '#3b566e',
  '--jewel-machines-lip': '#273a4b',
  '--jewel-world-light': '#d24a96',
  '--jewel-world-dark': '#b52a79',
  '--jewel-world-lip': '#7f1b54',
  '--shadow-card': '0 8px 20px rgba(16, 32, 63, 0.08)',
  '--shadow-float': '0 16px 36px rgba(16, 32, 63, 0.24)',
};

const NIGHT = {
  '--bg-canvas': '#0c1233',
  '--bg-header': '#070b22',
  '--bg-header-raised': '#161f4a',
  '--surface-card': '#1a2350',
  '--surface-raised': '#222c60',
  '--surface-sunk': '#121a42',
  '--border-card': '#3c4a8c',
  '--lip-card': '#080c26',
  '--ink-primary': '#ffffff',
  '--ink-secondary': '#c9d2f2',
  '--ink-faint': '#aab5dc',
  '--accent-gold': '#ffc72e',
  '--accent-gold-ink': '#ffc72e',
  '--accent-brass-deep': '#e0a100',
  '--brand-ink': '#b9c7ff',
  '--brand-ink-strong': '#d7dfff',
};

/** Old brown and gold see-through shades, and what they become. */
const SHADES = [
  ['31, 26, 23', '16, 32, 63'],
  ['58, 46, 24', '16, 32, 63'],
  ['120, 53, 15', '16, 32, 63'],
  ['44, 34, 30', '16, 32, 63'],
  ['244, 185, 66', '255, 199, 46'],
  ['31, 111, 92', '36, 70, 127'],
  ['255, 253, 247', '255, 255, 255'],
];

const step = startStep('Step 1, colors');
for (const [name, value] of Object.entries(DAY)) step.token(TOKENS, '', SPACE, name, value);
for (const [name, value] of Object.entries(NIGHT)) step.token(TOKENS, SPACE, '', name, value);

for (const name of fs.readdirSync('src/styles')) {
  if (!name.endsWith('.css')) continue;
  const file = `src/styles/${name}`;
  let text = step.read(file);
  for (const [from, to] of SHADES) text = text.replaceAll(`rgba(${from}`, `rgba(${to}`);
  if (name === 'theme.css') {
    text = text.replace(/  background-image:\n    radial-gradient[^;]+;\n  background-attachment: fixed;\n/, '');
  }
  step.set(file, text);
}

step.swap('src/content/themes.ts', "themeColor: '#FAF3E0'", "themeColor: '#EEF2FA'");
step.swap('src/content/themes.ts', "themeColor: '#0D1B38'", "themeColor: '#0C1233'");
step.swap('index.html', 'content="#FAF3E0"', 'content="#EEF2FA"');
step.swap('src/i18n/en.json', '"storybook": "Storybook"', '"storybook": "Day"');

step.finish();
