#!/usr/bin/env node
/**
 * New look, step 3: flat round buttons and flat icon circles (T-NEW3). Run
 * once from the repo root:
 *   node design/redesign/step3-buttons.mjs
 */
import { startStep } from './apply.mjs';

const FILE = 'src/styles/theme.css';
const TOKENS = 'src/styles/tokens.css';
const SPACE = ":root[data-theme='space']";
const step = startStep('Step 3, buttons');

// One place for every raised edge and press, thanks to step 0.
for (const name of ['--edge', '--edge-mid', '--edge-small', '--edge-pressed']) {
  step.token(TOKENS, '', SPACE, name, '0px');
}
for (const name of ['--press', '--press-small']) step.token(TOKENS, '', SPACE, name, 'scale(0.97)');
const text = step.read(FILE);
const start = text.search(/\/\* -+ (?:Tactile 3D buttons|Flat round buttons)/);
const end = text.indexOf('/* T-FIX37a');
if (start < 0 || end < start) {
  step.swap(FILE, '/* ---------- Tactile 3D buttons', '/* ---------- Flat round buttons');
} else {
  const block = text
    .slice(start, end)
    .replace('Tactile 3D buttons', 'Flat round buttons')
    .replaceAll('border-radius: var(--radius-md)', 'border-radius: var(--radius-pill)')
    .replace(/ {2}box-shadow:\n {4}0 var\(--edge[^;]+;/g, '  box-shadow: none;')
    .replace(/ {2}box-shadow: 0 var\(--edge[^;]+;/g, '  box-shadow: none;')
    .replace('border: 2px solid var(--brand-lip)', 'border: 2px solid var(--brand-deep)')
    .replace('linear-gradient(180deg, var(--brand), var(--brand-deep))', 'var(--brand-deep)')
    .replace('border-color: var(--jewel-brass-lip)', 'border-color: var(--gold-btn-light)');
  step.set(FILE, text.slice(0, start) + block + text.slice(end));
}
step.swap(
  FILE,
  `  border: 2.5px solid rgba(255, 255, 255, 0.85);
  color: var(--ink-on-jewel);
  background:
    radial-gradient(circle at 30% 25%, rgba(255, 255, 255, 0.45) 0%, transparent 45%),
    linear-gradient(145deg, var(--medallion-light), var(--medallion-dark));
  box-shadow:
    0 var(--edge) 0 var(--medallion-lip),
    0 6px 12px rgba(0, 0, 0, 0.18);`,
  `  border: 0;
  color: var(--ink-on-jewel);
  background: var(--medallion-dark);
  box-shadow: none;`,
);
// The test asked for a 3D edge. Now a tappable thing has its own fill.
step.swap(
  'e2e/explore.spec.ts',
  'read-only preview pills stay flat while tappable controls keep 3D bevels',
  'read-only preview pills stay flat while tappable controls have their own fill',
);
step.swap(
  'e2e/explore.spec.ts',
  '// Tappable controls keep their tactile 3D bottom lip.',
  '// Tappable controls are flat with a fill of their own.',
);
step.swap(
  'e2e/explore.spec.ts',
  `      const shadow = await page
        .locator(selector)
        .first()
        .evaluate((node) => getComputedStyle(node).boxShadow);
      expect(shadow, selector).not.toBe('none');
      expect(shadow, selector).toMatch(/0px [234]px 0px/);`,
  `      const style = await page
        .locator(selector)
        .first()
        .evaluate((node) => {
          const { backgroundColor, boxShadow } = getComputedStyle(node);
          return { backgroundColor, boxShadow };
        });
      expect(style.backgroundColor, selector).not.toBe('rgba(0, 0, 0, 0)');
      expect(style.boxShadow, selector).not.toMatch(/0px [234]px 0px/);`,
);
// The shelf color test reads the flat fill of the icon circle.
step.swap(
  'e2e/explore.spec.ts',
  'return { count: count.color, medallion: mark.backgroundImage };',
  'return { count: count.color, medallion: mark.backgroundColor };',
);
step.swap(
  'e2e/explore.spec.ts',
  `      expect(colors.medallion, \`\${category} chip medallion\`).toContain(
        expected.light,
      );
      expect(colors.medallion`,
  `      expect(colors.medallion`,
);
// Empty-search picks are flat buttons with their own fill.
step.swap(
  'e2e/explore.spec.ts',
  'Empty-search story picks are 56px tappable buttons with a real bevel.',
  'Empty-search story picks are 56px flat buttons with their own fill.',
);
step.swap(
  'e2e/explore.spec.ts',
  `        shadow: getComputedStyle(node).boxShadow,
        height: box.height,`,
  `        background: getComputedStyle(node).backgroundColor,
        height: box.height,`,
);
step.swap(
  'e2e/explore.spec.ts',
  'expect(tryCardStyle.shadow).toMatch(/0px [234]px 0px/);',
  "expect(tryCardStyle.background).not.toBe('rgba(0, 0, 0, 0)');",
);
// The header buttons are flat now. The test still checks they stay inside the header.
step.swap(
  'e2e/tablet-turn.spec.ts',
  'expect(lip.shadow).toMatch(/ 0px 2px 0px 0px$/);',
  'expect(lip.shadow).toMatch(/ 0px 0px 0px 0px$/);',
);

step.finish();
