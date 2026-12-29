/** Runs the Android and Google Play rule check with every build. */
import { spawnSync } from 'node:child_process';

const { status, stdout, stderr } = spawnSync(
  process.execPath,
  ['scripts/verify-android-compliance.mjs'],
  { encoding: 'utf8' },
);
if (status !== 0) {
  console.error(stdout + stderr);
  process.exit(1);
}
console.log('android rules: passed.');
