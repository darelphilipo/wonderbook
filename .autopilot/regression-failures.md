# Regression Failures (Priority #0)

- **design-rules.spec.ts :: same slot keeps the same icon, button and label look (T-STYLE1a)** (phone): [31mTest timeout of 30000ms exceeded.[39m
- **design-rules.spec.ts :: badges, colors and paper keep balanced rows (T-QA4)** (phone): [31mTest timeout of 30000ms exceeded.[39m
- **design-rules.spec.ts :: button labels, titles and search hints are never cut off (T-QA4)** (phone): [31mTest timeout of 30000ms exceeded.[39m
- **notebook.spec.ts :: phone stacks tools under the canvas and tablet keeps the rail on the left** (phone): Error: [2mexpect([22m[31mreceived[39m[2m).[22mtoHaveLength[2m([22m[32mexpected[39m[2m)[22m  Expected length: [32m5[39m Received length: [31m4[39m Received array:  [31m[82, 82, 700, 700][39m
- **notebook.spec.ts :: tab uses a short one-line label with the full name, and action icons match** (phone): Error: [2mexpect([22m[31mlocator[39m[2m).[22mtoHaveCount[2m([22m[32mexpected[39m[2m)[22m failed  Locator:  locator('.notebook__action svg') Expected: [32m5[39m Received: [31m4[39m Timeout:  5000ms  Call log: [2m  - Expect "toHaveCount" locator
- **notebook.spec.ts :: tab uses a short one-line label with the full name, and action icons match** (tablet): Error: [2mexpect([22m[31mlocator[39m[2m).[22mtoHaveCount[2m([22m[32mexpected[39m[2m)[22m failed  Locator:  locator('.notebook__action svg') Expected: [32m5[39m Received: [31m4[39m Timeout:  5000ms  Call log: [2m  - Expect "toHaveCount" locator
