#!/usr/bin/env node
/**
 * WonderBook — static Android / Google Play Families compliance check.
 *
 * Guards the 2026 baseline documented in AGENTS.md without needing a Gradle
 * daemon or an Android SDK on the runner:
 *   1. `compileSdkVersion` / `targetSdkVersion` are 36 (Android 16).
 *   2. `com.google.android.gms.permission.AD_ID` is stripped via `tools:node="remove"`.
 *   3. 16 KB ELF page alignment: `jniLibs.useLegacyPackaging = false`.
 *   4. `@capacitor-community/sqlite >= 7.0.1` (16 KB aligned `sqlcipher-android`).
 *   5. AGP `>= 8.5.1`.
 *
 * Usage: npm run verify:android
 */
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const results = [];

const read = (rel) => {
  const abs = path.join(root, rel);
  if (!fs.existsSync(abs)) return null;
  return fs.readFileSync(abs, 'utf8');
};

/** Report one check. `status`: 'pass' | 'fail' | 'warn'. */
function check(name, status, detail) {
  results.push({ name, status, detail });
}

/** Compare dotted numeric versions (`36`, `8.5.1`). Returns -1 | 0 | 1. */
function compareVersions(a, b) {
  const pa = String(a).split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b).split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i += 1) {
    const x = pa[i] ?? 0;
    const y = pb[i] ?? 0;
    if (x !== y) return x > y ? 1 : -1;
  }
  return 0;
}

// ---------------------------------------------------------------- 1. SDK 36
const variables = read('android/variables.gradle');
if (!variables) {
  check('Android SDK levels', 'fail', 'android/variables.gradle is missing');
} else {
  const level = (key) => {
    const m = variables.match(new RegExp(`${key}\\s*=\\s*(\\d+)`));
    return m ? m[1] : null;
  };
  const compileSdk = level('compileSdkVersion');
  const targetSdk = level('targetSdkVersion');
  const problems = [];
  if (compileSdk === null) problems.push('compileSdkVersion not declared');
  else if (compareVersions(compileSdk, 36) < 0) problems.push(`compileSdkVersion ${compileSdk} < 36`);
  if (targetSdk === null) problems.push('targetSdkVersion not declared');
  else if (compareVersions(targetSdk, 36) < 0) problems.push(`targetSdkVersion ${targetSdk} < 36`);
  check(
    'Android SDK levels',
    problems.length === 0 ? 'pass' : 'fail',
    problems.length === 0
      ? `compileSdk ${compileSdk}, targetSdk ${targetSdk}`
      : problems.join('; ')
  );
}

// --------------------------------------------------- 2. AD_ID stripped
const manifest = read('android/app/src/main/AndroidManifest.xml');
if (!manifest) {
  check('Advertising ID removed', 'fail', 'android/app/src/main/AndroidManifest.xml is missing');
} else {
  const adIdTag = manifest.match(/<uses-permission\b[^>]*AD_ID[^>]*>/g) ?? [];
  const stripped = adIdTag.some(
    (tag) => /android:name\s*=\s*"com\.google\.android\.gms\.permission\.AD_ID"/.test(tag) &&
      /tools:node\s*=\s*"remove"/.test(tag)
  );
  const hasToolsNs = /xmlns:tools\s*=\s*"http:\/\/schemas\.android\.com\/tools"/.test(manifest);
  if (!stripped) {
    check('Advertising ID removed', 'fail', 'AD_ID is not declared with tools:node="remove"');
  } else if (!hasToolsNs) {
    check('Advertising ID removed', 'fail', 'xmlns:tools namespace is missing from <manifest>');
  } else {
    check('Advertising ID removed', 'pass', 'com.google.android.gms.permission.AD_ID → tools:node="remove"');
  }
}

// ------------------------------------- 3. 16 KB page alignment (packaging)
const appGradle = read('android/app/build.gradle');
if (!appGradle) {
  check('16 KB ELF alignment', 'fail', 'android/app/build.gradle is missing');
} else {
  const packagingBlock = appGradle.match(/packaging\s*\{[\s\S]*?\n\}/);
  const legacyPackaging = appGradle.match(/useLegacyPackaging\s*=\s*(\w+)/);
  if (!packagingBlock) {
    check('16 KB ELF alignment', 'fail', 'no `packaging { jniLibs { ... } }` block found');
  } else if (!legacyPackaging) {
    check('16 KB ELF alignment', 'fail', 'jniLibs.useLegacyPackaging is not set');
  } else if (legacyPackaging[1] !== 'false') {
    check('16 KB ELF alignment', 'fail', `jniLibs.useLegacyPackaging = ${legacyPackaging[1]} (must be false)`);
  } else {
    check('16 KB ELF alignment', 'pass', 'jniLibs.useLegacyPackaging = false');
  }
}

// ------------------------------- 4. @capacitor-community/sqlite >= 7.0.1
const pkgRaw = read('package.json');
let pkg = null;
try {
  pkg = pkgRaw ? JSON.parse(pkgRaw) : null;
} catch {
  pkg = null;
}
if (!pkg) {
  check('SQLite plugin version', 'fail', 'package.json is missing or invalid JSON');
} else {
  const declared =
    pkg.dependencies?.['@capacitor-community/sqlite'] ??
    pkg.devDependencies?.['@capacitor-community/sqlite'] ??
    null;
  if (declared === null) {
    // T1b-3 installs the plugin; until then the check is informational only so
    // `verify:android` stays green and still guards everything already shipped.
    check('SQLite plugin version', 'warn', 'not installed yet (pending T1b-3)');
  } else {
    const version = String(declared).match(/\d+\.\d+\.\d+/)?.[0] ?? null;
    if (!version) {
      check('SQLite plugin version', 'fail', `unparsable version "${declared}"`);
    } else if (compareVersions(version, '7.0.1') < 0) {
      check('SQLite plugin version', 'fail', `@capacitor-community/sqlite ${version} < 7.0.1`);
    } else {
      check('SQLite plugin version', 'pass', `@capacitor-community/sqlite ${version}`);
    }
  }
}

// -------------------------------------------------------- 5. AGP >= 8.5.1
const rootGradle = read('android/build.gradle');
if (!rootGradle) {
  check('Android Gradle Plugin', 'fail', 'android/build.gradle is missing');
} else {
  const agp = rootGradle.match(/com\.android\.tools\.build:gradle:([\d.]+)/);
  if (!agp) {
    check('Android Gradle Plugin', 'fail', 'AGP classpath not found');
  } else if (compareVersions(agp[1], '8.5.1') < 0) {
    check('Android Gradle Plugin', 'fail', `AGP ${agp[1]} < 8.5.1`);
  } else {
    check('Android Gradle Plugin', 'pass', `AGP ${agp[1]}`);
  }
}

// ------------------------------------------------------------- reporting
const icon = { pass: '\u2714', fail: '\u2716', warn: '\u26a0' };
// ---------------------------------------------------------- Clock strip color
// White clock icons sit on this color when an older WebView keeps our page out
// of the strips. The light default made them invisible.
{
  const styles = read('android/app/src/main/res/values/styles.xml') ?? '';
  const color = styles.match(/name="AppTheme\.NoActionBar"[\s\S]*?android:windowBackground">#([0-9a-fA-F]{6})</)?.[1];
  const parts = (color ?? 'ffffff').match(/../g).map((part) => parseInt(part, 16));
  const isDark = Math.max(...parts) < 100;
  check('Dark clock strip', isDark ? 'pass' : 'fail', color ? `windowBackground #${color}` : 'windowBackground is not set');
}

console.log('WonderBook — Android compliance check\n');
for (const { name, status, detail } of results) {
  console.log(`  ${icon[status]} ${name}: ${detail}`);
}
const failures = results.filter((r) => r.status === 'fail');
const warnings = results.filter((r) => r.status === 'warn');
console.log(
  `\n${results.length - failures.length - warnings.length} passed, ${warnings.length} warning(s), ${failures.length} failed`
);

if (failures.length > 0) {
  console.error('\nAndroid compliance FAILED — fix the items above before building an AAB.');
  process.exit(1);
}
console.log('\nAndroid compliance OK.');
