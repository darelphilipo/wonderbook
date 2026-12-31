/**
 * Keeps `.autopilot/regression-failures.md`, the list the next run fixes first.
 * It has a web part (the full Playwright check) and an Android part (the APK
 * build and the app check on phone and tablet). They finish at different
 * times, so each one only ever changes its own part.
 *
 *   node failures.mjs web-pass
 *   node failures.mjs web-fail <folder with the results of all parts>
 *   node failures.mjs android <file with the text>
 *
 * `web-fail` also counts strikes in `.autopilot/state.json`, see `countStrike`.
 * The run timer starts nothing while the task list is empty, so an empty list
 * gets one task to fix the failures, see `queueFix`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const FILE = '.autopilot/regression-failures.md';
const WEB = '# Regression Failures (Priority #0)';
const ANDROID = '# Android Failure (Priority #0)';

export function splitParts(text) {
  const at = text.indexOf(ANDROID);
  return at < 0
    ? { web: text.trim(), android: '' }
    : { web: text.slice(0, at).trim(), android: text.slice(at).trim() };
}

const TASK =
  '- [ ] **T-FIXCHECK (Fix the Failed Check):** The plan is approved. The full check or the Android build failed and no other task was waiting. Fix everything in `.autopilot/regression-failures.md` as Step 0 says, run the named tests on phone and tablet, then delete the file. If the file is already gone, move this task to Done.';

/**
 * The task list after a check. With failures and no open task, the fixing goes
 * on the list. With nothing left to fix, that task goes away again. (On
 * December 30 two tests failed after the last task and no run came for hours.)
 */
export function queueFix(tasks, failures) {
  if (!failures) return tasks.replace(/^- \[ \] \*\*T-FIXCHECK .*\r?\n/gm, '');
  const from = tasks.search(/^## In Progress/m);
  const queue = tasks.match(/^## Queue[ \t]*\r?\n(?:[ \t]*\r?\n)*/m);
  if (from < 0 || !queue) return tasks;
  const rest = tasks.slice(queue.index + queue[0].length);
  const next = rest.search(/^## /m);
  const waiting = tasks.slice(from, queue.index) + (next < 0 ? rest : rest.slice(0, next));
  if (/^- \[ \]/m.test(waiting)) return tasks;
  return `${tasks.slice(0, queue.index)}## Queue\n${TASK}\n\n${rest}`;
}

/** The new file text, or '' when nothing is left to fix. */
export function updateFailures(old, kind, body = '') {
  const parts = splitParts(old);
  if (kind === 'web-pass') parts.web = '';
  else if (kind === 'web-fail') parts.web = `${WEB}\n\n${body.trim()}`;
  else if (kind === 'android') parts.android = `${ANDROID}\n\n${body.trim()}`;
  else throw new Error(`Unknown kind: ${kind}`);
  const text = [parts.web, parts.android].filter(Boolean).join('\n\n');
  return text ? `${text}\n` : '';
}

/** Failing tests from Playwright JSON results, one line each, without color codes. */
export function failingTests(results) {
  const lines = [];
  const clean = (text) =>
    // eslint-disable-next-line no-control-regex
    text.replace(/\u001b\[[0-9;]*m/g, '').replace(/\s+/g, ' ').trim().slice(0, 400);
  const walk = (suite) => {
    for (const spec of suite.specs || []) {
      for (const test of spec.tests || []) {
        if (test.status !== 'unexpected' && test.status !== 'flaky') continue;
        const tag = test.status === 'flaky' ? ' [flaky: passed on retry, check only if it repeats]' : '';
        const error = clean(test.results?.[0]?.error?.message || 'failed');
        lines.push(`- **${spec.file} :: ${spec.title}** (${test.projectName || 'default'})${tag}: ${error}`);
      }
    }
    for (const sub of suite.suites || []) walk(sub);
  };
  for (const suite of results.suites || []) walk(suite);
  return lines;
}

/**
 * One more full check failed. The pipeline stops for the owner only when it is
 * really stuck: the same test failed three checks in a row, or six checks in a
 * row failed for any reason. New failures after a fix start again at one (on
 * December 29 it stopped although each check had failed on something else).
 */
export function countStrike(state, body) {
  const names = body
    .split('\n')
    .filter((line) => line.startsWith('- ') && !line.includes('[flaky:'))
    .map((line) => line.match(/^- \*\*(.+?)\*\* \(/)?.[1] ?? 'no readable results');
  const before = state.regression_strikes || {};
  const strikes = {};
  for (const name of names) strikes[name] = (before[name] || 0) + 1;
  const attempts = (state.regression_fix_attempts || 0) + 1;
  const stuck = Object.keys(strikes).find((name) => strikes[name] >= 3);
  const next = { ...state, regression_fix_attempts: attempts, regression_strikes: strikes };
  if (stuck) next.pause_reason = `The same test failed three full checks in a row: ${stuck}`;
  else if (attempts >= 6) next.pause_reason = 'Six full checks in a row failed';
  if (stuck || attempts >= 6) next.paused = true;
  return next;
}

/** What failed in all parts of the full check. */
export function readHalves(folder) {
  const lines = [];
  const parts = fs.readdirSync(folder).filter((name) => name.startsWith('full-check-half-')).sort();
  for (const part of parts) {
    const file = (name) => path.join(folder, part, name);
    if (fs.readFileSync(file('exit.txt'), 'utf8').trim() === '0') continue;
    let found = [];
    try {
      found = failingTests(JSON.parse(fs.readFileSync(file('results.json'), 'utf8')));
    } catch {
      /* No readable results: the error output below says why. */
    }
    if (!found.length) {
      const output = fs.existsSync(file('stderr.txt')) ? fs.readFileSync(file('stderr.txt'), 'utf8') : '';
      found = ['- Playwright failed; see stderr:', '```', output.slice(-1500), '```'];
    }
    lines.push(...found);
  }
  return lines.join('\n');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [kind, from] = process.argv.slice(2);
  const old = fs.existsSync(FILE) ? fs.readFileSync(FILE, 'utf8') : '';
  let body = '';
  if (kind === 'web-fail') body = readHalves(from);
  else if (from) body = fs.readFileSync(from, 'utf8');
  const text = updateFailures(old, kind, body);
  fs.mkdirSync('.autopilot', { recursive: true });
  if (text) fs.writeFileSync(FILE, text);
  else fs.rmSync(FILE, { force: true });
  if (fs.existsSync('TASKS.md')) {
    fs.writeFileSync('TASKS.md', queueFix(fs.readFileSync('TASKS.md', 'utf8'), text));
  }
  if (kind === 'web-fail') {
    const state = JSON.parse(fs.readFileSync('.autopilot/state.json', 'utf8'));
    fs.writeFileSync('.autopilot/state.json', JSON.stringify(countStrike(state, body), null, 2) + '\n');
  }
}
