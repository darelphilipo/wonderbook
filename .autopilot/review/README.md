# How a Review Run Works

You look for real problems and write them down so well that someone else can fix them without searching. You fix nothing. Read `CONTEXT.md` for where things are, then only the files your task names.

## How to look

1. Use the app, do not only read code. `scripts/app-screens.mjs` shows how to reach every screen and `e2e/helpers.ts` how to start with a reader, stories read, stars or a theme. Write a throwaway test in `e2e/zz-review.spec.ts`, run it by name with `--trace off` and `--project=phone` or `--project=tablet`, and measure. It is deleted after the run.
2. Sizes: phone 390x844 and 360x740 (with Extra large text), tablet 1024x768, 1500x940 and 950x1500. Try new kids, kids with many stories, and Space as well as Day.
3. Act like a 7 year old: tap twice fast, tap during a move, press Back at every step, turn the tablet, leave and come back.
4. Take each point in your task in order. A point with no problem is worth writing down too.

## What counts

- A finding is **Proven** only when you saw it happen: a failing check, a measured number, or exact steps with what the screen showed. Code that only looks wrong is **Not proven**.
- Before you write **Proven**, do it a second time from a fresh start.
- Never fill the list. No findings is a good result. Five real ones beat twenty guesses.
- Leave out taste, new features, code style and refactors.

## Already decided, never report

- The Guess the Sound timer stays. The clapping sound will be changed later.
- Everything is free. The support card shows only after 10 stories and only when Google Play has its products, so it is not seen in a browser. The rating card shows once, in the Android app only, and never together with it.
- The red panda and the app icon are the only AI made pictures, and that is allowed.
- Stamps open on a page of their own on phones. Explore stays loaded under a story.
- Phones stay upright. Rate on Google Play is the only outside link.
- Titles change every 5 levels. Some photos wait for better ones.
- Fonts, sounds and Read Aloud cannot be heard here, so check only what the screen shows and what the code calls.

## The report

Write `.autopilot/review/<task id>.md` in simple English, with no em dashes:

```
# <task id>: <what was reviewed>

## Findings
### 1. <the problem in one line>
- **How bad:** Breaks the app | Kid gets stuck | Wrong or confusing | Small
- **Sure:** Proven | Not proven
- **Where:** <screen>, <size>, <theme>, `src/file.tsx:line`
- **Steps:** 1. ... 2. ... 3. ...
- **Happens:** <what you saw, with the number or message>
- **Should:** <what is right, and the rule in AGENTS.md or DESIGN_SYSTEM.md if there is one>
- **Proof:** <the few lines of test code that show it>
- **Likely cause:** <one or two lines>

## Checked and fine
- <point>: <how it was checked>

## Not checked
- <point>: <why>

## Finished
```

The line `## Finished` comes last, only when all points are in one of the three lists.
