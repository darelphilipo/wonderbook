#!/usr/bin/env node
/**
 * Guards T12b: the Google Play purchase plugin is pinned to exactly 8.11.2,
 * imported only inside src/platform/purchases.ts through a dynamic import,
 * and the Android manifest asks for Billing while still stripping AD_ID.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

const pkg = JSON.parse(read('package.json'));
assert.equal(
  pkg.dependencies?.['@capgo/native-purchases'],
  '8.11.2',
  'the purchase plugin must be pinned to exactly 8.11.2',
);

const walk = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });

const mentions = walk(path.join(root, 'src'))
  .filter((file) => read(path.relative(root, file)).includes('@capgo/native-purchases'))
  .map((file) => path.relative(root, file).split(path.sep).join('/'));
assert.deepEqual(
  mentions,
  ['src/platform/purchases.ts'],
  'the plugin must be imported in src/platform/purchases.ts only',
);

const purchases = read('src/platform/purchases.ts');
assert.ok(
  purchases.includes("import('@capgo/native-purchases')"),
  'purchases.ts must load the plugin with a dynamic import',
);
assert.ok(
  !/from\s+['"]@capgo\/native-purchases/.test(purchases),
  'purchases.ts must not statically import the plugin',
);
assert.ok(
  purchases.includes('isConsumable: true'),
  'support purchases must be bought as consumable so a family can support again',
);
assert.ok(
  purchases.includes('getUnfinishedTransactions'),
  'purchases.ts must finish leftover support purchases',
);

const manifest = read('android/app/src/main/AndroidManifest.xml');
assert.ok(
  /<uses-permission\s+android:name="com\.android\.vending\.BILLING"\s*\/>/.test(manifest),
  'AndroidManifest.xml must declare the Billing permission',
);
assert.ok(
  /android:name="com\.google\.android\.gms\.permission\.AD_ID"[\s\S]*?tools:node="remove"/.test(manifest),
  'AndroidManifest.xml must still strip AD_ID',
);

const privacy = read('public/privacy.html');
assert.ok(privacy.includes('Effective Date:</strong> December 30, 2026'));
assert.ok(privacy.includes('Support'));
assert.ok(!privacy.includes('no purchases today'));

console.log('purchases plugin tests: all passed.');
