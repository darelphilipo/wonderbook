#!/usr/bin/env node
import assert from 'node:assert/strict';
import { tidyTasks } from './tidy-tasks.mjs';

const task = '- [ ] **T-ONE:** Do it.\n  - **Handoff:** Half done.\n';
const tidy = `## In Progress\n${task}\n## Queue\n${task}\n## Done\n\n- [x] **T-OLD:** Did it.\n`;

assert.equal(tidyTasks(tidy), tidy, 'a tidy file stays the same');
assert.equal(
  tidyTasks(tidy.replace('Progress\n', 'Progress\n\n').replace('Queue\n', 'Queue\n \n\n')),
  tidy,
  'blank lines above the first task go away in both sections',
);
const empty = '## In Progress\n\n## Queue\n\n## Waiting (Do Not Pick)\n- [ ] **T-TWO:** Later.\n';
assert.equal(tidyTasks(empty), empty, 'an empty section keeps its blank line');
assert.equal(
  tidyTasks(empty.replace('Progress\n\n', 'Progress\n').replace('Queue\n\n', 'Queue\n')),
  empty,
  'two headings that touch get their blank line back',
);

console.log('tidy-tasks: all checks passed.');
