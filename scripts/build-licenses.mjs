#!/usr/bin/env node
/**
 * Writes `public/licenses.txt`: the full license text of everything that ships
 * inside the app. The build runs it, so an updated package brings its new text.
 *
 * Packages in `dependencies` are read from node_modules, and the build stops
 * when one has no license file. Parts that only the Android build pulls in are
 * listed in ANDROID_PARTS, with their texts in `scripts/licenses/`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) =>
  fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n').trim();

/** Packages that ship because another package needs them. */
const ALSO_BUNDLED = ['scheduler'];

const ANDROID_PARTS = [
  {
    name: 'SQLCipher for Android (Zetetic LLC)',
    file: 'scripts/licenses/sqlcipher-android.txt',
  },
  {
    name: 'AndroidX libraries (The Android Open Source Project) and Apache Cordova (The Apache Software Foundation), Apache License 2.0',
    file: 'scripts/licenses/apache-2.0.txt',
  },
];

const INTRO = `WONDERBOOK LICENSE TEXTS

WonderBook is built with the open source parts below. Each one keeps its own license.

Story text is adapted from Wikipedia under CC BY-SA 4.0. Photos, sounds and planet maps are listed one by one in the app, with the maker and the license. Read those licenses at:
https://creativecommons.org/licenses/by-sa/4.0/
https://creativecommons.org/licenses/by/4.0/
https://creativecommons.org/publicdomain/zero/1.0/
Older versions (2.0, 2.5 and 3.0) are at the same address with their own number.

The source code of @capgo/native-purchases (MPL-2.0) is at:
https://github.com/Cap-go/capacitor-native-purchases`;

function packageLicense(name) {
  const folder = path.join(root, 'node_modules', name);
  const file = fs
    .readdirSync(folder)
    .find((entry) => /^licen[cs]e(\.(txt|md))?$/i.test(entry));
  if (!file) {
    throw new Error(`${name} has no license file. Add its text by hand.`);
  }
  return read(path.join('node_modules', name, file));
}

const packages = [
  ...Object.keys(JSON.parse(read('package.json')).dependencies),
  ...ALSO_BUNDLED,
].sort();

/** Parts with exactly the same text share one entry. */
const entries = new Map();
const add = (name, text) =>
  entries.set(text, [...(entries.get(text) ?? []), name]);

for (const name of packages) add(name, packageLicense(name));
add('Lexend font', read('src/styles/fonts/OFL.txt'));
for (const part of ANDROID_PARTS) add(part.name, read(part.file));

const line = '='.repeat(60);
const body = [...entries].map(
  ([text, names]) => `${line}\n${names.join('\n')}\n${line}\n\n${text}`,
);
fs.writeFileSync(
  path.join(root, 'public/licenses.txt'),
  `${[INTRO, ...body].join('\n\n')}\n`,
);
console.log(`build-licenses: ${entries.size} license texts written.`);
