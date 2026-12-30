import { expect, test } from "@playwright/test";
import {
  CHECK,
  MORE_SCREENS,
  REAL_BARS,
  SCREENS,
  START,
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

for (const layout of LAYOUTS) {
  for (const part of [0, 1, 2, 3]) {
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
      for (const name of names.filter((_, index) => index % 4 === part)) {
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
