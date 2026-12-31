import { expect, test } from "@playwright/test";
import {
  CHECK,
  MORE_SCREENS,
  REAL_BARS,
  SCREENS,
  START,
  TURNING,
  home,
  pretendBars,
  type AppPage,
} from "../scripts/app-screens.mjs";
import { seedSeenBadges } from "./helpers";

/** Real devices, and the room Android takes with its buttons or with swipes. */
const LAYOUTS = [
  { label: "small phone", width: 360, height: 740 },
  { label: "phone", width: 390, height: 844 },
  { label: "large phone", width: 412, height: 915 },
  { label: "small tablet upright", width: 750, height: 1130 },
  { label: "large tablet upright", width: 950, height: 1500 },
  { label: "small tablet sideways", width: 1024, height: 768 },
  { label: "short tablet sideways", width: 1200, height: 704 },
  { label: "large tablet sideways", width: 1500, height: 940 },
];
const BARS = { buttons: [32, 64], swipe: [32, 24] } as const;
const ALL = { ...SCREENS, ...MORE_SCREENS };
const names = Object.keys(ALL);
/** Few screens per test, so a slow computer has room for them all. */
const PARTS = Math.ceil(names.length / 4);

for (const layout of LAYOUTS) {
  for (let part = 0; part < PARTS; part += 1) {
    test(`nothing is cut off or under the Android bars on a ${layout.label}, part ${part + 1}`, async ({
      page,
    }, testInfo) => {
      test.skip(testInfo.project.name !== "phone", "sets its own sizes");
      test.setTimeout(60_000);
      await page.setViewportSize({
        width: layout.width,
        height: layout.height,
      });
      await seedSeenBadges(page);
      await page.goto("/");
      const app: AppPage = { run: (code) => page.evaluate(code) as never };
      const problems: string[] = [];
      for (const name of names.filter((_, index) => index % PARTS === part)) {
        await home(app, { pause: 100, ...START[name] });
        for (const [bars, [top, bottom]] of Object.entries(BARS)) {
          await page.evaluate(pretendBars(top, bottom));
          if (bars === "buttons") await ALL[name](app);
          await page.waitForTimeout(350);
          for (const problem of (await page.evaluate(CHECK)) as string[]) {
            problems.push(`${name} with ${bars}: ${problem}`);
          }
        }
        await page.evaluate(REAL_BARS);
      }
      expect(problems).toEqual([]);
    });
  }
}

/** Upright and sideways on the same tablet, as if a kid turns it in their hands. */
const TABLETS = [
  { label: "large tablet", sideways: [1500, 940], upright: [950, 1500] },
  { label: "small tablet", sideways: [1200, 704], upright: [750, 1130] },
];

for (const tablet of TABLETS) {
  for (const [name, { open, keeps }] of Object.entries(TURNING)) {
    test(`turning a ${tablet.label} both ways keeps ${name} open, whole and in the same place`, async ({
      page,
    }, testInfo) => {
      test.skip(testInfo.project.name !== "phone", "sets its own sizes");
      test.setTimeout(60_000);
      const turn = async ([width, height]: number[]) => {
        await page.setViewportSize({ width, height });
        await page.waitForTimeout(500);
      };
      await turn(tablet.sideways);
      await seedSeenBadges(page);
      await page.goto("/");
      const app: AppPage = { run: (code) => page.evaluate(code) as never };
      const problems: string[] = [];
      for (const first of ["sideways", "upright"] as const) {
        const second = first === "sideways" ? "upright" : "sideways";
        await turn(tablet[first]);
        await home(app, { pause: 100 });
        await page.evaluate(pretendBars(32, 64));
        await open(app);
        await page.waitForTimeout(300);
        const before = await page.evaluate(keeps);
        expect(before, `${name} is in use`).toBeTruthy();
        for (const way of [second, first] as const) {
          await turn(tablet[way]);
          const after = await page.evaluate(keeps);
          if (after !== before)
            problems.push(`from ${first} to ${way}: was ${before}, now ${after}`);
          for (const problem of (await page.evaluate(CHECK)) as string[])
            problems.push(`from ${first} to ${way}: ${problem}`);
          if (process.env.WB_LOOK)
            await page.screenshot({
              path: `${process.env.WB_LOOK}/turn-${tablet.label.split(" ")[0]}-${name}-${first}-${way === first ? "back" : way}.jpg`,
              type: "jpeg",
              quality: 80,
            });
        }
        await page.evaluate(REAL_BARS);
      }
      expect(problems).toEqual([]);
    });
  }
}
