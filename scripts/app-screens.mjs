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
    pause = 1200,
  } = {},
) {
  await app.run(`(() => {
    window.wbOldPage = true;
    const put = (key, value) => localStorage.setItem(key, JSON.stringify(value));
    if (${setup}) localStorage.removeItem('wonderbook.preferences.v1');
    else put('wonderbook.preferences.v1', { readingLevel: 'explorer', setupComplete: true, theme: '${theme}', textSize: '${textSize}' });
    put('wonderbook.read.v1', ${JSON.stringify(readIds)});
    setTimeout(() => location.reload(), 50);
  })()`);
  const first = setup ? ".setup" : "[data-discovery-hero]";
  await until(setup ? "setup" : "Explore", () =>
    app.run(`!window.wbOldPage && ${seen(first)}`),
  );
  if (setup) return;
  await wait(pause);
  // The badge and level cards have their own pictures in the tests.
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
  "explore-space": async () => {},
  "story-space": story,
  "explore-big-text": async () => {},
  "story-big-text": story,
  "quiz-big-text": SCREENS["quiz-answer"],
};

export const START = {
  setup: { setup: true },
  "setup-handoff": { setup: true },
  "explore-space": { theme: "space" },
  "story-space": { theme: "space" },
  "explore-big-text": { textSize: "xlarge" },
  "story-big-text": { textSize: "xlarge" },
  "quiz-big-text": { textSize: "xlarge" },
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
