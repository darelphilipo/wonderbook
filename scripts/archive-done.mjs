#!/usr/bin/env node
/**
 * Moves older completed tasks from TASKS.md's `## Done` section into
 * `.autopilot/DONE_ARCHIVE.md`, keeping the newest KEEP_RECENT items in TASKS.md
 * so agents stay fast and under context budgets.
 */
import fs from 'node:fs';

const KEEP_RECENT = 8;
const tasksPath = 'TASKS.md';
const archivePath = '.autopilot/DONE_ARCHIVE.md';

const raw = fs.readFileSync(tasksPath, 'utf8');
const doneMarker = '\n## Done\n';
const idx = raw.indexOf(doneMarker);
if (idx === -1) {
  console.log('No ## Done section found; nothing to archive.');
  process.exit(0);
}

const beforeDone = raw.slice(0, idx + doneMarker.length);
const afterDone = raw.slice(idx + doneMarker.length);

// Preserve any trailing section after ## Done (e.g. Manual Play Console Checklist)
const nextHeadingMatch = afterDone.match(/\n## [^\n]+/);
const doneBody = nextHeadingMatch ? afterDone.slice(0, nextHeadingMatch.index) : afterDone;
const trailing = nextHeadingMatch ? afterDone.slice(nextHeadingMatch.index) : '';

const doneLines = doneBody.split(/\r?\n/).filter((l) => l.trim().length > 0);
if (doneLines.length <= KEEP_RECENT) {
  console.log(`Only ${doneLines.length} Done items (<= ${KEEP_RECENT}); nothing to archive.`);
  process.exit(0);
}

const keep = doneLines.slice(0, KEEP_RECENT);
const toArchive = doneLines.slice(KEEP_RECENT);

fs.mkdirSync('.autopilot', { recursive: true });
let existingArchive = fs.existsSync(archivePath)
  ? fs.readFileSync(archivePath, 'utf8')
  : '# WonderBook — Completed Tasks Archive\n\n';

const newArchiveLines = toArchive.filter((line) => !existingArchive.includes(line));
if (newArchiveLines.length > 0) {
  if (!existingArchive.endsWith('\n')) existingArchive += '\n';
  existingArchive += newArchiveLines.join('\n') + '\n';
  fs.writeFileSync(archivePath, existingArchive, 'utf8');
}

const updatedTasks = beforeDone + keep.join('\n') + '\n' + trailing;
fs.writeFileSync(tasksPath, updatedTasks, 'utf8');
console.log(
  `Archived ${toArchive.length} Done items to ${archivePath}; kept ${keep.length} recent items in ${tasksPath} (${Buffer.byteLength(updatedTasks)} bytes).`
);
