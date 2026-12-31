/**
 * Acts out what can go wrong when a run saves its work, in throwaway git
 * folders: nothing may be lost, and a failed save may never look like a good
 * one. Also checks the list of failures the next run fixes first.
 */
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { countStrike, failingTests, queueFix, readHalves, updateFailures } from '../.github/scripts/failures.mjs';
import { modelLooked, nextStep } from '../.github/scripts/queue-layout-fix.mjs';
import { finish, reviewTask } from '../.github/scripts/review-run.mjs';
import { apkTime, findProblems, takenTime } from '../.github/scripts/picture-problems.mjs';

const script = path.resolve('.github/scripts/ci-push.sh');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-pipeline-'));
const env = {
  ...process.env,
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_AUTHOR_NAME: 't',
  GIT_AUTHOR_EMAIL: 't@example.com',
  GIT_COMMITTER_NAME: 't',
  GIT_COMMITTER_EMAIL: 't@example.com',
  CI_PUSH_WAIT: '0',
};
for (const name of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE']) delete env[name];
const git = (cwd, ...args) => execFileSync('git', args, { cwd, env, encoding: 'utf8', stdio: 'pipe' }).trim();
const write = (cwd, file, text) => {
  fs.mkdirSync(path.dirname(path.join(cwd, file)), { recursive: true });
  fs.writeFileSync(path.join(cwd, file), text);
};
const commit = (cwd, files, message) => {
  for (const [file, text] of Object.entries(files)) write(cwd, file, text);
  git(cwd, 'add', '-A');
  git(cwd, 'commit', '-qm', message);
};
let count = 0;
/** Two people start from the same main; `other` pushes first, then `mine` saves. */
function clash(other, mine) {
  const dir = path.join(root, String((count += 1)));
  fs.mkdirSync(dir);
  git(dir, 'init', '-q', '--bare', '-b', 'main', 'origin.git');
  const [a, b] = ['a', 'b'].map((name) => path.join(dir, name));
  git(dir, 'clone', '-q', 'origin.git', 'a');
  git(a, 'checkout', '-q', '-B', 'main');
  commit(a, { 'TASKS.md': 'one\n', '.autopilot/state.json': '{"n":0}\n', 'RUN_LOG.md': 'log\n' }, 'start');
  git(a, 'push', '-q', 'origin', 'main');
  git(dir, 'clone', '-q', 'origin.git', 'b');
  if (other) {
    commit(b, other, 'other');
    git(b, 'push', '-q', 'origin', 'main');
  }
  commit(a, mine, 'mine');
  const before = git(a, 'rev-parse', 'HEAD');
  const code = spawnSync('bash', [script], { cwd: a, env, encoding: 'utf8' }).status;
  git(a, 'fetch', '-q', 'origin');
  return { a, code, before, onMain: (file) => git(a, 'show', `origin/main:${file}`) };
}

try {
  let r = clash(null, { 'work.txt': 'w\n' });
  assert.equal(r.code, 0);
  assert.equal(r.onMain('work.txt'), 'w');

  r = clash({ 'photo.txt': 'p\n' }, { 'work.txt': 'w\n' });
  assert.equal(r.code, 0, 'different files are joined');
  assert.equal(r.onMain('photo.txt') + r.onMain('work.txt'), 'pw');

  r = clash(
    { '.autopilot/state.json': '{"n":9}\n', 'photo.txt': 'p\n' },
    { '.autopilot/state.json': '{"n":1}\n', 'work.txt': 'w\n' },
  );
  assert.equal(r.code, 0, 'a clash in the state file alone never stops a save');
  assert.equal(r.onMain('.autopilot/state.json'), '{"n":1}');
  assert.equal(r.onMain('photo.txt') + r.onMain('work.txt'), 'pw');

  r = clash({ 'TASKS.md': 'theirs\n' }, { 'TASKS.md': 'mine\n', 'work.txt': 'w\n' });
  assert.equal(r.code, 3, 'a real clash is never reported as saved');
  assert.equal(r.onMain('TASKS.md'), 'theirs', 'the other change stays');
  assert.equal(git(r.a, 'rev-parse', 'HEAD'), r.before, 'the work is still there to keep');
  assert.equal(git(r.a, 'status', '--porcelain'), '');
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}

// A review run keeps its report and nothing else, whatever the model did.
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-review-'));
  try {
    const list = '## In Progress\n\n## Queue\n- [ ] **T-REVIEW1 (Start):** Look.\n- [ ] **T-REVIEW2 (Story):** Look.\n\n## Later\n\n## Done\n\n- [x] **T1:** Old.\n';
    git(dir, 'init', '-q', '-b', 'main');
    commit(dir, { 'TASKS.md': list, 'src/a.ts': 'good\n', '.gitignore': 'node_modules\n' }, 'start');
    write(dir, 'node_modules/x', 'x');
    const start = git(dir, 'rev-parse', 'HEAD');
    const report = '.autopilot/review/T-REVIEW1.md';
    const tasks = () => fs.readFileSync(path.join(dir, 'TASKS.md'), 'utf8');
    const state = () => git(dir, 'status', '--porcelain', '-uall').split('\n').map((line) => line.trim().split(' ').pop()).join(' ');
    const fresh = () => { git(dir, 'reset', '-q', '--hard', start); git(dir, 'clean', '-fdq'); };
    assert.equal(reviewTask(list), 'T-REVIEW1');
    assert.equal(reviewTask(list.replace('T-REVIEW1 ', 'T9 ')), '', 'a normal task first is a normal run');
    assert.equal(reviewTask(list.replace('## In Progress\n', '## In Progress\n- [ ] **T8 (Now):** x\n')), '');

    write(dir, 'src/a.ts', 'changed\n');
    write(dir, 'e2e/zz.spec.ts', 'x');
    commit(dir, { 'src/b.ts': 'even a commit' }, 'sneaky');
    write(dir, report, '# One\n\n## Finished\n');
    write(dir, 'PLAN_REQUEST.md', 'x');
    finish('T-REVIEW1', start, false, dir);
    assert.equal(git(dir, 'rev-parse', 'HEAD'), start);
    assert.equal(state(), `TASKS.md ${report}`);
    assert.equal(fs.readFileSync(path.join(dir, 'src/a.ts'), 'utf8'), 'good\n');
    assert.ok(fs.existsSync(path.join(dir, 'node_modules/x')));
    assert.equal(reviewTask(tasks()), 'T-REVIEW2');
    assert.match(tasks(), /## Done\n\n- \[x\] \*\*T-REVIEW1 \(Start\):\*\* Report in/);
    // The last lock looks at the finished commit, so a change made on the way is caught too.
    const allowed = path.resolve('.github/scripts/review-allowed.sh');
    const check = () => spawnSync('bash', [allowed, 'T-REVIEW1', start], { cwd: dir, env }).status;
    commit(dir, {}, 'report');
    assert.equal(check(), 0);
    commit(dir, { 'src/a.ts': 'late\n' }, 'late');
    assert.equal(check(), 1);

    fresh();
    write(dir, report, '# Half\n');
    finish('T-REVIEW1', start, false, dir);
    assert.equal(tasks(), list, 'half a report gets one more run');
    commit(dir, {}, 'half');
    const half = git(dir, 'rev-parse', 'HEAD');
    write(dir, report, '# Half and more\n');
    finish('T-REVIEW1', half, false, dir);
    assert.equal(reviewTask(tasks()), 'T-REVIEW2', 'and then the next one comes');

    fresh();
    finish('T-REVIEW1', start, true, dir);
    assert.equal(state(), '', 'a busy model costs the task nothing');
    finish('T-REVIEW1', start, false, dir);
    assert.match(tasks(), /T-REVIEW2 .*\n- \[ \] \*\*T-REVIEW1 .*\(second try\)\n\n## Later/);
    commit(dir, {}, 'moved');
    finish('T-REVIEW1', git(dir, 'rev-parse', 'HEAD'), false, dir);
    assert.match(tasks(), /\[x\] \*\*T-REVIEW1 .*No report/);

    fresh();
    fs.mkdirSync(path.join(dir, '.autopilot/review'), { recursive: true });
    fs.symlinkSync('/etc/hostname', path.join(dir, report));
    finish('T-REVIEW1', start, false, dir);
    assert.ok(!fs.existsSync(path.join(dir, report)), 'a link is never followed');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// The web check and the Android check never delete each other's findings.
const both = updateFailures(updateFailures('', 'android', 'app crashed'), 'web-fail', '- test A');
assert.match(both, /test A[\s\S]*app crashed/);
const androidOnly = updateFailures(both, 'web-pass');
assert.match(androidOnly, /app crashed/);
assert.doesNotMatch(androidOnly, /test A/);
assert.equal(updateFailures(updateFailures('', 'web-fail', 'x'), 'web-pass'), '');

// The run timer starts nothing with an empty list, so a failed check adds a task.
{
  const list = (queue) => `## In Progress\n\n## Queue\n${queue}\n## Waiting (Do Not Pick)\n- [ ] **T1**\n`;
  const queued = queueFix(list(''), 'a failure');
  assert.match(queued, /^## In Progress\n\n## Queue\n- \[ \] \*\*T-FIXCHECK .*\n\n## Waiting/);
  assert.equal(queueFix(queued, 'a failure'), queued, 'never queued twice');
  assert.equal(queueFix(queued, ''), list(''), 'a check that passes takes it off again');
  const busy = list('- [ ] **T2**\n');
  assert.equal(queueFix(busy, 'a failure'), busy, 'a run that is coming fixes it anyway');
  assert.equal(queueFix(busy, ''), busy);
  const going = queued.replace('## In Progress\n', '## In Progress\n- [ ] **T3**\n').replace(/^- \[ \] \*\*T-FIXCHECK .*\n/m, '');
  assert.equal(queueFix(going, 'a failure'), going);
}
const twice = updateFailures(updateFailures(both, 'android', 'second crash'), 'web-fail', '- test B');
assert.doesNotMatch(twice, /app crashed|test A/, 'old findings are replaced, not piled up');

const result = (status, message) => ({ status, projectName: 'phone', results: [{ error: { message } }] });
const results = {
  suites: [{ specs: [], suites: [{ specs: [
    { file: 'a.spec.ts', title: 'one', tests: [result('unexpected', '\u001b[31mTimeout\u001b[39m\n of 30s')] },
    { file: 'a.spec.ts', title: 'two', tests: [result('expected', '')] },
  ] }] }],
};
assert.deepEqual(failingTests(results), ['- **a.spec.ts :: one** (phone): Timeout of 30s']);

const halves = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-halves-'));
try {
  write(halves, 'full-check-half-1/exit.txt', '1\n');
  write(halves, 'full-check-half-1/results.json', JSON.stringify(results));
  write(halves, 'full-check-half-2/exit.txt', '1\n');
  write(halves, 'full-check-half-2/results.json', '');
  write(halves, 'full-check-half-2/stderr.txt', 'server did not start');
  assert.match(readHalves(halves), /:: one[\s\S]*server did not start/);
  write(halves, 'full-check-half-3/exit.txt', '1\n');
  write(halves, 'full-check-half-3/results.json', '');
  write(halves, 'full-check-half-3/stderr.txt', 'the third part broke');
  assert.match(readHalves(halves), /the third part broke/);
  write(halves, 'full-check-half-1/exit.txt', '0\n');
  assert.doesNotMatch(readHalves(halves), /:: one/);
} finally {
  fs.rmSync(halves, { recursive: true, force: true });
}

// The pipeline pauses when it is stuck on one test, not when each check finds something new.
const failed = (...names) => names.map((name) => `- **a.spec.ts :: ${name}** (phone): Error: x`).join('\n');
const check = (...bodies) => bodies.reduce(countStrike, { paused: false, last_outcome: 'main' });
assert.equal(check(failed('one'), failed('two'), failed('three')).paused, false);
assert.equal(check(failed('one'), failed('one'), failed('two'), failed('one')).paused, false);
const stuck = check(failed('one', 'two'), failed('one'), failed('three', 'one'));
assert.equal(stuck.paused, true);
assert.match(stuck.pause_reason, /a\.spec\.ts :: one/);
assert.equal(stuck.last_outcome, 'main', 'the rest of the state stays');
const shaky = '- **a.spec.ts :: one** (phone) [flaky: passed on retry, check only if it repeats]: x';
assert.equal(check(shaky, shaky, shaky).paused, false, 'a test that passed on retry is no strike');
assert.equal(check('- Playwright failed; see stderr:', '- Playwright failed; see stderr:', '- Playwright failed; see stderr:').paused, true);
assert.equal(check(...['a', 'b', 'c', 'd', 'e', 'f'].map((name) => failed(name))).paused, true, 'six bad checks in a row stop it');

// The app pictures: only real layout problems reach the next run.
const notes = [
  'Taken December 29, 2026 at 19:02 UTC in Android emulators.',
  'APK time: 2026-12-29T10:54:54Z',
  'phone-upright-swipe-parents: [data-parents-trigger] did not come',
  'tablet-upright-swipe-trophies: [data-trophies-panel] did not come',
  'tablet-sideways-swipe-story: the app page did not come',
  'phone-upright-buttons-explore: a photo did not come: whale.webp after 25 seconds',
  'phone-upright-buttons-story: "Listen" is under the Android buttons',
  'phone-upright-buttons-story: "Listen" is under the Android buttons',
  'tablet-sideways-buttons-top10: the page is 12px too wide',
  'phone-upright-swipe-quiz: the clock icons are hard to see (1.4 to 1)',
  'phone-upright-buttons-shelf: DeepSeek sees: the title is cut off',
  'largetablet-upright-swipe-story: "The Tallest Volcano" is cut off',
  'smallphone-upright-both-quiz: DeepSeek sees: Next covers the last answer',
].join('\n');
assert.equal(apkTime(notes), '2026-12-29T10:54:54Z');
// Two sets of the same APK are two sets.
assert.equal(takenTime(notes), 'December 29, 2026 at 19:02');
assert.deepEqual(
  findProblems(notes).map((line) => line.split(':')[0]),
  ['phone-upright-swipe-parents', 'phone-upright-buttons-story', 'tablet-sideways-buttons-top10', 'phone-upright-swipe-quiz', 'phone-upright-buttons-shelf', 'largetablet-upright-swipe-story', 'smallphone-upright-both-quiz'],
);

// A thorough check queues its fixing once, and only when nothing else waits.
const empty = '## In Progress\n\n## Queue\n\n## Waiting for P1 (Do Not Pick)\n- [ ] **T1:** x\n\n## Done\n';
const step = (more) => nextStep({ tasks: empty, problems: ['x'], left: 0, byHand: true, ...more });
assert.match(step().tasks, /^## In Progress\n\n## Queue\n- \[ \] \*\*T-LAYOUT .*\n\n## Waiting/);
assert.equal(step().checksLeft, 2);
assert.equal(step({ byHand: false, left: 2 }).checksLeft, 1);
assert.equal(step({ byHand: false, left: 1 }).checksLeft, 0, 'it stops after two more checks');
assert.deepEqual(step({ problems: [], left: 2, byHand: false }), { tasks: empty, queued: false, checksLeft: 0 });
// A check the model could not see is not done: one more comes with the next APK.
const said = (n) => `DeepSeek really looked at ${n} of 42 groups of pictures.`;
assert.deepEqual([0, 20, 21, 42].map((n) => modelLooked(said(n))), [false, false, true, true]);
assert.equal(modelLooked('no line about it'), false);
assert.equal(step({ problems: [], looked: false }).checksLeft, 1);
assert.equal(step({ looked: false, byHand: false, left: 1 }).checksLeft, 0, 'a wrong alarm never goes round');
const busy = empty.replace('## Queue\n', '## Queue\n- [ ] **T2:** y\n');
assert.equal(step({ tasks: busy }).tasks, busy, 'a run that is coming gets the list anyway');

console.log('pipeline: saving and failure list tests passed.');
