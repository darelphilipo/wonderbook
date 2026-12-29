# Regression Failures (Priority #0)

- **design-rules.spec.ts :: story crash leaves header and tabs working and Back closes it** (phone): Test timeout of 30000ms exceeded.
- **explore.spec.ts :: eyebrow labels and faint ink meet WCAG AA contrast** (phone): Error: expect(received).toBeGreaterThanOrEqual(expected) Expected: >= 4.5 Received: 1.0000003232227583
- **progress.spec.ts :: every story ends with an I read it! button on phone and tablet** (phone): Error: expect(received).toContain(expected) // indexOf Expected substring: "linear-gradient" Received string: "none"
- **progress.spec.ts :: badge card stays fixed in view and First Drawing and First Card show in the Notebook (T-FIX26b/T-FIX59)** (phone): Test timeout of 30000ms exceeded.
- **progress.spec.ts :: every story ends with an I read it! button on phone and tablet** (tablet): Error: expect(received).toContain(expected) // indexOf Expected substring: "linear-gradient" Received string: "none"
