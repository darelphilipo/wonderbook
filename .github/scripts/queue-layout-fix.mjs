/**
 * After a thorough check of the app pictures: puts the fixing on the task list
 * when something is wrong and no other task is waiting. The next run then gets
 * the list from `picture-problems.mjs`.
 *
 *   node .github/scripts/queue-layout-fix.mjs <notes of the release> <by-hand|again>
 *
 * After the fix the full check, a new APK and a thorough check follow by
 * themselves. That happens twice at most, so a wrong alarm never goes round
 * and round. When the model could not look at most of the pictures (its free
 * limit was used up), nothing found means nothing, so one more check stays
 * planned for the next APK. How many are left is in `.autopilot/layout-checks-left.txt`.
 */
import fs from "node:fs";
import { pathToFileURL } from "node:url";
import { findProblems } from "./picture-problems.mjs";

const LEFT = ".autopilot/layout-checks-left.txt";
const TASK =
  '- [ ] **T-LAYOUT (Fix What the App Pictures Show):** The plan is approved. Fix every real problem in `.autopilot/picture-problems.md`, on phone and tablet. The screens and the measuring are in `scripts/app-screens.mjs`, and `npx playwright test e2e/all-layouts.spec.ts --project=phone -g "<size>"` measures them all without an emulator. A layout that breaks gets a line in `CHECK` or a named test, so it cannot come back. `DeepSeek sees` lines are guesses: measure first, and a wrong one goes to `.autopilot/pictures-fine.txt`.';

/** True when the model really looked at half of the pictures or more. */
export function modelLooked(notes) {
  const [, seen, all] =
    notes.match(/really looked at (\d+) of (\d+) groups/) ?? [];
  return Number(all) > 0 && Number(seen) * 2 >= Number(all);
}

export function nextStep({ tasks, problems, left, byHand, looked = true }) {
  const checksLeft = problems.length
    ? byHand
      ? 2
      : left - 1
    : looked
      ? 0
      : 1;
  const waiting =
    tasks.match(/^## In Progress[\s\S]*?(?=^## (?!Queue|In Progress))/m)?.[0] ??
    "";
  const queue = problems.length > 0 && !/^- \[ \]/m.test(waiting);
  return {
    checksLeft: Math.max(0, checksLeft),
    queued: queue,
    tasks: queue
      ? tasks.replace(
          /^## Queue[ \t]*\r?\n(?:[ \t]*\r?\n)*/m,
          `## Queue\n${TASK}\n\n`,
        )
      : tasks,
  };
}

function main() {
  const [notes, how] = process.argv.slice(2);
  const text = fs.readFileSync(notes, "utf8");
  const problems = findProblems(text);
  const step = nextStep({
    tasks: fs.readFileSync("TASKS.md", "utf8"),
    problems,
    left: fs.existsSync(LEFT) ? Number(fs.readFileSync(LEFT, "utf8")) || 0 : 0,
    byHand: how === "by-hand",
    looked: modelLooked(text),
  });
  if (step.checksLeft) fs.writeFileSync(LEFT, `${step.checksLeft}\n`);
  else fs.rmSync(LEFT, { force: true });
  if (step.queued) {
    fs.writeFileSync("TASKS.md", step.tasks);
    // One good run more, and the full check and the new APK start by themselves.
    const file = ".autopilot/state.json";
    const state = JSON.parse(fs.readFileSync(file, "utf8"));
    state.commits_since_regression = Math.max(
      4,
      state.commits_since_regression || 0,
    );
    fs.writeFileSync(file, `${JSON.stringify(state, null, 2)}\n`);
  }
  console.log(
    `${problems.length} problems. ${step.queued ? "A task to fix them is queued." : "No task was added."}`,
  );
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main();
