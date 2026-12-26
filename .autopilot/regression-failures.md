# Regression Failures (Priority #0)

- **design-rules.spec.ts :: My saves uses one column on phones and two equal columns on tablets (T-POLISH22)** (phone) [flaky: passed on retry, check only if it repeats]: [31mTest timeout of 30000ms exceeded.[39m
- **explore.spec.ts :: everyday searches put their own story first at both reading levels** (phone): Error: cat at scholar reading level  [2mexpect([22m[31mlocator[39m[2m).[22mtoHaveAttribute[2m([22m[32mexpected[39m[2m)[22m failed  Locator:  locator('[data-explore-shelf]').locator('[data-article-card]').first() Expected: [32m"cat[7ms[27m"[39m 
- **explore.spec.ts :: everyday searches put their own story first at both reading levels** (tablet): Error: cat at scholar reading level  [2mexpect([22m[31mlocator[39m[2m).[22mtoHaveAttribute[2m([22m[32mexpected[39m[2m)[22m failed  Locator:  locator('[data-explore-shelf]').locator('[data-article-card]').first() Expected: [32m"cat[7ms[27m"[39m 
