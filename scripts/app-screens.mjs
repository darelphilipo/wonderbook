/**
 * Every screen a kid or a parent can see, how to get there, and what must never
 * go wrong on it. Two things use this one list, so they can never drift apart:
 *
 *   scripts/app-pictures.mjs      the real app in Android emulators
 *   e2e/all-layouts.spec.ts       the web build in every size of screen
 *
 * `app.run(code)` runs code inside the page. This opens screens with a script,
 * so it only looks at layout: whether a tap works has its own tests.
 */
import fs from "node:fs";

const STORIES = JSON.parse(
  fs.readFileSync(
    new URL("../public/packs/starter/articles.json", import.meta.url),
    "utf8",
  ),
);
const readIds = (Array.isArray(STORIES) ? STORIES : STORIES.articles)
  .filter((story, index) => index % 16 === 0)
  .map((story) => story.id);

export const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function until(what, check, ms = 45_000) {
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
    await wait(200);
  }
}

const seen = (selector) =>
  `(() => { const node = document.querySelector(${JSON.stringify(selector)}); return Boolean(node && node.getClientRects().length); })()`;

/** Starts again from Explore, as a kid who has already read some stories. */
export async function home(
  app,
  {
    theme = "storybook",
    textSize = "regular",
    setup = false,
    keepCards = false,
    save = {},
    pause = 1200,
  } = {},
) {
  await app.run(`(() => {
    window.wbOldPage = true;
    const put = (key, value) => localStorage.setItem(key, JSON.stringify(value));
    const fill = () => {
      if (${setup}) localStorage.removeItem('wonderbook.preferences.v1');
      else put('wonderbook.preferences.v1', { readingLevel: 'explorer', setupComplete: true, theme: '${theme}', textSize: '${textSize}' });
      put('wonderbook.read.v1', ${JSON.stringify(readIds)});
      for (const key of ['profiles', 'screentime', 'level', 'stars', 'badges']) localStorage.removeItem('wonderbook.' + key + '.v1');
      for (const [key, value] of Object.entries(${JSON.stringify(save)})) put(key, value);
    };
    fill();
    // An open story saves its minutes when the page goes, so ours goes last.
    addEventListener('pagehide', fill);
    addEventListener('visibilitychange', fill);
    setTimeout(() => location.reload(), 50);
  })()`);
  const first = setup ? ".setup" : "[data-discovery-hero]";
  await until(setup ? "setup" : "Explore", () =>
    app.run(`!window.wbOldPage && ${seen(first)}`),
  );
  if (setup) return;
  await wait(pause);
  if (keepCards) return;
  for (let i = 0; i < 40; i += 1) {
    if (!(await app.run(seen("[data-badge-dismiss]")))) break;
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

/** Scrolls whatever scrolls on this screen: 1 is the end, 0.5 the middle. */
async function scrollTo(app, share) {
  // More than once, because a page can still grow just after it opened.
  for (let i = 0; i < 6; i += 1) {
    await app.run(`(() => {
      const boxes = [...document.body.querySelectorAll('*')].filter((node) =>
        node.scrollHeight > node.clientHeight + 40 && node.clientHeight > innerHeight * 0.4 &&
        /auto|scroll/.test(getComputedStyle(node).overflowY));
      for (const box of [document.scrollingElement, ...boxes])
        box.scrollTo({ top: (box.scrollHeight - box.clientHeight) * ${share}, behavior: 'instant' });
    })()`);
    await wait(150);
  }
}

/** Types like a keyboard does, so the app hears it. */
const type = (app, selector, text) =>
  app.run(`(() => {
    const box = document.querySelector(${JSON.stringify(selector)});
    const set = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(box), 'value').set;
    set.call(box, ${JSON.stringify(text)});
    box.dispatchEvent(new Event('input', { bubbles: true }));
  })()`);

/** One line across the paper, with a finger. */
async function draw(app) {
  await until("the paper", () => app.run(seen("[data-notebook-canvas]")), 20_000);
  await app.run(`(async () => {
    const paper = document.querySelector('[data-notebook-canvas]');
    paper.scrollIntoView({ block: 'nearest' });
    const box = paper.getBoundingClientRect();
    const send = (kind, x, y) => paper.dispatchEvent(new PointerEvent(kind, {
      bubbles: true, cancelable: true, pointerId: 7, pointerType: 'touch', isPrimary: true, button: 0, buttons: 1,
      clientX: box.x + box.width * x, clientY: box.y + box.height * y }));
    send('pointerdown', 0.2, 0.2);
    for (let i = 1; i <= 12; i += 1) {
      await new Promise((done) => setTimeout(done, 16));
      send('pointermove', 0.2 + i * 0.05, 0.2 + (i % 2 ? 0.5 : 0) + i * 0.01);
    }
    send('pointerup', 0.8, 0.32);
  })()`);
  await until("a line on the paper", () =>
    app.run(`Number(document.querySelector('[data-notebook-board]')?.dataset.notebookStrokes) > 0`),
  );
}

const openStamps = async (app) => {
  await until("the paper", () => app.run(seen("[data-notebook-canvas]")), 20_000);
  const phone = await app.run(seen('[data-notebook-tool="stamp"]'));
  await tap(
    app,
    phone ? '[data-notebook-tool="stamp"]' : "[data-notebook-stamps]",
    "[data-notebook-stamps-panel]",
  );
};

const tab = (id) => (app) =>
  tap(
    app,
    `nav [data-tab="${id}"]`,
    `main [data-tab="${id}"], [data-tab="${id}"][aria-current]`,
  );
const story = (app) =>
  tap(app, "[data-discovery-title]", "[data-reader-photo]");
const quiz = async (app) => {
  await story(app);
  await tap(app, "[data-quiz-open]", "[data-quiz-page]");
};
const answer = (app) => tap(app, "[data-quiz-choice]", "[data-quiz-sheet]");
const trophies = (app) =>
  tap(app, "[data-trophies-trigger]", "[data-trophies-panel]");

/** The main screens, looked at in every new APK. */
export const SCREENS = {
  explore: async () => {},
  "explore-end": (app) =>
    until("the end of Explore", () =>
      app.run(`(() => {
        const page = document.scrollingElement;
        page.scrollTo({ top: page.scrollHeight, behavior: 'instant' });
        return page.scrollTop + innerHeight > page.scrollHeight - 2;
      })()`),
    ),
  shelf: (app) =>
    tap(app, '.shelf-cat[data-category="animals"]', "[data-shelf-page]"),
  story,
  quiz,
  "quiz-answer": async (app) => {
    await quiz(app);
    await answer(app);
  },
  trophies,
  sounds: tab("sounds"),
  top10: tab("top10"),
  notebook: tab("notebook"),
  parents: async (app) => {
    // The lock lives in My Trophies (T-NEW21c).
    await trophies(app);
    await tap(app, "[data-parents-trigger]", "form.gate input");
    await app.run(`(() => {
      const form = document.querySelector('form.gate');
      const sum = form.textContent.match(/(\\d+)\\s*×\\s*(\\d+)/);
      const input = form.querySelector('input');
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      set.call(input, String(Number(sum[1]) * Number(sum[2])));
      input.dispatchEvent(new Event('input', { bubbles: true }));
      setTimeout(() => form.requestSubmit(), 200);
    })()`);
    await until("Parents Corner", () => app.run(seen("[data-parents-rows]")));
  },
};

/** The rest, for the thorough check. `START` says how the app opens for them. */
export const MORE_SCREENS = {
  setup: async () => {},
  "setup-handoff": async (app) => {
    await tap(app, '.setup__level[data-level="explorer"]');
    await tap(app, ".setup__cta", "[data-setup-handoff]");
  },
  search: (app) => tap(app, "[data-search-open]", "[data-search-page]"),
  "shelf-end": async (app) => {
    await SCREENS.shelf(app);
    await scrollTo(app, 1);
  },
  "story-middle": async (app) => {
    await story(app);
    await scrollTo(app, 0.5);
  },
  "story-end": async (app) => {
    await story(app);
    await scrollTo(app, 1);
  },
  // The second story of a chain, where a phone has Home beside Back.
  "story-second": async (app) => {
    await story(app);
    await tap(app, "[data-reader-next-story]", "[data-reader-photo]");
    await scrollTo(app, 0);
  },
  "story-photo": async (app) => {
    await story(app);
    await tap(app, "[data-reader-photo-open]", "[data-photo-lightbox]");
  },
  "quiz-end": async (app) => {
    await quiz(app);
    for (let i = 0; i < 3; i += 1) {
      await answer(app);
      if (i < 2) {
        await tap(app, "[data-quiz-next]");
        await until(
          "the next question",
          () => app.run(`!${seen("[data-quiz-sheet]")}`),
          20_000,
        );
      }
    }
  },
  "trophies-end": async (app) => {
    await trophies(app);
    await scrollTo(app, 1);
  },
  "solar-system": async (app) => {
    await tap(app, '.shelf-cat[data-category="space"]', "[data-shelf-page]");
    await tap(app, "[data-orrery-open]", "[data-orrery]");
  },
  planet: async (app) => {
    await MORE_SCREENS["solar-system"](app);
    await tap(app, '[data-orrery-name="saturn"]', "[data-orrery-photo]");
  },
  "sounds-end": async (app) => {
    await tab("sounds")(app);
    await scrollTo(app, 1);
  },
  guess: async (app) => {
    await tab("sounds")(app);
    await tap(app, "[data-sound-game-open]", "[data-guess-sound]");
  },
  "my-saves": async (app) => {
    await tab("notebook")(app);
    await tap(app, "[data-notebook-entries]", "[data-notebook-entries-panel]");
  },
  "fact-card": async (app) => {
    await tab("notebook")(app);
    await tap(app, "[data-notebook-card-open]", "[data-notebook-card-form]");
  },
  "search-results": async (app) => {
    await MORE_SCREENS.search(app);
    await type(app, "[data-search-page] input", "moon");
    await until("results", () => app.run(seen("[data-shelf-results]")));
  },
  "story-fact-card": async (app) => {
    await story(app);
    await tap(app, "[data-make-fact-card]", "[data-story-fact-card-form]");
  },
  "days-old": async (app) => {
    await trophies(app);
    await tap(app, "[data-days-old-open]", "[data-days-old]");
  },
  "days-old-answer": async (app) => {
    await MORE_SCREENS["days-old"](app);
    await tap(app, "[data-days-old-next]", "[data-days-old-result]");
  },
  stamps: async (app) => {
    await trophies(app);
    await tap(app, "[data-trophies-stamps-see-all]", "[data-story-stamps-panel]");
  },
  readers: async (app) => {
    await trophies(app);
    await tap(app, "[data-reader-switch]", "[data-reader-switcher]");
  },
  "sound-playing": async (app) => {
    await tab("sounds")(app);
    await tap(app, "[data-sound-tile]", '[data-sound-playing="true"]');
  },
  drawing: async (app) => {
    await tab("notebook")(app);
    await draw(app);
  },
  "stamp-picker": async (app) => {
    await tab("notebook")(app);
    await openStamps(app);
  },
  "more-colors": async (app) => {
    await tab("notebook")(app);
    await tap(
      app,
      "[data-notebook-more-colors]",
      "[data-notebook-more-colors-panel]",
    );
  },
  // A paint from More colors: its own dot in the row, and a line in that color.
  "color-picked": async (app) => {
    await MORE_SCREENS["more-colors"](app);
    await tap(
      app,
      '[data-notebook-more-color="turquoise"]',
      '[data-notebook-color="turquoise"]',
    );
    await draw(app);
  },
  "clear-button": async (app) => {
    await MORE_SCREENS.drawing(app);
    if (await app.run(seen('[data-notebook-tool="brush"]'))) {
      await tap(app, '[data-notebook-brush="eraser"]', "[data-notebook-clear]");
    }
  },
  "clear-drawing": async (app) => {
    await MORE_SCREENS["clear-button"](app);
    await tap(app, "[data-notebook-clear]", "[data-notebook-clear-dialog]");
  },
  // The empty page after Clear, with Undo ready to bring the drawing back.
  cleared: async (app) => {
    await MORE_SCREENS["clear-drawing"](app);
    await tap(app, "[data-notebook-clear-yes]", "[data-notebook-undo]:enabled");
    await until("the empty page", () =>
      app.run(`document.querySelector('[data-notebook-board]').dataset.notebookStrokes === '0'`),
    );
  },
  "more-colors-space": (app) => MORE_SCREENS["more-colors"](app),
  "color-picked-big-text": (app) => MORE_SCREENS["color-picked"](app),
  "clear-drawing-big-text": (app) => MORE_SCREENS["clear-drawing"](app),
  "saved-drawing": async (app) => {
    await MORE_SCREENS.drawing(app);
    await tap(app, "[data-notebook-new]");
    await until("an empty page", () =>
      app.run(seen('[data-notebook-strokes="0"]')),
    );
    await tap(app, "[data-notebook-entries]", "[data-entry-drawing-open]");
    await tap(app, "[data-entry-drawing-open]", "[data-notebook-drawing-image]");
  },
  "time-up": (app) => tap(app, "[data-discovery-title]", "[data-time-up]"),
  "new-badge": (app) =>
    until("a badge card", () => app.run(seen("[data-badge-celebration]"))),
  "level-up": async (app) => {
    // Badge cards come first. Each one goes, then the level has its own page.
    await until("the level page", async () => {
      if (await app.run(seen("[data-level-celebration]"))) return true;
      await app.run(
        `document.querySelector('[data-badge-celebration] [data-badge-dismiss]')?.click()`,
      );
      return false;
    });
  },
  ...Object.fromEntries(
    ["readers", "text", "pin", "log", "privacy", "reset"].map((row) => [
      `parents-${row}`,
      async (app) => {
        await SCREENS.parents(app);
        // Readers load on their own, so the empty page is not the end yet.
        const next =
          row === "readers" ? "[data-parents-readers]" : "[data-parents-row-back]";
        await tap(app, `[data-parents-row="${row}"]`, next);
      },
    ]),
  ),
  "parents-credits": async (app) => {
    await MORE_SCREENS["parents-privacy"](app);
    await tap(
      app,
      "[data-parents-attribution-button]",
      "[data-parents-attribution-groups]",
    );
  },
  "explore-space": async () => {},
  "story-space": story,
  "explore-big-text": async () => {},
  "story-big-text": story,
  "quiz-big-text": SCREENS["quiz-answer"],
};

const today = () => {
  const now = new Date();
  const two = (part) => String(part).padStart(2, "0");
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
};

export const START = {
  readers: {
    save: {
      "wonderbook.profiles.v1": {
        active: "p1",
        nextId: 3,
        profiles: [
          { id: "p1", name: "Mia", avatar: "" },
          { id: "p2", name: "Christopher", avatar: "" },
        ],
      },
    },
  },
  "time-up": {
    save: {
      "wonderbook.screentime.v1": {
        version: 1,
        limitMinutes: 15,
        dateKey: today(),
        usedSeconds: 2000,
      },
    },
  },
  "new-badge": {
    keepCards: true,
    save: { "wonderbook.badges.v1": { version: 1, earned: {}, celebrated: [] } },
  },
  "level-up": {
    keepCards: true,
    save: { "wonderbook.level.v1": { version: 2, highest: 1, celebrated: 1 } },
  },
  setup: { setup: true },
  "setup-handoff": { setup: true },
  "explore-space": { theme: "space" },
  "story-space": { theme: "space" },
  "explore-big-text": { textSize: "xlarge" },
  "story-big-text": { textSize: "xlarge" },
  "story-second": { textSize: "xlarge" },
  "quiz-big-text": { textSize: "xlarge" },
  "more-colors-space": { theme: "space" },
  "color-picked-big-text": { textSize: "xlarge" },
  "clear-drawing-big-text": { textSize: "xlarge" },
};

/**
 * Screens in use while a tablet turns, sideways to upright and back. `keeps` is
 * what the kid was doing: it must be the same after every turn.
 */
const attr = (selector, name) =>
  `document.querySelector(${JSON.stringify(selector)})?.getAttribute(${JSON.stringify(name)})`;
const value = (selector) =>
  `document.querySelector(${JSON.stringify(selector)})?.value`;
export const TURNING = {
  drawing: {
    open: MORE_SCREENS.drawing,
    keeps: `(() => { const box = document.querySelector('[data-notebook-canvas]').getBoundingClientRect();
      return document.querySelector('[data-notebook-board]').dataset.notebookStrokes + ' lines, shape ' + (box.width / box.height).toFixed(1); })()`,
  },
  "stamp-picker": {
    open: MORE_SCREENS["stamp-picker"],
    keeps: seen("[data-notebook-stamps-panel]"),
  },
  "more-colors": {
    open: MORE_SCREENS["more-colors"],
    keeps: seen("[data-notebook-more-colors-panel]"),
  },
  "color-picked": {
    open: MORE_SCREENS["color-picked"],
    keeps: `document.querySelector('[data-notebook-board]').dataset.notebookStrokes + ' lines in ' +
      document.querySelector('[data-notebook-color][aria-pressed="true"]')?.dataset.notebookColor`,
  },
  cleared: {
    open: MORE_SCREENS.cleared,
    keeps: `document.querySelector('[data-notebook-board]').dataset.notebookStrokes + ' lines, Undo ' +
      (document.querySelector('[data-notebook-undo]').disabled ? 'off' : 'on')`,
  },
  "clear-drawing": {
    open: MORE_SCREENS["clear-drawing"],
    keeps: seen("[data-notebook-clear-dialog]"),
  },
  "saved-drawing": {
    open: MORE_SCREENS["saved-drawing"],
    keeps: seen("[data-notebook-drawing-image]"),
  },
  "fact-card": {
    open: async (app) => {
      await MORE_SCREENS["fact-card"](app);
      await type(app, "[data-notebook-card-name]", "Red fox");
      await type(app, "[data-notebook-card-fact]", "It hears a mouse under snow.");
    },
    keeps: `${value("[data-notebook-card-name]")} + ${value("[data-notebook-card-fact]")}`,
  },
  search: {
    open: MORE_SCREENS["search-results"],
    keeps: value("[data-search-page] input"),
  },
  shelf: {
    open: SCREENS.shelf,
    keeps: seen("[data-shelf-page]"),
  },
  story: {
    open: MORE_SCREENS["story-middle"],
    keeps: `document.querySelector('#article-reader-title')?.textContent`,
  },
  "story-photo": {
    open: MORE_SCREENS["story-photo"],
    keeps: seen("[data-photo-lightbox]"),
  },
  "quiz-answer": {
    open: SCREENS["quiz-answer"],
    keeps: `${seen("[data-quiz-sheet]")} + document.querySelector('[data-quiz-progress]')?.textContent`,
  },
  "solar-system": {
    open: MORE_SCREENS["solar-system"],
    keeps: seen("[data-orrery]"),
  },
  planet: {
    open: MORE_SCREENS.planet,
    keeps: seen("[data-orrery-photo]"),
  },
  "sound-playing": {
    open: MORE_SCREENS["sound-playing"],
    keeps: attr("[data-sound-player]", "data-sound-picked") + " || 'none'",
  },
  guess: {
    open: MORE_SCREENS.guess,
    keeps: attr("[data-guess-round]", "data-guess-round"),
  },
  top10: {
    open: SCREENS.top10,
    keeps: attr("[data-top10-active-list]", "data-top10-active-list"),
  },
  "days-old": {
    open: MORE_SCREENS["days-old-answer"],
    keeps: attr("[data-days-old-count]", "data-days-old-count"),
  },
  parents: {
    open: MORE_SCREENS["parents-text"],
    keeps: seen("[data-parents-row-back]"),
  },
};

/**
 * One part of the app, for a thorough check of only that part. The words are
 * the names `only` takes in `.github/workflows/app-pictures.yml`.
 */
export const AREAS = {
  notebook:
    /^(notebook|drawing|more-colors|color-picked|clear|stamp-picker|saved-drawing|my-saves|fact-card)/,
};

/** Things that must never happen on any screen, measured inside the page. */
export const CHECK = `(() => {
  const found = new Set();
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;visibility:hidden;padding-top:var(--wb-safe-top,0px);padding-bottom:var(--wb-safe-bottom,0px)';
  document.documentElement.append(probe);
  const safe = getComputedStyle(probe);
  const top = parseFloat(safe.paddingTop) || 0;
  const bottom = innerHeight - (parseFloat(safe.paddingBottom) || 0);
  probe.remove();
  const wide = document.documentElement.scrollWidth - innerWidth;
  if (wide > 1) found.add('the page is ' + Math.round(wide) + 'px too wide');
  const short = (text) => text.replace(/\\s+/g, ' ').trim().slice(0, 40);
  const name = (node) => short(node.getAttribute('aria-label') || node.textContent || 'a button');
  const hits = (node, x, y) => {
    const hit = document.elementFromPoint(x, y);
    return Boolean(hit && (node === hit || node.contains(hit)));
  };
  const scrolls = (style, side) => /auto|scroll/.test(side === 'x' ? style.overflowX : style.overflowY);
  // A button that stays put, so a kid can never scroll it into the clear.
  const pinned = (node) => {
    for (let at = node; at && at !== document.body; at = at.parentElement) {
      const style = getComputedStyle(at);
      if (style.position === 'fixed') return true;
      if (scrolls(style, 'y') && at.scrollHeight > at.clientHeight + 1) return false;
    }
    return document.scrollingElement.scrollHeight <= innerHeight + 1;
  };
  // A row a kid can swipe sideways may show half of its last button, and the
  // empty tap circle around the outer planet may cross the edge.
  const swipes = (node) => {
    for (let at = node.parentElement; at && at !== document.body; at = at.parentElement)
      if (scrolls(getComputedStyle(at), 'x') && at.scrollWidth > at.clientWidth + 1) return true;
    return false;
  };
  for (const node of document.querySelectorAll('button, a[href], input, select, textarea, [role="button"]')) {
    const box = node.getBoundingClientRect();
    if (box.width < 2 || box.height < 2 || box.bottom < 0 || box.top > innerHeight) continue;
    // A photo that fills the page may run under the bars.
    if (box.height > innerHeight * 0.6) continue;
    const x = box.x + box.width / 2;
    // Its middle can be off the screen, so any part of it that shows counts.
    const shown = [0.1, 0.3, 0.5, 0.7, 0.9].some((share) => hits(node, x, box.y + box.height * share));
    if (!shown || !pinned(node)) continue;
    if (box.top < top - 1) found.add('"' + name(node) + '" is under the clock');
    if (box.bottom > bottom + 1) found.add('"' + name(node) + '" is under the Android buttons');
    if ((box.left < -1 || box.right > innerWidth + 1) && !swipes(node) && !node.closest('.orrery__orbits, [data-orrery-planet]')) found.add('"' + name(node) + '" is off the side');
  }
  // On phones the story words scroll only above the fixed bottom story bar.
  if (innerWidth < 900) {
    const bar = document.querySelector('.story-bar');
    const body = document.querySelector('.reader-page > .modal__body');
    if (bar && body) {
      const barBox = bar.getBoundingClientRect();
      const bodyBox = body.getBoundingClientRect();
      if (bodyBox.bottom > barBox.top + 1) found.add('the story text runs under the story bar');
    }
  }
  // Words that run out of the box that holds them, like a long name on a card.
  const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let text = texts.nextNode(); text; text = texts.nextNode()) {
    if (!text.data.trim() || !text.parentElement.checkVisibility?.({ checkOpacity: true, checkVisibilityCSS: true })) continue;
    range.selectNodeContents(text);
    const box = range.getBoundingClientRect();
    if (box.width < 2 || box.bottom < 0 || box.top > innerHeight) continue;
    // Words behind an open page or sheet are not on the screen.
    const onScreen = [0.1, 0.3, 0.5, 0.7, 0.9].some((share) => hits(text.parentElement, box.x + box.width * share, box.y + box.height / 2));
    if (!onScreen) continue;
    let cut = false;
    for (let at = text.parentElement; at && at !== document.body; at = at.parentElement) {
      const style = getComputedStyle(at);
      const edge = at.getBoundingClientRect();
      if (edge.width <= 2 || edge.height <= 2 || style.position === 'fixed' && style.clipPath !== 'none') { cut = false; break; }
      if (scrolls(style, 'x') && at.scrollWidth > at.clientWidth + 1) break;
      if (style.overflowX !== 'visible' && (box.right > edge.right + 2 || box.left < edge.left - 2)) cut = true;
    }
    if (cut) found.add('"' + short(text.data) + '" is cut off');
  }
  return [...found].slice(0, 12);
})()`;

/** Pretends Android draws its clock and buttons on top of the page. */
export const pretendBars = (top, bottom) => `(() => {
  const style = document.documentElement.style;
  window.wbRealBars ??= ['top', 'bottom'].map((side) => style.getPropertyValue('--safe-area-inset-' + side));
  style.setProperty('--safe-area-inset-top', '${top}px');
  style.setProperty('--safe-area-inset-bottom', '${bottom}px');
})()`;

export const REAL_BARS = `(() => {
  ['top', 'bottom'].forEach((side, index) => {
    const was = window.wbRealBars?.[index];
    if (was) document.documentElement.style.setProperty('--safe-area-inset-' + side, was);
    else document.documentElement.style.removeProperty('--safe-area-inset-' + side);
  });
  delete window.wbRealBars;
})()`;
