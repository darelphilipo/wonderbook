#!/usr/bin/env node
import assert from 'node:assert/strict';
import { archiveDone } from './archive-done.mjs';

const done = (n) => `- [x] **T-${n}:** Did ${n}.`;
const items = Array.from({ length: 12 }, (_, i) => done(i + 1));
items[9] += '\n  - A note under it.';
items.push('- [x] **T-CLEANUP:** Merged the tests.');
const queue = '## In Progress\n\n## Queue\n- [ ] **T-NEXT:** Do it.\n\n';
const last = '## Checklist (Owner Only)\n- [ ] **P1:** Later.\n';
const tasks = `${queue}## Done\n\n${items.join('\n')}\n\n${last}`;
const start = `# Archive\n\n${done(9)}\n`;

const first = archiveDone(tasks, start);
assert.equal(
  first.tasks,
  `${queue}## Done\n\n${[...items.slice(0, 8), items[12]].join('\n')}\n\n${last}`,
  'the newest 8 and T-CLEANUP stay, and the other sections do not change',
);
assert.equal(
  first.archive,
  `# Archive\n\n${done(9)}\n${items.slice(9, 12).join('\n')}\n`,
  'older tasks move with their notes, and none is saved twice',
);
const second = archiveDone(first.tasks, first.archive);
assert.deepEqual(
  second,
  { tasks: first.tasks, archive: first.archive, moved: 0 },
  'a second run changes nothing',
);
assert.equal(archiveDone(queue, start).tasks, queue, 'no Done section is fine');

console.log('archive-done: all checks passed.');
