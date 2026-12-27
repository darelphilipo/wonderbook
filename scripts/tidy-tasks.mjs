#!/usr/bin/env node
/**
 * Removes blank lines between `## In Progress` or `## Queue` and its first
 * task. The run timer reads only the line right under each heading, so a blank
 * line there looks like no work and runs stop. An empty section gets one blank
 * line, so two headings never touch. The autopilot calls this before
 * it saves a run.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export function tidyTasks(text) {
  return text
    .replace(/^(## (?:In Progress|Queue)[ \t]*\r?\n)(?:[ \t]*\r?\n)+(?=- \[ \])/gm, '$1')
    .replace(/^(## (?:In Progress|Queue)[ \t]*\r?\n)(?=## )/gm, '$1\n');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const before = fs.readFileSync('TASKS.md', 'utf8');
  const after = tidyTasks(before);
  if (after !== before) fs.writeFileSync('TASKS.md', after);
  console.log(after === before ? 'TASKS.md is tidy.' : 'Removed blank lines above the first task.');
}
