#!/usr/bin/env node
/**
 * Small fixture test for the Top 10 records loader (T8a, T-TOP2).
 * Checks the bundled lists load 5 to 9 lists of 10, and that a broken record
 * or a record whose story does not exist is skipped instead of breaking the tab.
 */
import { loadTop10Lists, parseTop10Lists } from '../src/content/records.ts';

let failures = 0;

const lists = loadTop10Lists();
if (lists.length < 5 || lists.length > 9) {
  console.error(`expected 5 to 9 lists, got ${lists.length}`);
  failures += 1;
}
for (const list of lists) {
  if (list.records.length !== 10) {
    console.error(`list "${list.id}": expected 10 records, got ${list.records.length}`);
    failures += 1;
  }
}

const sample = {
  lists: [
    {
      id: 'fastest',
      title: '10 Fast Things',
      records: [
        { story: 'sun', what: 'The Sun', value: '828,000 km/h', amount: 828000, from: '828,000 km/h' },
        { story: 'cheetah', what: 'A cheetah', value: '104 km/h', amount: 104, from: '104 km/h' },
      ],
    },
  ],
};
const parsed = parseTop10Lists(sample, ['sun']);
if (parsed.length !== 1 || parsed[0].records.length !== 1 || parsed[0].records[0].story !== 'sun') {
  console.error('unknown story should be skipped:', JSON.stringify(parsed));
  failures += 1;
}
const broken = structuredClone(sample);
broken.lists[0].records[0] = { ...broken.lists[0].records[0], value: '' };
broken.lists[0].records.push({ ...broken.lists[0].records[1] });
const clean = parseTop10Lists(broken, ['sun', 'cheetah']);
if (clean.length !== 1 || clean[0].records.length !== 1 || clean[0].records[0].story !== 'cheetah') {
  console.error('broken or duplicate records should be skipped:', JSON.stringify(clean));
  failures += 1;
}
if (parseTop10Lists(null, ['sun']).length !== 0) {
  console.error('bad raw data should load an empty list');
  failures += 1;
}

if (failures > 0) process.exit(1);
console.log(
  `records loader: ${lists.length} x 10 lists load, broken and unknown-story records skipped.`,
);
