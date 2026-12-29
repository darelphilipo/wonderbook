/**
 * Takes real pictures of the WonderBook Android app in an emulator: the main
 * screens, once with the three Android buttons and once with swipe navigation,
 * on a phone (upright) or a tablet (sideways and upright).
 *
 *   node scripts/app-pictures.mjs <phone|tablet> <folder>
 *
 * Runs in `.github/workflows/app-pictures.yml`. The app must be installed and
 * `adb` must reach one device. A screen that cannot be opened is listed in
 * `missing-<device>.txt` and the rest go on. What looks cut off or covered goes
 * to `look-at-<device>.txt`.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const APP = 'com.darelphilipo.wonderbook';
const PORT = 9333;
const [kind, folder] = process.argv.slice(2);
if (!['phone', 'tablet'].includes(kind) || !folder) {
  console.error('Use: node scripts/app-pictures.mjs <phone|tablet> <folder>');
  process.exit(1);
}
fs.mkdirSync(folder, { recursive: true });

const NAV = { buttons: 'threebutton', swipe: 'gestural' };
const TURNS = kind === 'phone' ? ['upright'] : ['sideways', 'upright'];
const STORIES = JSON.parse(
  fs.readFileSync('public/packs/starter/articles.json', 'utf8'),
);
const readIds = (Array.isArray(STORIES) ? STORIES : STORIES.articles)
  .filter((story, index) => index % 16 === 0)
  .map((story) => story.id);

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const adb = (...args) =>
  execFileSync('adb', args, { maxBuffer: 1e8, timeout: 90_000 });
const shell = (...args) => String(adb('shell', ...args));

async function until(what, check, ms = 45_000) {
  const end = Date.now() + ms;
  for (;;) {
    let value = null;
    try {
      value = await check();
    } catch {
      // Not ready yet.
    }
    if (value) return value;
    if (Date.now() > end) throw new Error(`${what} did not come`);
    await wait(400);
  }
}

/** Opens the app and returns a function that runs code inside its page. */
async function openApp() {
  shell('am', 'force-stop', APP);
  await wait(1000);
  shell('am', 'start', '-W', '-n', `${APP}/.MainActivity`);
  const url = await until('the app page', async () => {
    const pid = shell('pidof', APP).trim().split(/\s+/)[0];
    if (!pid) return null;
    adb('forward', `tcp:${PORT}`, `localabstract:webview_devtools_remote_${pid}`);
    const pages = await (
      await fetch(`http://127.0.0.1:${PORT}/json/list`, {
        signal: AbortSignal.timeout(5000),
      })
    ).json();
    return pages.find((page) => page.type === 'page')?.webSocketDebuggerUrl;
  }, 90_000);
  const socket = new WebSocket(url);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = () => reject(new Error('the app page did not answer'));
  });
  let lastId = 0;
  const waiting = new Map();
  socket.onmessage = (event) => {
    const message = JSON.parse(event.data);
    waiting.get(message.id)?.(message);
    waiting.delete(message.id);
  };
  const run = async (code) => {
    lastId += 1;
    const id = lastId;
    const answer = await Promise.race([
      new Promise((resolve) => {
        waiting.set(id, resolve);
        socket.send(
          JSON.stringify({
            id,
            method: 'Runtime.evaluate',
            params: { expression: code, awaitPromise: true, returnByValue: true },
          }),
        );
      }),
      wait(20_000).then(() => ({ error: { message: 'no answer' } })),
    ]);
    const problem = answer.error ?? answer.result?.exceptionDetails;
    if (problem) throw new Error(problem.message ?? problem.text);
    return answer.result.result.value;
  };
  return { run, close: () => socket.close() };
}

const seen = (selector) =>
  `(() => { const node = document.querySelector(${JSON.stringify(selector)}); return Boolean(node && node.getClientRects().length); })()`;

/** Starts again from Explore, as a kid who has already read some stories. */
async function home(app) {
  await app.run(`(() => {
    window.wbOldPage = true;
    const put = (key, value) => localStorage.setItem(key, JSON.stringify(value));
    put('wonderbook.preferences.v1', { readingLevel: 'explorer', setupComplete: true });
    put('wonderbook.read.v1', ${JSON.stringify(readIds)});
    setTimeout(() => location.reload(), 50);
  })()`);
  await until('Explore', () =>
    app.run(`!window.wbOldPage && ${seen('[data-discovery-hero]')}`),
  );
  await wait(1500);
  // The badge and level cards have their own pictures in the tests.
  for (let i = 0; i < 40; i += 1) {
    if (!(await app.run(seen('[data-badge-dismiss]')))) break;
    await app.run(`document.querySelector('[data-badge-dismiss]').click()`);
    await wait(350);
  }
}

async function tap(app, selector, next) {
  await until(selector, () => app.run(seen(selector)), 20_000);
  await app.run(`(() => {
    const node = document.querySelector(${JSON.stringify(selector)});
    node.scrollIntoView({ block: 'center' });
    node.click();
  })()`);
  if (next) await until(next, () => app.run(seen(next)), 20_000);
}

const tab = (id) => (app) =>
  tap(app, `nav [data-tab="${id}"]`, `main [data-tab="${id}"], [data-tab="${id}"][aria-current]`);
const story = (app) =>
  tap(app, '[data-discovery-title]', '[data-reader-photo]');

const SCREENS = {
  explore: async () => {},
  'explore-end': (app) =>
    until('the end of Explore', () =>
      app.run(`(() => {
        const page = document.scrollingElement;
        page.scrollTo({ top: page.scrollHeight, behavior: 'instant' });
        return page.scrollTop > 100;
      })()`),
    ),
  shelf: (app) =>
    tap(app, '.shelf-cat[data-category="animals"]', '[data-shelf-page]'),
  story,
  quiz: async (app) => {
    await story(app);
    await tap(app, '[data-quiz-open]', '[data-quiz-page]');
  },
  trophies: (app) =>
    tap(app, '[data-trophies-trigger]', '[data-trophies-panel]'),
  sounds: tab('sounds'),
  top10: tab('top10'),
  notebook: tab('notebook'),
  parents: async (app) => {
    // The lock lives in My Trophies (T-NEW21c).
    await tap(app, '[data-trophies-trigger]', '[data-trophies-panel]');
    await tap(app, '[data-parents-trigger]', 'form.gate input');
    await app.run(`(() => {
      const form = document.querySelector('form.gate');
      const sum = form.textContent.match(/(\\d+)\\s*×\\s*(\\d+)/);
      const input = form.querySelector('input');
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      set.call(input, String(Number(sum[1]) * Number(sum[2])));
      input.dispatchEvent(new Event('input', { bubbles: true }));
      setTimeout(() => form.requestSubmit(), 200);
    })()`);
    await until('Parents Corner', () => app.run(seen('[data-parents-prefs]')));
  },
};

/** Things that must never happen on any screen, measured inside the page. */
const CHECK = `(() => {
  const found = [];
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;visibility:hidden;padding-top:var(--wb-safe-top,0px);padding-bottom:var(--wb-safe-bottom,0px)';
  document.querySelector('.app-shell, body').append(probe);
  const safe = getComputedStyle(probe);
  const top = parseFloat(safe.paddingTop) || 0;
  const bottom = innerHeight - (parseFloat(safe.paddingBottom) || 0);
  probe.remove();
  const wide = document.documentElement.scrollWidth - innerWidth;
  if (wide > 1) found.push('the page is ' + Math.round(wide) + 'px too wide');
  const name = (node) => (node.getAttribute('aria-label') || node.textContent || 'a button').trim().slice(0, 40);
  const onTop = (node) => {
    const box = node.getBoundingClientRect();
    const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
    return Boolean(hit && (node === hit || node.contains(hit)));
  };
  for (const node of document.querySelectorAll('nav button, .discovery-hero button, [data-modal-bar] button, [role="dialog"] .reader__bar button')) {
    const box = node.getBoundingClientRect();
    if (!box.width || !box.height || !onTop(node)) continue;
    if (box.top < top - 1) found.push('"' + name(node) + '" is under the clock');
    if (box.bottom > bottom + 1) found.push('"' + name(node) + '" is under the Android buttons');
    if (box.left < -1 || box.right > innerWidth + 1) found.push('"' + name(node) + '" is off the side');
  }
  return found;
})()`;

/** What the page is still busy with: words that say so, photos in view, moves. */
const BUSY = `(() => {
  const inView = (node) => {
    const box = node.getBoundingClientRect();
    return box.width > 0 && box.height > 0 && box.bottom > 0 && box.top < innerHeight && box.right > 0 && box.left < innerWidth;
  };
  const words = [...document.querySelectorAll('p, span, div, h1, h2, h3')].find(
    (node) => !node.children.length && /^(Loading|Opening)\\b/.test(node.textContent.trim()) && inView(node));
  if (words) return 'it still says "' + words.textContent.trim().slice(0, 40) + '"';
  const photo = [...document.images].find((image) => inView(image) && !(image.complete && image.naturalWidth));
  if (photo) return 'a photo did not come: ' + photo.src.split('/').pop();
  const moving = document.getAnimations().some((move) =>
    move.playState === 'running' && Number.isFinite(move.effect?.getComputedTiming().endTime));
  return moving ? 'something still moves' : '';
})()`;

/** Waits until a screen is ready for its picture. Says what never got ready. */
async function settle(app) {
  let calm = 0;
  let busy = '';
  for (const end = Date.now() + 25_000; Date.now() < end && calm < 3; ) {
    busy = await app.run(BUSY);
    calm = busy ? 0 : calm + 1;
    await wait(400);
  }
  await wait(1000);
  return busy ? [`${busy} after 25 seconds`] : [];
}

const picture = () => adb('exec-out', 'screencap', '-p');
const size = (png) => [png.readUInt32BE(16), png.readUInt32BE(20)];

/** Turns the device, whichever way up it counts as normal. */
async function turn(way) {
  shell('settings', 'put', 'system', 'accelerometer_rotation', '0');
  for (const rotation of ['0', '1']) {
    shell('settings', 'put', 'system', 'user_rotation', rotation);
    await wait(2500);
    const [width, height] = size(picture());
    if (way === 'sideways' ? width > height : height > width) return;
  }
  throw new Error(`could not turn ${way}`);
}

shell('settings', 'put', 'global', 'hide_error_dialogs', '1');
shell('svc', 'power', 'stayon', 'true');
shell('input', 'keyevent', '82');

const missing = [];
const lookAt = [];
let taken = 0;
let notOpened = 0;
const pictureFile = (label) => path.join(folder, `${label}.png`);

/** The Android buttons and the turn of the device, then the screens to take. */
async function takeSet(nav, way, names) {
  const label = (name) => `${kind}-${way}-${nav}-${name}`;
  // A second try, after an emulator that died, takes only what is not there yet.
  const todo = names.filter((name) => !fs.existsSync(pictureFile(label(name))));
  if (!todo.length) return;
  try {
    shell(
      'cmd', 'overlay', 'enable-exclusive', '--category',
      `com.android.internal.systemui.navbar.${NAV[nav]}`,
    );
    await wait(5000);
  } catch (error) {
    missing.push(`${label(todo.join(', '))}: could not set the Android buttons (${error.message.split('\n')[0]})`);
    return;
  }
  let app = null;
  for (const name of todo) {
    const open = SCREENS[name];
    try {
      if (!app) {
        // An app that does not open twice in a row will not open the next time.
        if (notOpened >= 2) throw new Error('the app did not open anymore');
        notOpened += 1;
        app = await openApp();
        notOpened = 0;
        if (kind === 'tablet') await turn(way);
        const engine = await app.run(`(navigator.userAgent.match(/Chrome\\/(\\d+)/) || [])[1] || 'unknown'`);
        fs.writeFileSync(path.join(folder, 'engine.txt'), `${kind}: ${engine}\n`);
      }
      await home(app);
      await open(app);
      let slow = await settle(app);
      if (name === 'explore-end') {
        // Photos that came late can move the end, or the app its own place.
        await open(app);
        slow = await settle(app);
        await open(app);
        await wait(800);
      }
      fs.writeFileSync(pictureFile(label(name)), picture());
      taken += 1;
      for (const problem of [...slow, ...(await app.run(CHECK))]) lookAt.push(`${label(name)}: ${problem}`);
      console.log(`${label(name)} done`);
    } catch (error) {
      const why = String(error.message).split('\n')[0];
      missing.push(`${label(name)}: ${why}`);
      console.log(`${label(name)} MISSING: ${why}`);
      app?.close();
      app = null;
    }
  }
  app?.close();
}

// The tablet emulator died six times on December 29, each time on My Trophies,
// once with an old frame still on the screen. The page itself had loaded, so its
// drawing is too much for the emulator. It comes last, when the rest is safe.
const LAST = ['trophies', 'parents'];
const first = Object.keys(SCREENS).filter((name) => !LAST.includes(name));
for (const names of [first, LAST]) {
  for (const nav of Object.keys(NAV)) {
    for (const way of TURNS) await takeSet(nav, way, names);
  }
}
if (missing.length) {
  fs.writeFileSync(path.join(folder, `missing-${kind}.txt`), `${missing.join('\n')}\n`);
}
if (lookAt.length) {
  fs.appendFileSync(path.join(folder, `look-at-${kind}.txt`), `${lookAt.join('\n')}\n`);
  console.log(lookAt.join('\n'));
}
console.log(`${taken} pictures taken, ${missing.length} missing.`);
process.exit(taken ? 0 : 1);
