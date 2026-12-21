# WonderBook Last Run Digest — Run #240
- **Timestamp (UTC):** 2026-12-21T18:09:37.070Z
- **Outcome:** `checkpoint` | **Duration:** 1320s | **Exit:** 137
- **Timeout:** yes | **Rate Limited:** no | **Tokens:** 60 tokens
- **Review:** OFF | **Build:** pass | **Smoke E2E:** pass

## Changed Files
```
M .autopilot/state.json
 M e2e/explore.spec.ts
 M e2e/sound.spec.ts
 M src/components/ErrorBoundary.tsx
 M src/components/ExploreShelf.tsx
 M src/components/Modal.tsx
 M src/components/PhotoLightbox.tsx
 M src/hooks/useOverlayHistory.ts
 M src/styles/theme.css
```

## OpenCode Signal / Error Tail
```
    await expect(errorScreen).toContainText(copy.error.appMessage);
    await expect(errorScreen.locator('.rex')).toBeVisible();
    const result = await scan(page, '[data-error-screen="app"]');
      .soft(result.exits, 'Exactly one exit on the app error card')
    const button = errorScreen.locator('[data-error-action="app"]');
    await expect(button).toHaveText(copy.error.appAction);
    const errorScreen = page.locator('[data-error-screen="story"]');
    await expect(errorScreen).toContainText(copy.error.storyMessage);
      .soft(result.exits, 'Exactly one exit on the story error card')
    // The header stays live while the story error page is open.
p=Path('src/components/ErrorBoundary.tsx')
s=s.replace("type ErrorBoundaryProps = {\n  variant: 'app' | 'story';\n  onBack?: () => void;\n  children: ReactNode;\n};", "type ErrorBoundaryProps = {\n  variant: 'app' | 'story';\n  onBack?: () => void;\n  /** Changing this clears a caught story error without remounting children. */\n  resetKey?: string;\n  children: ReactNode;\n};")
s=s.replace("  componentDidCatch(error: Error, info: ErrorInfo): void {\n    console.error(\n      'WonderBook caught a render error.',\n      error,\n      info.componentStack,\n    );\n  }", "  componentDidCatch(error: Error, info: ErrorInfo): void {\n    console.error(\n      'WonderBook caught a render error.',\n      error,\n      info.componentStack,\n    );\n  }\n\n  componentDidUpdate(prevProps: ErrorBoundaryProps): void {\n    if (\n      this.state.hasError &&\n      prevProps.resetKey !== this.props.resetKey\n    ) {\n      this.setState({ hasError: false });\n    }\n  }")
s=s.replace("        <ErrorBoundary\n          key={activeArticle.id}\n          variant=\"story\"\n          onBack={stepBackArticle}\n        >", "        <ErrorBoundary\n          resetKey={activeArticle.id}\n          variant=\"story\"\n          onBack={stepBackArticle}\n        >")
 src/components/ErrorBoundary.tsx | 11 +++++++++++
p.write_text(s)
p=Path('src/hooks/useOverlayHistory.ts')
s=p.read_text()
s=s.replace("import { useEffect, useRef } from 'react';", "import { useEffect, useLayoutEffect, useRef } from 'react';")
s=s.replace("  useEffect(() => {\n    if (!isOpen) return;\n\n    const entryId = makeEntryId(OVERLAY_KEY);", "  // Layout effects push and trim before paint, so a quick Back press right\n  // after opening (or hopping between stories) sees the history entry.\n  useLayoutEffect(() => {\n    if (!isOpen) return;\n\n    const entryId = makeEntryId(OVERLAY_KEY);")
p=Path('src/components/Modal.tsx')
s=s.replace("      if (openModalCount === 0) {\n        document.body.style.overflow = previousBodyOverflow;\n        const opener = openerRef.current;\n        if (opener?.isConnected) opener.focus();\n      } else {", "      if (openModalCount === 0) {\n        document.body.style.overflow = previousBodyOverflow;\n        const opener = openerRef.current;\n        // Explore and other screens restore their own scroll position; focusing\n        // without preventScroll would yank the page back to the opener card.\n        if (opener?.isConnected) opener.focus({ preventScroll: true });\n      } else {")
PY
git diff --stat; grep -n "useLayoutEffect" src/hooks/useOverlayHistory.ts | head
e2e/explore.spec.ts              |  6 ++++++
 e2e/sound.spec.ts                |  3 +++
 src/components/ExploreShelf.tsx  |  2 +-
 src/components/Modal.tsx         |  4 +++-
 src/components/PhotoLightbox.tsx | 14 +++-----------
 src/hooks/useOverlayHistory.ts   |  6 ++++--
 src/styles/theme.css             |  4 +++-
 8 files changed, 34 insertions(+), 16 deletions(-)
1:import { useEffect, useLayoutEffect, useRef } from 'react';
119:  useLayoutEffect(() => {
> build · deepseek-v4.1-flash-free
```
