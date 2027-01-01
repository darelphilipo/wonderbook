/**
 * Takes real pictures of the WonderBook Android app in an emulator: the main
 * screens, once with the three Android buttons and once with swipe navigation,
 * on a phone (upright) or a tablet (sideways and upright).
 *
 *   node scripts/app-pictures.mjs <device> <folder> [thorough] [part]
 *
 * The devices are in `DEVICES`. With `thorough` it takes every screen of
 * `scripts/app-screens.mjs`, not only the main ones, and a tablet is also turned
 * while a screen is in use (`TURNING`): it must stay open in the same place. A part
 * (`notebook`, see `AREAS`) takes only the screens of that part.
 *
 * Runs in `.github/workflows/app-pictures.yml`. The app must be installed and
 * `adb` must reach one device. A screen that cannot be opened is listed in
 * `missing-<device>.txt` and the rest go on. What looks cut off or covered goes
 * to `look-at-<device>.txt`.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { AREAS, CHECK, MORE_SCREENS, SCREENS, START, TURNING, home, until, wait } from './app-screens.mjs';

const APP = 'com.darelphilipo.wonderbook';
const PORT = 9333;
// The number is the pixel density that gives one emulator another size: 360 wide
// like a small phone, and about 1500x940 like a large tablet.
const DEVICES = { phone: 0, smallphone: 480, tablet: 0, largetablet: 272 };
const [kind, folder, mode, only] = process.argv.slice(2);
if (!(kind in DEVICES) || !folder || (only && !(only in AREAS))) {
  console.error(`Use: node scripts/app-pictures.mjs <${Object.keys(DEVICES).join('|')}> <folder> [thorough] [${Object.keys(AREAS).join('|')}]`);
  process.exit(1);
}
fs.mkdirSync(folder, { recursive: true });

const NAV = { buttons: 'threebutton', swipe: 'gestural' };
const isPhone = kind.endsWith('phone');
const ALL = mode === 'thorough' ? { ...SCREENS, ...MORE_SCREENS } : SCREENS;
const TURNS = isPhone ? ['upright'] : ['sideways', 'upright'];
// `turned-drawing` is the drawing page after a turn. The Android app keeps
// phones upright, so only a tablet turns.
const TURNED = 'turned-';
const NAMES = [
  ...Object.keys(ALL),
  ...(mode === 'thorough' && !isPhone ? Object.keys(TURNING).map((name) => TURNED + name) : []),
].filter((name) => !only || AREAS[only].test(name.replace(TURNED, '')));
const adb = (...args) =>
  execFileSync('adb', args, { maxBuffer: 1e8, timeout: 90_000 });
const shell = (...args) => String(adb('shell', ...args));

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
const rotationFor = {};
async function turn(way) {
  shell('settings', 'put', 'system', 'accelerometer_rotation', '0');
  const known = rotationFor[way];
  for (const rotation of known ? [known] : ['0', '1']) {
    shell('settings', 'put', 'system', 'user_rotation', rotation);
    await wait(2500);
    const [width, height] = size(picture());
    if (way === 'sideways' ? width > height : height > width) {
      rotationFor[way] = rotation;
      return;
    }
  }
  delete rotationFor[way];
  throw new Error(`could not turn ${way}`);
}

/** Opens a screen the other way up and turns the tablet. Says what got lost. */
async function openAndTurn(app, name, way) {
  const other = way === 'upright' ? 'sideways' : 'upright';
  const { open, keeps } = TURNING[name];
  const now = () => app.run(keeps).catch(() => 'gone');
  await turn(other);
  await home(app);
  await open(app);
  await settle(app);
  const before = await now();
  if (!before || before === 'gone') throw new Error('the screen to turn did not open');
  const lost = [];
  const compare = async (to) => {
    const after = await now();
    if (after !== before) lost.push(`turning it ${to} lost the place: was ${before}, now ${after || 'gone'}`);
  };
  // There, back and there again: the last turn is the one in the picture.
  for (const to of [way, other, way]) {
    await turn(to);
    await compare(to);
  }
  return [...new Set(lost)];
}

shell('settings', 'put', 'global', 'hide_error_dialogs', '1');
shell('svc', 'power', 'stayon', 'true');
shell('input', 'keyevent', '82');
if (DEVICES[kind]) shell('wm', 'density', String(DEVICES[kind]));

const missing = [];
let tryAgain = false;
const lookAt = [];
let taken = 0;
// A screen can kill the emulator (Top 10 on a phone, four times on December 30).
// Its name is kept here, so the next try takes it after all the others, and a
// screen that did it three times is left out so the rest can finish.
const dyingFile = path.join(folder, `opening-${kind}.txt`);
const died = fs.existsSync(dyingFile) ? fs.readFileSync(dyingFile, 'utf8').split('\n').filter(Boolean) : [];
const deaths = (name) => died.filter((other) => other === name).length;
const MOST_DEATHS = 3;
// Each try writes its own list. This file asks the workflow for one more try.
const missingFile = path.join(folder, `missing-${kind}.txt`);
const againFile = path.join(folder, `again-${kind}.txt`);
fs.rmSync(missingFile, { force: true });
fs.rmSync(againFile, { force: true });
let firstFailed = '';
let gone = false;
let notOpened = 0;
const pictureFile = (label) => path.join(folder, `${label}.png`);

/** The Android buttons and the turn of the device, then the screens to take. */
async function takeSet(nav, way, names) {
  const label = (name) => `${kind}-${way}-${nav}-${name}`;
  // A second try, after an emulator that died, takes only what is not there yet.
  const todo = names.filter((name) => !fs.existsSync(pictureFile(label(name))));
  if (!todo.length) return;
  if (deaths(todo[0]) >= MOST_DEATHS) {
    missing.push(`${label(todo.join(', '))}: the emulator stopped here ${MOST_DEATHS} times`);
    return;
  }
  try {
    shell(
      'cmd', 'overlay', 'enable-exclusive', '--category',
      `com.android.internal.systemui.navbar.${NAV[nav]}`,
    );
    await wait(5000);
  } catch (error) {
    tryAgain = true;
    missing.push(`${label(todo.join(', '))}: could not set the Android buttons (${error.message.split('\n')[0]})`);
    return;
  }
  let app = null;
  let upNow = '';
  for (const name of todo) {
    const turned = name.startsWith(TURNED);
    const open = ALL[name];
    try {
      if (!app) {
        // An app that does not open twice in a row will not open the next time.
        if (notOpened >= 2) throw new Error('the app did not open anymore');
        notOpened += 1;
        app = await openApp();
        notOpened = 0;
        const engine = await app.run(`(navigator.userAgent.match(/Chrome\\/(\\d+)/) || [])[1] || 'unknown'`);
        fs.writeFileSync(path.join(folder, 'engine.txt'), `${kind}: ${engine}\n`);
      }
      let lost = [];
      if (turned) {
        lost = await openAndTurn(app, name.slice(TURNED.length), way);
      } else {
        if (!isPhone && upNow !== way) await turn(way);
        await home(app, START[name]);
        await open(app);
      }
      upNow = way;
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
      firstFailed = '';
      for (const problem of [...lost, ...slow, ...(await app.run(CHECK))]) lookAt.push(`${label(name)}: ${problem}`);
      console.log(`${label(name)} done`);
    } catch (error) {
      const why = String(error.message).split('\n')[0];
      tryAgain = true;
      missing.push(`${label(name)}: ${why}`);
      console.log(`${label(name)} MISSING: ${why}`);
      app?.close();
      app = null;
      upNow = '';
      firstFailed ||= name;
      try {
        if (!gone) shell('echo', 'here');
      } catch {
        gone = true;
        fs.appendFileSync(dyingFile, `${firstFailed}\n`);
      }
    }
  }
  app?.close();
}

// The tablet emulator died six times on December 29, each time on My Trophies,
// once with an old frame still on the screen. The page itself had loaded, so its
// drawing is too much for the emulator. It comes last, when the rest is safe.
// Everything opened from there comes last too.
const LAST = /^(turned-)?(trophies|parents|days-old|stamps|readers|new-badge|level-up)/;
const isLast = (name) => LAST.test(name);
const well = NAMES.filter((name) => !died.includes(name));
const groups = [
  well.filter((name) => !isLast(name)),
  well.filter(isLast),
  // One by one, the screen that stopped the emulator least often first.
  ...NAMES.filter((name) => died.includes(name))
    .sort((a, b) => deaths(a) - deaths(b))
    .map((name) => [name]),
];
for (const names of groups) {
  for (const nav of Object.keys(NAV)) {
    for (const way of TURNS) await takeSet(nav, way, names);
  }
}
if (missing.length) {
  fs.writeFileSync(missingFile, `${missing.join('\n')}\n`);
}
if (tryAgain) fs.writeFileSync(againFile, 'yes\n');
if (lookAt.length) {
  fs.appendFileSync(path.join(folder, `look-at-${kind}.txt`), `${lookAt.join('\n')}\n`);
  console.log(lookAt.join('\n'));
}
console.log(`${taken} pictures taken, ${missing.length} missing.`);
process.exit(taken || !tryAgain ? 0 : 1);
