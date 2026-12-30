/**
 * Review runs: a run whose task is called `T-REVIEW...` looks at the app and
 * writes one report. It may not change anything, and that does not depend on
 * the model: `finish` puts every file back and keeps only the report.
 *
 *   node review-run.mjs start                 prints the task id for the workflow
 *   node review-run.mjs finish <id> <commit> <rate limited: yes or no>
 *
 * `finish` also moves the task along in TASKS.md. A report without its last
 * line gets one more run. A run that wrote nothing goes to the end of the queue
 * once, so one hard task never holds up the night.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const FOLDER = '.autopilot/review';
const FINISHED = /^## Finished\b/m;
const AGAIN = ' (second try)';
const LONGEST = 40_000;

/** The task the next run picks: the first open one in In Progress, then Queue. */
export function reviewTask(tasks) {
  for (const heading of ['In Progress', 'Queue']) {
    const section = tasks.match(new RegExp(`^## ${heading}[ \\t]*\\n([\\s\\S]*?)(?=^## )`, 'm'));
    const first = section?.[1].match(/^- \[ \] \*\*([A-Za-z0-9-]+)/m);
    if (first) return /^T-REVIEW\d+$/.test(first[1]) ? first[1] : '';
  }
  return '';
}

export const promptFor = (id) =>
  `This is a REVIEW run. Your only task is ${id} in TASKS.md. Read ${FOLDER}/README.md first, then that task, and nothing else in TASKS.md. ` +
  `Change nothing in the app: this replaces the steps in AGENTS.md about fixing, picking tasks, updating files and tests. Every file you touch is put back after the run, except ${FOLDER}/${id}.md, your report. ` +
  `You are stopped at 22 minutes with no warning. Create the report within 5 minutes and add each finding to it as soon as you have it. If the report is already there, go on where it stops and keep what it says. ` +
  `Stop looking at 17 minutes and write the last part, which starts with the line "## Finished". Never run git commit or git push, and never run the whole test suite.`;

/** What happens to the task: done, one more run, or the back of the queue. */
export function moveTask(tasks, id, { report, before }) {
  const lines = tasks.split('\n');
  const at = lines.findIndex((line) => line.startsWith(`- [ ] **${id} `) || line.startsWith(`- [ ] **${id}(`));
  if (at < 0) return tasks;
  const task = lines[at];
  const again = task.endsWith(AGAIN);
  if (report && !FINISHED.test(report) && !before) return tasks;
  lines.splice(at, 1);
  if (report || again) {
    const title = task.match(/\*\*(.+?)\*\*/)[1].replace(/:$/, '');
    const note = report ? `Report in \`${FOLDER}/${id}.md\`.` : 'No report was written in two runs.';
    const done = lines.findIndex((line) => /^## Done\s*$/.test(line));
    lines.splice(done + 2, 0, `- [x] **${title}:** ${note}`);
  } else {
    const queue = lines.findIndex((line) => /^## Queue\s*$/.test(line));
    let end = lines.findIndex((line, index) => index > queue && line.startsWith('## '));
    while (end > queue + 1 && !lines[end - 1].trim()) end -= 1;
    lines.splice(end, 0, task + AGAIN);
  }
  return lines.join('\n');
}

export function finish(id, commit, rateLimited, cwd = '.') {
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8' });
  const file = path.join(cwd, FOLDER, `${id}.md`);
  const read = () => {
    // A link could point at any file on the machine, so only a real file counts.
    const real = fs.lstatSync(file, { throwIfNoEntry: false })?.isFile();
    return real ? fs.readFileSync(file, 'utf8').slice(0, LONGEST).trim() : '';
  };
  const written = read();
  git('reset', '-q', '--hard', commit);
  git('clean', '-fdq');
  const before = read();
  const report = written === before ? '' : written;
  if (!report && rateLimited) return 'The free model was busy, so the same review comes back later.';
  if (report) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, `${report}\n`);
  }
  const list = path.join(cwd, 'TASKS.md');
  const tasks = fs.readFileSync(list, 'utf8');
  fs.writeFileSync(list, moveTask(tasks, id, { report: report || before, before }));
  return report ? `Kept only the report of ${id}.` : `${id} wrote nothing new.`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [, , mode, id, commit, limited] = process.argv;
  if (mode === 'start') {
    const found = reviewTask(fs.readFileSync('TASKS.md', 'utf8'));
    if (found) fs.writeFileSync('/tmp/review-prompt.txt', promptFor(found));
    console.log(`id=${found}`);
  } else {
    console.log(finish(id, commit, limited === 'yes'));
  }
}
