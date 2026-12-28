#!/usr/bin/env node
/**
 * Moves older finished tasks from the `## Done` section of TASKS.md to
 * `.autopilot/DONE_ARCHIVE.md` and keeps the newest 8, so a run reads less.
 * `tidy-tasks.mjs` calls this before every save, so nobody has to run it.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const KEEP_RECENT = 8;
const TASKS = 'TASKS.md';
const ARCHIVE = '.autopilot/DONE_ARCHIVE.md';
/** The workflow queues this task again when its name is not in TASKS.md. */
const ALWAYS_KEEP = /^- \[x\] \*\*T-CLEANUP\b/;

/** Plain text in, plain text out, so it can be tested without files. */
export function archiveDone(tasks, archive) {
  const section = tasks.match(/^## Done[ \t]*\n([\s\S]*?)(?=^## |(?![\s\S]))/m);
  if (!section) return { tasks, archive, moved: 0 };
  // One item is its task line plus the lines under it.
  const items = section[1]
    .split(/^(?=- \[)/m)
    .map((item) => item.trim())
    .filter(Boolean);
  const keep = items.filter(
    (item, index) => index < KEEP_RECENT || ALWAYS_KEEP.test(item) || !item.startsWith('- [x]'),
  );
  const old = items.filter((item) => !keep.includes(item));
  if (old.length === 0) return { tasks, archive, moved: 0 };
  const known = new Set(archive.split(/^(?=- \[)/m).map((item) => item.trim()));
  const added = old.filter((item) => !known.has(item));
  const start = section.index;
  const end = start + section[0].length;
  const rest = tasks.slice(end);
  return {
    tasks: `${tasks.slice(0, start)}## Done\n\n${keep.join('\n')}\n${rest ? `\n${rest}` : ''}`,
    archive: added.length ? `${archive.trimEnd()}\n${added.join('\n')}\n` : archive,
    moved: old.length,
  };
}

/** Saves the archive first, so a stop halfway never loses a finished task. */
export function archiveDoneFiles() {
  const archive = fs.existsSync(ARCHIVE)
    ? fs.readFileSync(ARCHIVE, 'utf8')
    : '# WonderBook: Completed Tasks Archive\n\n';
  const next = archiveDone(fs.readFileSync(TASKS, 'utf8'), archive);
  if (next.moved === 0) return 0;
  fs.mkdirSync(path.dirname(ARCHIVE), { recursive: true });
  fs.writeFileSync(ARCHIVE, next.archive);
  fs.writeFileSync(TASKS, next.tasks);
  return next.moved;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const moved = archiveDoneFiles();
  console.log(moved ? `Moved ${moved} finished tasks to the archive.` : 'Nothing to move.');
}
