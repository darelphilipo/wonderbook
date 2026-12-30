/**
 * Hands what the emulator pictures found to the next run.
 *
 *   node .github/scripts/picture-problems.mjs <notes of the app-pictures release>
 *
 * Each set of pictures is read once: the time it was taken goes
 * to `.autopilot/pictures-read.txt`, since one APK can get more than one set. What is wrong goes to
 * `.autopilot/picture-problems.md`, which the run fixes and then deletes. Slow
 * photos and an emulator that died are not the app's fault, so they stay out.
 */
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const READ = '.autopilot/pictures-read.txt';
const PROBLEMS = '.autopilot/picture-problems.md';
const LAYOUT = /is under the (clock|Android buttons)$|is off the side$|is cut off$|px too wide$|the clock icons are hard to see/;
const SEEN = /^[a-z0-9-]+: DeepSeek sees: \S/;
// Phones only: the tablet emulator often dies on My Trophies, which reads the same.
const NOT_FOUND = /^(small)?phone-.*: (nav |main )?[[.][^:]* did not come$/;

/** The lines worth fixing, each one once. */
export function findProblems(notes) {
  const lines = notes
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => /^((small)?phone|(large)?tablet)-/.test(line))
    .filter((line) => LAYOUT.test(line) || NOT_FOUND.test(line) || SEEN.test(line));
  return [...new Set(lines)].slice(0, 30);
}

/** When the pictures were taken, which is new for every set. */
export function takenTime(notes) {
  return notes.match(/^Taken (.+? at \d+:\d+) UTC/m)?.[1] ?? '';
}

export function apkTime(notes) {
  return notes.match(/^APK time: (\S+)/m)?.[1] ?? '';
}

function main() {
  const notes = fs.readFileSync(process.argv[2], 'utf8');
  const time = takenTime(notes);
  const last = fs.existsSync(READ) ? fs.readFileSync(READ, 'utf8').trim() : '';
  if (!time || time === last) return console.log('No new app pictures.');
  const problems = findProblems(notes);
  if (!problems.length) return console.log('The newest app pictures show no problem.');
  fs.writeFileSync(READ, `${time}\n`);
  fs.writeFileSync(
    PROBLEMS,
    [
      '# Problems in the Newest App Pictures',
      '',
      `Found on real Android emulators, in the APK of ${apkTime(notes)}. Each line is device, way up, Android buttons and screen, then what is wrong.`,
      '',
      ...problems.map((line) => `- ${line}`),
      '',
      'First check that it is still so in the code of today: the APK can be a few runs old. Fix what is real, with a test that has the safe area set.',
      '`... did not come` means `scripts/app-pictures.mjs` could not find that part: it moved, so change `scripts/app-screens.mjs`. A wrong alarm is fixed in `CHECK` there.',
      '`smallphone` is 360 wide, `largetablet` about 1500x940, and `both` in a name means with buttons and with swipes.',
      '`DeepSeek sees` is a guess from looking at a picture. Measure that screen first at the size of the device. If it is fine, change nothing and add one short line about it to `.autopilot/pictures-fine.txt`, so it is not named again.',
      'Then delete this file and go on with the next task.',
      '',
    ].join('\n'),
  );
  console.log(`${problems.length} problems from the app pictures go to this run.`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
