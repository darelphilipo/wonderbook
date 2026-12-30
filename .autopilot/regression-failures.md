# Regression Failures (Priority #0)

- **design-rules.spec.ts :: Notebook stamp picker follows the rules with one exit** (phone): Test timeout of 30000ms exceeded.
- **design-rules.spec.ts :: badges, colors and paper keep balanced rows (T-QA4)** (phone): Test timeout of 30000ms exceeded.
- **design-rules.spec.ts :: button labels, titles and search hints are never cut off (T-QA4)** (phone): Test timeout of 30000ms exceeded.
- **notebook.spec.ts :: no fixed badge card covers Notebook tools after New page on phone** (phone): Error: expect(received).toEqual(expected) // deep equality - Expected - 1 + Received + 3 - Array [] + Array [ + "blue", + ]
- **notebook.spec.ts :: drawing after four fills draws only the new line (T-FIX42)** (phone): Error: expect(locator).toHaveAttribute(expected) failed Locator: locator('[data-notebook-canvas]') Expected: "4" Received: "5" Timeout: 5000ms Call log: - Expect "toHaveAttribute" locator('[data-notebook-canvas]') with timeout 5000ms - waiting for locator('[data-notebook-canvas]') 14 × locator resolved to <canvas role="img" width="706" height="872" data-notebook-fills="5" class="notebook__canvas" 
- **notebook.spec.ts :: a resize repaints the same filled picture (T-FIX42)** (phone): Error: expect(locator).toHaveAttribute(expected) failed Locator: locator('[data-notebook-canvas]') Expected: "1" Received: "2" Timeout: 5000ms Call log: - Expect "toHaveAttribute" locator('[data-notebook-canvas]') with timeout 5000ms - waiting for locator('[data-notebook-canvas]') 14 × locator resolved to <canvas role="img" width="706" height="872" data-notebook-fills="1" class="notebook__canvas" 
- **notebook.spec.ts :: T-INK1: a closed circle with few points fills only inside after reload** (phone): Error: expect(received).toBe(expected) // Object.is equality Expected: 0 Received: -1
- **notebook.spec.ts :: Stamps picker lists only earned stamps newest first and remembers size and stamp** (phone): Test timeout of 30000ms exceeded.
- **notebook.spec.ts :: Stamps place in three sizes, clamp at the edge, undo and survive reload** (phone): Error: expect(received).toBeCloseTo(expected, precision) Expected: 0.1377218277024604 Received: 0.1376 Expected precision: 4 Expected difference: < 0.00005 Received difference: 0.00012182770246038643
- **readers.spec.ts :: a 12-wide-letter name fits the pop-up at 360x740 with Extra large text in storybook** (phone): Test timeout of 30000ms exceeded.
- **themes.spec.ts :: Day theme text has real-pixel contrast on all main screens** (phone): Test timeout of 30000ms exceeded.
- **themes.spec.ts :: Space theme text has real-pixel contrast on all main screens** (phone): Test timeout of 30000ms exceeded.
- **themes.spec.ts :: a stamp drawn in Space keeps the same ring colors as in Storybook** (phone): Test timeout of 30000ms exceeded.
