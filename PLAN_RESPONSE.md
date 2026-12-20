# Human Approved Plan: Finish T14a-5 from the run #193 checkpoint

Run #193 did most of T14a-5 and then hit the 22 minute cap. Its work is now merged into main: `src/content/explore.ts` imports `public/packs/starter/articles.json` at build time, maps it to `ExploreArticle`, and leaves out the 15 dinosaurs stories. `e2e/explore.spec.ts`, `e2e/notebook.spec.ts` and `e2e/parents.spec.ts` were updated. Build and smoke pass. Do not redo this work and do not write PLAN_REQUEST.md.

Only these are left. Run just the tests named below, not whole spec files.

1. `e2e/explore.spec.ts` test "subject chips keep quiet edges with read progress pills" fails on phone and tablet: the read progress pill is 83px wide and the test allows 80px. It grew because shelves now hold 15 stories, so the pill shows two digit counts. Make the pill fit (shorter text or tighter padding) if it can stay clear and readable at 14px or more; if not, raise only that limit to 90px. Check it with `npx playwright test e2e/explore.spec.ts -g "quiet edges"`.
2. `e2e/parents.spec.ts` test "Time Up card shows today stories and stars" is flaky on tablet (failed 1 time in 6 when run alone): the "Great reading today!" dialog sometimes stays visible after closing it. Find the cause and make the test wait for the right state; do not add fixed sleeps, and never skip or delete the test. Check it with `npx playwright test e2e/parents.spec.ts -g "Time Up card" --repeat-each=5`.
3. Then run `npm run build` and `npx playwright test e2e/smoke.spec.ts`, move T14a-5 to Done with a one line summary, and delete PLAN_RESPONSE.md. T14a-5b (Dinosaurs Shelf) is next.
