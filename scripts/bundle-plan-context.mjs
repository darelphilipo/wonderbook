#!/usr/bin/env node
/**
 * Complexity Gate Bundler
 * Generates a single copy-pasteable PLAN_REQUEST.md for manual Gemini planning.
 * Usage: node scripts/bundle-plan-context.mjs <task-id> "<reason>" [file1 file2 ...]
 */
import fs from 'node:fs';
import path from 'node:path';

const [, , taskId = 'UNKNOWN', reason = 'Complex architectural or multi-file task', ...extraFiles] = process.argv;

function readIfExists(p, maxChars = 12000) {
  if (!fs.existsSync(p)) return null;
  const content = fs.readFileSync(p, 'utf8');
  return content.length > maxChars ? content.slice(0, maxChars) + '\n... [truncated]' : content;
}

const out = [];
out.push(`# PLAN REQUEST — ${taskId}`);
out.push('');
out.push(`> **Why Autopilot Paused:** ${reason}`);
out.push('> **How to Resume:** Paste this file into Gemini, then reply on the `needs-human-plan` GitHub Issue with `/plan <paste Gemini plan>`.');
out.push('');

const contextMd = readIfExists('CONTEXT.md');
if (contextMd) {
  out.push('## CONTEXT.md');
  out.push('```markdown');
  out.push(contextMd);
  out.push('```');
  out.push('');
}

const tasksMd = readIfExists('TASKS.md', 6000);
if (tasksMd) {
  out.push('## TASKS.md');
  out.push('```markdown');
  out.push(tasksMd);
  out.push('```');
  out.push('');
}

const researchBrief = readIfExists(path.join('.autopilot/research', `${taskId}.md`));
if (researchBrief) {
  out.push(`## Pre-Flight Research Brief (${taskId})`);
  out.push('```markdown');
  out.push(researchBrief);
  out.push('```');
  out.push('');
}

const regFailures = readIfExists('.autopilot/regression-failures.md');
if (regFailures) {
  out.push('## Active Regression Failures');
  out.push('```markdown');
  out.push(regFailures);
  out.push('```');
  out.push('');
}

for (const file of extraFiles) {
  const body = readIfExists(file, 15000);
  if (body !== null) {
    const ext = path.extname(file).replace('.', '') || 'txt';
    out.push(`## File: \`${file}\``);
    out.push('```' + ext);
    out.push(body);
    out.push('```');
    out.push('');
  }
}

fs.writeFileSync('PLAN_REQUEST.md', out.join('\n'), 'utf8');
console.log(`Generated PLAN_REQUEST.md for ${taskId} (${extraFiles.length} source files bundled).`);
