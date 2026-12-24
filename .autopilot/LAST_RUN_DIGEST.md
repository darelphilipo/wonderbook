# WonderBook Last Run Digest — Run #392
- **Timestamp (UTC):** 2026-12-24T22:23:46.543Z
- **Outcome:** `checkpoint` | **Duration:** 1320s | **Exit:** 137
- **Timeout:** yes | **Rate Limited:** no | **Tokens:** 83 tokens
- **Review:** OFF | **Build:** fail | **Smoke E2E:** skip

## Changed Files
```
M .autopilot/state.json
 M src/i18n/en.json
```

## Build Error Tail
```
 - styles/setup.css [16:19 - 25:2] (10 lines, 68 tokens)
   styles/shell.css [260:18 - 269:2]
Clone found (css)
 - styles/setup.css [16:19 - 25:2] (10 lines, 68 tokens)
   styles/sounds.css [380:14 - 389:2]
Clone found (css)
 - styles/shell.css [1172:19 - 1179:29] (8 lines, 77 tokens)
   styles/sounds.css [75:14 - 82:29]
Clone found (css)
 - styles/sounds.css [380:12 - 389:2] (10 lines, 69 tokens)
   styles/trophies.css [1028:17 - 1037:2]
Clone found (css)
 - styles/theme.css [132:38 - 140:2] (9 lines, 83 tokens)
   styles/trophies.css [199:33 - 211:2]
┌────────────┬────────────────┬─────────────┬──────────────┬──────────────┬──────────────────┬───────────────────┐
│ Format     │ Files analyzed │ Total lines │ Total tokens │ Clones found │ Duplicated lines │ Duplicated tokens │
├────────────┼────────────────┼─────────────┼──────────────┼──────────────┼──────────────────┼───────────────────┤
│ css        │ 12             │ 7730        │ 65664        │ 16           │ 152 (1.97%)      │ 1195 (1.82%)      │
├────────────┼────────────────┼─────────────┼──────────────┼──────────────┼──────────────────┼───────────────────┤
│ json       │ 3              │ 870         │ 3859         │ 0            │ 0 (0.00%)        │ 0 (0.00%)         │
├────────────┼────────────────┼─────────────┼──────────────┼──────────────┼──────────────────┼───────────────────┤
│ tsx        │ 46             │ 11371       │ 56784        │ 2            │ 28 (0.25%)       │ 154 (0.27%)       │
├────────────┼────────────────┼─────────────┼──────────────┼──────────────┼──────────────────┼───────────────────┤
│ typescript │ 47             │ 7804        │ 39141        │ 0            │ 0 (0.00%)        │ 0 (0.00%)         │
├────────────┼────────────────┼─────────────┼──────────────┼──────────────┼──────────────────┼───────────────────┤
│ Total:     │ 108            │ 27775       │ 165448       │ 18           │ 180 (0.65%)      │ 1349 (0.82%)      │
└────────────┴────────────────┴─────────────┴──────────────┴──────────────┴──────────────────┴───────────────────┘
Found 18 clones.
time: 32.052ms
e2e/smoke.spec.ts(45,52): error TS2339: Property 'card' does not exist on type '{ label: string; shortLabel: string; title: string; kicker: string; blurb: string; chips: string[]; card: { badge: string; note: string; }; } | { label: string; shortLabel: string; title: string; kicker: string; blurb: string; chips: string[]; card: { ...; }; } | { ...; } | { ...; }'.
  Property 'card' does not exist on type '{ label: string; shortLabel: string; title: string; kicker: string; blurb: string; }'.
e2e/smoke.spec.ts(46,52): error TS2339: Property 'card' does not exist on type '{ label: string; shortLabel: string; title: string; kicker: string; blurb: string; chips: string[]; card: { badge: string; note: string; }; } | { label: string; shortLabel: string; title: string; kicker: string; blurb: string; chips: string[]; card: { ...; }; } | { ...; } | { ...; }'.
  Property 'card' does not exist on type '{ label: string; shortLabel: string; title: string; kicker: string; blurb: string; }'.
src/App.tsx(589,20): error TS2339: Property 'chips' does not exist on type '{ label: string; shortLabel: string; title: string; kicker: string; blurb: string; chips: string[]; card: { badge: string; note: string; }; } | { label: string; shortLabel: string; title: string; kicker: string; blurb: string; chips: string[]; card: { ...; }; } | { ...; } | { ...; }'.
  Property 'chips' does not exist on type '{ label: string; shortLabel: string; title: string; kicker: string; blurb: string; }'.
src/App.tsx(589,31): error TS7006: Parameter 'chip' implicitly has an 'any' type.
src/App.tsx(635,55): error TS2339: Property 'card' does not exist on type '{ label: string; shortLabel: string; title: string; kicker: string; blurb: string; chips: string[]; card: { badge: string; note: string; }; } | { label: string; shortLabel: string; title: string; kicker: string; blurb: string; chips: string[]; card: { ...; }; } | { ...; } | { ...; }'.
  Property 'card' does not exist on type '{ label: string; shortLabel: string; title: string; kicker: string; blurb: string; }'.
src/App.tsx(636,54): error TS2339: Property 'card' does not exist on type '{ label: string; shortLabel: string; title: string; kicker: string; blurb: string; chips: string[]; card: { badge: string; note: string; }; } | { label: string; shortLabel: string; title: string; kicker: string; blurb: string; chips: string[]; card: { ...; }; } | { ...; } | { ...; }'.
  Property 'card' does not exist on type '{ label: string; shortLabel: string; title: string; kicker: string; blurb: string; }'.
```

## OpenCode Signal / Error Tail
```
if (failures > 0) process.exit(1);
ErrorBoundary.tsx
e2e/explore.spec.ts:429:      }, textSize);
  const [failed, setFailed] = useState(false);
        if (active) setFailed(true);
        {!failed && report && level && (
        {failed ? (
            data-trophies-error
            {copy.trophies.loadFailed}
.error-card {
.error-card--story {
.error-card__rex {
.error-card__title {
.error-card__button {
  line-height: 1.15;
}
.reader__hook {
  margin-top: 6px;
  color: var(--ink-secondary);
  font-size: var(--text-md);
  font-weight: 700;
  line-height: 1.35;
/* T-RECO2: short Wonder Trail reason line (Surprise Me and Picked for you). */
.reader__reason {
  display: inline-flex;
  align-items: center;
  align-self: flex-start;
  margin: 10px 0 0;
  padding: 5px 11px;
  border: 1.5px solid var(--border-card);
  border-radius: var(--radius-pill);
  background: var(--surface-sunk);
  font-size: var(--text-sm);
  line-height: 1.3;
> build · deepseek-v4.1-flash-free
```
