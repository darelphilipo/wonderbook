#!/usr/bin/env node
/** Tests prefetch-content.mjs and the picker request rules with a fake server. */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

process.env.WONDERBOOK_FETCH_GAP_MS = '0';
process.env.WONDERBOOK_FETCH_BACKOFF_MS = '0';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { findNextTask, packForTask, prefetchContent } = await import(
  './prefetch-content.mjs'
);
const { collectCommonsCandidates, downloadImage, savedExtraChoices } = await import(
  './pick-starter-photos.mjs'
);

const realFetch = globalThis.fetch;
const tempDirs = [];
function makeRoot(name) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), `wb-prefetch-${name}-`));
  tempDirs.push(root);
  return root;
}
function writeJson(root, ...parts) {
  const value = parts.pop();
  const file = path.join(root, ...parts);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value, null, 2));
  return file;
}
function writeText(root, ...parts) {
  const value = parts.pop();
  const file = path.join(root, ...parts);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, value);
  return file;
}

const WORDS = [
  'Alpha',
  'Bravo',
  'Charlie',
  'Delta',
  'Echo',
  'Foxtrot',
  'Golf',
  'Hotel',
  'India',
  'Juliet',
];
const topic = (id, title, pack) => ({
  id,
  pack,
  title,
  en_wiki: [title],
  simple_wiki: [title],
  media_query: `${title} photo`,
});
function photoPage(topicItem, word, thumbUrl = null) {
  const title = `File:${topicItem.title} ${word}.jpg`;
  return {
    title,
    fits: true,
    imageinfo: [
      {
        url: `https://fake.test/original/${topicItem.id}-${word}.jpg`,
        thumburl: thumbUrl || `https://fake.test/thumb/${topicItem.id}-${word}.jpg`,
        descriptionurl: `https://commons.wikimedia.org/wiki/${encodeURIComponent(title)}`,
        width: 2000,
        height: 1300,
        mime: 'image/jpeg',
        extmetadata: {
          LicenseShortName: { value: 'CC BY 4.0' },
          Artist: { value: 'Test Author' },
          ImageDescription: { value: `${topicItem.title} photo` },
          Categories: { value: topicItem.title },
        },
      },
    ],
  };
}
function writePhotoList(root, topicItem, count = 10) {
  const pages = WORDS.slice(0, count).map((word) => photoPage(topicItem, word));
  writeJson(root, 'content', 'photo-lists', `${topicItem.id}.json`, {
    id: topicItem.id,
    searches: { [topicItem.media_query]: pages },
  });
}
function fakeServer({ failFor = null, delayMs = 1 } = {}) {
  let calls = 0;
  let open = 0;
  let maxOpen = 0;
  const urls = [];
  globalThis.fetch = async (url) => {
    calls += 1;
    open += 1;
    maxOpen = Math.max(maxOpen, open);
    const href = String(url);
    urls.push(href);
    try {
      if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs));
      if (failFor && href.includes(failFor)) {
        return new Response('missing', { status: 404, headers: new Headers() });
      }
      return new Response(Buffer.alloc(4096, 7), {
        status: 200,
        headers: new Headers({ 'content-type': 'image/jpeg' }),
      });
    } finally {
      open -= 1;
    }
  };
  return {
    get calls() {
      return calls;
    },
    get maxOpen() {
      return maxOpen;
    },
    urls,
  };
}

// Task list parsing: In Progress comes first, then the top of the Queue.
assert.equal(
  findNextTask(
    '## In Progress\n\n- [ ] **T-INK1 (Smooth):** later\n\n## Queue\n- [ ] **T-CU2a-1:** first\n',
  ),
  'T-INK1',
);
assert.equal(
  findNextTask('## In Progress\n\n## Queue\n- [ ] **T-CU2a-1 (Write):** first\n'),
  'T-CU2a-1',
);
assert.equal(packForTask('T-CU2a-1'), 'human-body-brain');
assert.equal(packForTask('T-CU2b'), 'earth-wild-weather');
assert.equal(packForTask('T-CU2c'), 'mega-machines');
assert.equal(packForTask('T-CU2d'), 'world-wonders-countries');
assert.equal(packForTask('T-INK1'), null);

// A normal task exits at once and downloads nothing.
{
  const root = makeRoot('normal');
  writeText(
    root,
    'TASKS.md',
    '# Tasks\n\n## In Progress\n\n## Queue\n- [ ] **T-INK1 (Smooth Notebook Ink):** not content\n',
  );
  const server = fakeServer();
  const summary = await prefetchContent({ root, log: () => {}, warn: () => {} });
  assert.equal(summary.task, 'T-INK1');
  assert.equal(summary.pack, null);
  assert.deepEqual(summary.topics, []);
  assert.equal(summary.downloaded, 0);
  assert.equal(server.calls, 0, 'a normal task makes no request');
}

// A T-CU2a task picks the next 5 topics of that pack with no story yet.
{
  const root = makeRoot('cu2');
  writeText(
    root,
    'TASKS.md',
    '# Tasks\n\n## In Progress\n\n## Queue\n- [ ] **T-CU2a-1 (Write: My Body, First 3 Stories Only):** body\n',
  );
  const bodyTopics = [
    topic('brain-one', 'Your Brain', 'human-body-brain'),
    topic('brain-two', 'Sleep and Dreams', 'human-body-brain'),
    topic('heart-one', 'Beating Heart', 'human-body-brain'),
    topic('sleep-one', 'Why We Sleep', 'human-body-brain'),
    topic('blood', 'Blood', 'human-body-brain'),
    topic('bones-one', 'Bones and the Skeleton', 'human-body-brain'),
    topic('lungs-one', 'Lungs and Breathing', 'human-body-brain'),
    topic('volcano-one', 'Volcanoes', 'earth-wild-weather'),
  ];
  writeJson(root, 'content', 'expansion-topics.json', { topics: bodyTopics });
  writeJson(root, 'content', 'manifest.json', {
    starter_articles: [{ id: 'brain-two' }, { id: 'blue-whale' }],
  });
  for (const topicItem of bodyTopics) writePhotoList(root, topicItem);

  const server = fakeServer({ delayMs: 2 });
  const warnings = [];
  const summary = await prefetchContent({
    root,
    log: () => {},
    warn: (line) => warnings.push(line),
  });
  const expected = [
    'brain-one',
    'heart-one',
    'sleep-one',
    'blood',
    'bones-one',
  ];
  assert.equal(summary.task, 'T-CU2a-1');
  assert.equal(summary.pack, 'human-body-brain');
  assert.deepEqual(summary.topics, expected);
  assert.equal(summary.downloaded, 40, '8 photos for each of 5 topics');
  assert.equal(summary.failed, 0);
  assert.equal(server.calls, 40);
  assert.equal(server.maxOpen, 1, 'two requests never overlap');
  assert.deepEqual(warnings, []);
  const saved = fs.readdirSync(
    path.join(root, '.content-cache', 'photos', 'downloads'),
  );
  assert.equal(saved.length, 40);

  // The picker finds every saved file in its own cache without a request.
  const before = server.calls;
  for (const id of expected) {
    const topicItem = bodyTopics.find((item) => item.id === id);
    const choices = savedExtraChoices(topicItem, {
      root,
      canUse: (candidate) => candidate.outcome === 'pass',
    }).slice(0, 8);
    assert.equal(choices.length, 8);
    for (const candidate of choices) {
      const buffer = await downloadImage(candidate, topicItem, { root });
      assert.equal(buffer.length, 4096);
    }
  }
  assert.equal(server.calls, before, 'saved photos are found without a request');
}

// A failed download is kept as a warning and the function still finishes.
{
  const root = makeRoot('failed');
  writeText(
    root,
    'TASKS.md',
    '## In Progress\n\n## Queue\n- [ ] **T-CU2a:** body\n',
  );
  const body = topic('fail-one', 'Your Brain', 'human-body-brain');
  writeJson(root, 'content', 'expansion-topics.json', { topics: [body] });
  writeJson(root, 'content', 'manifest.json', { starter_articles: [] });
  writePhotoList(root, body, 3);
  fakeServer({ failFor: 'Alpha', delayMs: 0 });
  const warnings = [];
  const summary = await prefetchContent({
    root,
    log: () => {},
    warn: (line) => warnings.push(line),
  });
  assert.equal(summary.downloaded, 2);
  assert.equal(summary.failed, 1);
  assert.ok(warnings.some((line) => line.includes('was not saved')));
}

// The command itself exits 0 when every download fails.
{
  const root = makeRoot('cli');
  writeText(root, 'TASKS.md', '## Queue\n- [ ] **T-CU2a:** body\n');
  const body = topic('cli-fail', 'Your Brain', 'human-body-brain');
  writeJson(root, 'content', 'expansion-topics.json', { topics: [body] });
  writeJson(root, 'content', 'manifest.json', { starter_articles: [] });
  const server = http.createServer((req, res) => {
    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end('missing');
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const pages = [
    photoPage(
      body,
      'Alpha',
      `http://127.0.0.1:${port}/missing.jpg`,
    ),
  ];
  writeJson(root, 'content', 'photo-lists', `${body.id}.json`, {
    id: body.id,
    searches: { [body.media_query]: pages },
  });
  const env = {
    ...process.env,
    WONDERBOOK_FETCH_GAP_MS: '0',
    WONDERBOOK_FETCH_BACKOFF_MS: '0',
  };
  const child = spawn(
    process.execPath,
    [path.join(REPO, 'scripts', 'prefetch-content.mjs'), '--root', root],
    { cwd: REPO, env },
  );
  let output = '';
  child.stdout.on('data', (chunk) => {
    output += chunk;
  });
  child.stderr.on('data', (chunk) => {
    output += chunk;
  });
  const code = await new Promise((resolve) => child.on('close', resolve));
  server.close();
  assert.equal(code, 0, 'the prefetch command always exits 0');
  assert.ok(!/429|too many requests/i.test(output));
}

// Picker request rules: Retry-After is respected and the wait message is safe.
{
  const root = makeRoot('retry');
  const waits = [];
  let calls = 0;
  const started = Date.now();
  globalThis.fetch = async () => {
    calls += 1;
    if (calls === 1) {
      return new Response('slow', {
        status: 429,
        headers: new Headers({ 'retry-after': '0.12' }),
      });
    }
    return new Response(Buffer.alloc(3000, 4), { status: 200 });
  };
  const originalWarn = console.warn;
  console.warn = (...args) => waits.push(args.join(' '));
  try {
    const candidate = {
      key: 'test-photo.jpg',
      fileTitle: 'File:Test photo.jpg',
      downloadUrl: 'https://fake.test/photo.jpg',
      mime: 'image/jpeg',
      sourceType: 'saved-list',
    };
    const buffer = await downloadImage(
      candidate,
      { id: 'test-topic' },
      { root },
    );
    assert.equal(buffer.length, 3000);
  } finally {
    console.warn = originalWarn;
  }
  const elapsed = Date.now() - started;
  assert.equal(calls, 2);
  assert.ok(elapsed >= 90, `waited for Retry-After (${elapsed}ms)`);
  const text = waits.join('\n');
  assert.match(text, /Wikimedia asked us to wait/);
  assert.ok(!/429|too many requests/i.test(text));
}

// Picker widths: standard Wikimedia widths only (1920, never 1600).
{
  const root = makeRoot('widths');
  let requested = '';
  globalThis.fetch = async (url) => {
    requested = String(url);
    return new Response(Buffer.alloc(3000, 2), { status: 200 });
  };
  await downloadImage(
    {
      key: 'test-width.jpg',
      fileTitle: 'Test width.jpg',
      descriptionUrl: 'https://commons.wikimedia.org/wiki/File:Test_width.jpg',
      downloadUrl: '',
      mime: 'image/jpeg',
      sourceType: 'lead-en',
    },
    { id: 'width-topic' },
    { root },
  );
  assert.match(requested, /[?&]width=1920(?:&|$)/);
  assert.ok(!/width=1600/.test(requested));

  const apiUrls = [];
  globalThis.fetch = async (url) => {
    apiUrls.push(String(url));
    const params = new URL(url).searchParams;
    if (params.get('gcmtype') === 'subcat') {
      return new Response(JSON.stringify({ query: { pages: [] } }), {
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
      });
    }
    const pages = WORDS.slice(0, 6).map((word) =>
      photoPage({ id: 'test-api', title: 'Test Topic' }, word),
    );
    return new Response(JSON.stringify({ query: { pages } }), {
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
    });
  };
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-width-cache-'));
  tempDirs.push(cacheDir);
  await collectCommonsCandidates(
    {
      id: 'test-topic',
      title: 'Test Topic',
      en_wiki: ['Test'],
      category: 'animals',
      media_query: 'test photo',
    },
    {
      categoryName: 'Test Topic',
      deps: { cacheDir },
      candidateOptions: { sourceType: 'commons-category' },
      searchQueries: [],
    },
  );
  assert.ok(apiUrls.length >= 2);
  for (const url of apiUrls) {
    assert.ok(!/1600/.test(url), url);
    const params = new URL(url).searchParams;
    if (params.has('iiurlwidth')) {
      assert.ok(
        ['1280', '1920'].includes(params.get('iiurlwidth')),
        `standard width: ${params.get('iiurlwidth')}`,
      );
    }
  }
}

globalThis.fetch = realFetch;
for (const dir of tempDirs) fs.rmSync(dir, { recursive: true, force: true });
console.log('prefetch-content tests: all passed.');
