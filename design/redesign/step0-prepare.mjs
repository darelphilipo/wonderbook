#!/usr/bin/env node
/**
 * New look, step 0: get ready (T-PREP1). Run once from the repo root:
 *   node design/redesign/step0-prepare.mjs
 * Nothing looks different after it. The raised edge of buttons and cards and
 * the press move become shared tokens, and tests read colors from the tokens
 * in place of fixed numbers. Tests also open My Trophies, Parents' Corner and
 * a shelf through shared helpers.
 */
import fs from 'node:fs';
import { startStep } from './apply.mjs';

const step = startStep('Step 0, get ready');
const TOKENS = 'src/styles/tokens.css';

if (!step.read(TOKENS).includes('--edge:')) {
  step.swap(
    TOKENS,
    '  --shadow-card:',
    `  /* Raised edge under buttons and cards, and the move when pressed. */
  --edge: 4px;
  --edge-mid: 3px;
  --edge-small: 2px;
  --edge-pressed: 1px;
  --press: translateY(3px);
  --press-small: translateY(2px);
  --shadow-card:`,
  );
}

const EDGES = { 4: 'edge', 3: 'edge-mid', 2: 'edge-small', 1: 'edge-pressed' };
for (const name of fs.readdirSync('src/styles')) {
  if (!name.endsWith('.css') || name === 'tokens.css') continue;
  const file = `src/styles/${name}`;
  step.set(
    file,
    step
      .read(file)
      .replace(/(^|[\s,:])0 ([1-4])px 0 (?=var\(|rgb|color-mix)/gm, (_, lead, size) => `${lead}0 var(--${EDGES[size]}) 0 `)
      .replaceAll('transform: translateY(3px);', 'transform: var(--press);')
      .replaceAll('transform: translateY(2px);', 'transform: var(--press-small);'),
  );
}

// Theme tests read the look list, not fixed colors.
const THEME_TEST = 'e2e/themes.spec.ts';
if (!step.read(THEME_TEST).includes('const [DAY, SPACE]')) {
  step.swap(
    THEME_TEST,
    "import sharp from 'sharp';\n",
    "import sharp from 'sharp';\nimport { THEMES } from '../src/content/themes';\n",
  );
  step.swap(
    THEME_TEST,
    'type Box = {',
    `/** The page color of each look, as it is written and as the browser says it. */
const [DAY, SPACE] = THEMES.map(({ themeColor }) => ({
  hex: themeColor,
  rgb: \`rgb(\${[1, 3, 5].map((at) => parseInt(themeColor.slice(at, at + 2), 16)).join(', ')})\`,
}));

type Box = {`,
  );
}
let themes = step.read(THEME_TEST);
for (const [from, to] of [
  ["'#FAF3E0'", 'DAY.hex'],
  ["'#0D1B38'", 'SPACE.hex'],
  ["'rgb(250, 243, 224)'", 'DAY.rgb'],
  ["'rgb(13, 27, 56)'", 'SPACE.rgb'],
]) themes = themes.replaceAll(from, to);
// Each look's little picture has a color of its own.
themes = themes.replaceAll(
  '    expect(await previewColors()).toEqual([\n      DAY.rgb,\n      SPACE.rgb,\n    ]);',
  "    expect(await previewColors()).toEqual([\n      await computedToken(page, '--look-storybook-canvas'),\n      await computedToken(page, '--look-space-canvas'),\n    ]);",
);
step.set(THEME_TEST, themes);

// Smoke tests read the button tokens.
const SMOKE = 'e2e/smoke.spec.ts';
step.swap(
  SMOKE,
  "    expect(fill).toContain('rgb(217, 180, 106)');\n    expect(fill).toContain('rgb(184, 138, 62)');\n    expect(fill).not.toContain('rgb(247, 200, 92)');\n",
  "    expect(fill).toContain(softBrass);\n    expect(fill).toContain(softBrassDeep);\n    expect(fill).not.toContain(await computedToken(page, '--gold-btn-light'));\n",
);
step.swap(SMOKE, "expect(iconColor).toBe('rgb(31, 25, 18)');", "expect(iconColor).toBe(await computedToken(page, '--ink-on-gold'));");
step.swap(SMOKE, "expect(ctaStyle.color).toBe('rgb(31, 25, 18)');", "expect(ctaStyle.color).toBe(await computedToken(page, '--ink-on-gold'));");
step.swap(
  SMOKE,
  "    expect(mutedColor).toContain('255, 253, 247');\n",
  "    const mutedInk = await computedToken(page, '--ink-on-jewel');\n    expect(mutedColor).toContain(mutedInk.replace(/^rgb\\(|\\)$/g, ''));\n",
);

// Explore and notebook tests read the tokens too.
const EXPLORE = 'e2e/explore.spec.ts';
step.swap(EXPLORE, "toHaveCSS('background-color', 'rgb(255, 253, 247)')", "toHaveCSS(\n      'background-color',\n      await computedToken(page, '--surface-card'),\n    )");
step.swap(EXPLORE, "expect(placeholder.color).toBe('rgb(118, 109, 96)');", "expect(placeholder.color).toBe(await computedToken(page, '--ink-faint'));");
const explore = step.read(EXPLORE);
const from = explore.indexOf('const SHELF_COLORS: Record<');
if (from >= 0) {
  const to = explore.indexOf('\n};\n', from) + 4;
  step.set(
    EXPLORE,
    explore.slice(0, from) +
      `type ShelfColors = Record<string, { light: string; dark: string; lip: string }>;

/** Every shelf's colors, read from its token so a new color needs no new test. */
async function readShelfColors(page: Page): Promise<ShelfColors> {
  const colors: ShelfColors = {};
  const tokens = [['all', 'jewel-dino'], ...SHELVES.map((shelf) => [shelf.id, shelf.colorToken])];
  for (const [id, token] of tokens) {
    colors[id] = {
      light: await computedToken(page, \`--\${token}-light\`),
      dark: await computedToken(page, \`--\${token}-dark\`),
      lip: await computedToken(page, \`--\${token}-lip\`),
    };
  }
  return colors;
}
` +
      explore.slice(to),
  );
  step.swap(
    EXPLORE,
    "    await page.goto('/');\n    const shelf = page.locator('[data-explore-shelf]');\n\n    for (const category of ['all', ...EXPLORE_CATEGORIES]) {\n      const tile = shelf.locator(\n        `.shelf-cat[data-category=\"${category}\"]`,",
    "    await page.goto('/');\n    const SHELF_COLORS = await readShelfColors(page);\n    const usedColors = Object.values(SHELF_COLORS).map((color) => color.dark);\n    // `All` shares the Dinosaurs color, every other shelf has its own.\n    expect(new Set(usedColors).size).toBe(usedColors.length - 1);\n    const shelf = page.locator('[data-explore-shelf]');\n\n    for (const category of ['all', ...EXPLORE_CATEGORIES]) {\n      const tile = shelf.locator(\n        `.shelf-cat[data-category=\"${category}\"]`,",
  );
}
const NOTEBOOK = 'e2e/notebook.spec.ts';
step.swap(NOTEBOOK, "expect(darkOutline.color).toBe('rgb(31, 26, 23)');", "expect(darkOutline.color).toBe(await computedToken(page, '--ink-primary'));");

// Tests reach a place through one shared helper, so moving a button later
// means changing one line, not sixty.
const HELPERS = 'e2e/helpers.ts';
if (!step.read(HELPERS).includes('export function trophiesButton')) {
  step.set(
    HELPERS,
    `${step.read(HELPERS).trimEnd()}

/** Where each thing sits today. When a button moves, change it only here. */
export function trophiesButton(page: Page): Locator {
  return page.locator('[data-trophies-trigger]');
}

export async function goToTrophies(page: Page): Promise<void> {
  await trophiesButton(page).click();
}

export function soundButton(page: Page): Locator {
  return page.locator('[data-sound-toggle]');
}

export function parentsButton(page: Page): Locator {
  return page.locator('[data-parents-trigger]');
}

/** Show one shelf on Explore, or \`all\`. */
export async function pickShelf(page: Page, shelf: string): Promise<void> {
  await page
    .locator(\`[data-explore-shelf] .shelf-cat[data-category="\${shelf}"]\`)
    .click();
}
`,
  );
}
const SHARED = ['computedToken', 'trophiesButton', 'goToTrophies', 'soundButton', 'parentsButton', 'pickShelf'];
for (const name of fs.readdirSync('e2e')) {
  if (!name.endsWith('.spec.ts')) continue;
  const file = `e2e/${name}`;
  let text = step
    .read(file)
    .replaceAll("page.locator('[data-trophies-trigger]').click()", 'goToTrophies(page)')
    .replaceAll("page.locator('[data-trophies-trigger]')", 'trophiesButton(page)')
    .replaceAll("page.locator('[data-sound-toggle]')", 'soundButton(page)')
    .replaceAll("page.locator('[data-parents-trigger]')", 'parentsButton(page)')
    .replace(/\b(?:page|shelf)\.locator\('(?:\.shelf-cat|\.shelf__cats )\[data-category="([a-z]+)"\]'\)\.click\(\)/g, "pickShelf(page, '$1')");
  const list = /import \{([^}]*)\} from '\.\/helpers';/;
  const have = text.match(list)?.[1].split(',').map((item) => item.trim()).filter(Boolean) ?? [];
  const body = text.replace(list, '');
  const need = SHARED.filter((item) => new RegExp(`\\b${item}\\(`).test(body) && !have.includes(item) && !new RegExp(`function ${item}\\b`).test(body));
  if (need.length > 0) {
    if (have.length === 0) text = text.replace(/\n(?!import|\} from|  )/, `\nimport { ${need.join(', ')} } from './helpers';\n`);
    else text = text.replace(list, `import {\n${[...have, ...need].map((item) => `  ${item},`).join('\n')}\n} from './helpers';`);
  }
  step.set(file, text);
}
step.finish();
