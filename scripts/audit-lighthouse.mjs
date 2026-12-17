#!/usr/bin/env node
/**
 * Local Lighthouse gate for the built app (T-QA1c).
 *
 * Serves `dist/` on a loopback-only static server, runs headless Lighthouse on
 * both the phone (390x844) and tablet (1024x768) viewports, and fails the
 * command when any run misses:
 *   Performance >= 90, Accessibility >= 95, CLS < 0.1
 *
 * Usage: npm run build && npm run audit:lighthouse
 * Optional: CHROME_PATH=/path/to/chrome npm run audit:lighthouse
 */
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { existsSync, readdirSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { homedir } from 'node:os';
import lighthouse from 'lighthouse';
import { launch } from 'chrome-launcher';

const DIST_DIR = resolve('dist');
const THRESHOLDS = {
  performance: 90,
  accessibility: 95,
  cls: 0.1,
};

const VIEWPORTS = [
  { id: 'phone', label: 'Phone 390x844', width: 390, height: 844, deviceScaleFactor: 2 },
  { id: 'tablet', label: 'Tablet 1024x768', width: 1024, height: 768, deviceScaleFactor: 1 },
];

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.txt': 'text/plain; charset=utf-8',
};

function fail(message) {
  console.error(`\nLighthouse audit failed: ${message}`);
  process.exit(1);
}

function startStaticServer(root) {
  return new Promise((resolveServer, rejectServer) => {
    const server = createServer(async (req, res) => {
      try {
        const pathname = decodeURIComponent(new URL(req.url ?? '/', 'http://127.0.0.1').pathname);
        const safePath = normalize(pathname).replace(/^([/\\])+/, '');
        let filePath = join(root, safePath);
        if (filePath !== root && !filePath.startsWith(root + sep)) {
          res.writeHead(403).end('Forbidden');
          return;
        }

        let info = await stat(filePath).catch(() => null);
        if (info?.isDirectory()) {
          filePath = join(filePath, 'index.html');
          info = await stat(filePath).catch(() => null);
        }
        if (!info) {
          // Single-page app fallback to the built shell.
          filePath = join(root, 'index.html');
          info = await stat(filePath).catch(() => null);
        }
        if (!info) {
          res.writeHead(404).end('Not found');
          return;
        }

        const body = await readFile(filePath);
        res.writeHead(200, {
          'Content-Type': MIME_TYPES[extname(filePath).toLowerCase()] ?? 'application/octet-stream',
          'Cache-Control': 'no-store',
        });
        res.end(body);
      } catch {
        res.writeHead(500).end('Server error');
      }
    });
    server.once('error', rejectServer);
    server.listen(0, '127.0.0.1', () => resolveServer(server));
  });
}

function findChrome() {
  if (process.env.CHROME_PATH && existsSync(process.env.CHROME_PATH)) {
    return process.env.CHROME_PATH;
  }

  // Reuse the Chromium that Playwright already downloaded for E2E tests.
  const cacheRoot =
    process.env.PLAYWRIGHT_BROWSERS_PATH || join(homedir(), '.cache', 'ms-playwright');
  try {
    const dirs = readdirSync(cacheRoot)
      .filter((name) => /^chromium-\d+$/.test(name))
      .sort((a, b) => Number(b.split('-')[1]) - Number(a.split('-')[1]));
    for (const dir of dirs) {
      for (const sub of ['chrome-linux64', 'chrome-linux']) {
        const candidate = join(cacheRoot, dir, sub, 'chrome');
        if (existsSync(candidate)) return candidate;
      }
    }
  } catch {
    // Fall through to chrome-launcher auto-detection.
  }
  return undefined;
}

function scorePercent(value) {
  return typeof value === 'number' ? Math.round(value * 100) : 0;
}

async function runAudit(url, chromePort, viewport) {
  const result = await lighthouse(url, {
    port: chromePort,
    output: 'json',
    logLevel: 'error',
    onlyCategories: ['performance', 'accessibility'],
    maxWaitForLoad: 45_000,
    formFactor: 'mobile',
    screenEmulation: {
      mobile: true,
      width: viewport.width,
      height: viewport.height,
      deviceScaleFactor: viewport.deviceScaleFactor,
      disabled: false,
    },
    throttlingMethod: 'simulate',
  });

  if (!result?.lhr) {
    throw new Error(`No Lighthouse report for ${viewport.label}`);
  }

  const { categories, audits } = result.lhr;
  return {
    performance: scorePercent(categories.performance?.score),
    accessibility: scorePercent(categories.accessibility?.score),
    cls: Number(audits['cumulative-layout-shift']?.numericValue ?? 0),
  };
}

async function main() {
  if (!existsSync(join(DIST_DIR, 'index.html'))) {
    fail('dist/index.html is missing. Run `npm run build` first.');
  }

  const server = await startStaticServer(DIST_DIR);
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  const url = `http://127.0.0.1:${port}/`;

  const chromePath = findChrome();
  if (!chromePath) {
    console.warn(
      'No bundled Chromium found. Falling back to chrome-launcher auto-detection (set CHROME_PATH to override).',
    );
  }

  const chrome = await launch({
    chromePath,
    logLevel: 'error',
    chromeFlags: [
      '--headless=new',
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--disable-gpu',
      '--disable-software-rasterizer',
    ],
  });

  const rows = [];
  try {
    for (const viewport of VIEWPORTS) {
      const scores = await runAudit(url, chrome.port, viewport);
      rows.push({ viewport, ...scores });
    }
  } finally {
    try {
      await chrome.kill();
    } catch {
      // Chrome may already be gone after a failed run.
    }
    await new Promise((done) => server.close(done));
  }

  console.log('\nLighthouse audit (dist/)');
  console.log('Viewport            Performance  Accessibility  CLS      Result');
  console.log('-----------------------------------------------------------------');

  let failed = false;
  for (const row of rows) {
    const perfOk = row.performance >= THRESHOLDS.performance;
    const a11yOk = row.accessibility >= THRESHOLDS.accessibility;
    const clsOk = row.cls < THRESHOLDS.cls;
    const ok = perfOk && a11yOk && clsOk;
    if (!ok) failed = true;

    const perfText = `${row.performance}${perfOk ? '' : ' <90'}`;
    const a11yText = `${row.accessibility}${a11yOk ? '' : ' <95'}`;
    const clsText = `${row.cls.toFixed(3)}${clsOk ? '' : ' >=0.1'}`;
    console.log(
      `${row.viewport.label.padEnd(19)} ${perfText.padEnd(12)} ${a11yText.padEnd(14)} ${clsText.padEnd(8)} ${ok ? 'PASS' : 'FAIL'}`,
    );
  }

  console.log(
    `\nThresholds: Performance >= ${THRESHOLDS.performance}, Accessibility >= ${THRESHOLDS.accessibility}, CLS < ${THRESHOLDS.cls}`,
  );

  if (failed) {
    console.error('\nOne or more Lighthouse runs missed the quality gate.');
    process.exit(1);
  }
  console.log('\nAll Lighthouse runs passed.');
}

main().catch((error) => {
  fail(error instanceof Error ? error.message : String(error));
});
