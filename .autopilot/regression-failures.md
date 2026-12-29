# Regression Failures (Priority #0)

- **shelf-page.spec.ts :: chips, cards, trail cards and reader badges keep their shelf colors** (tablet): Error: reader eyebrow expect(received).toBe(expected) // Object.is equality Expected: "rgb(21, 115, 71)" Received: "rgb(255, 255, 255)"
- **sound.spec.ts :: preloads clips, plays matched earcons, respects mute, and logs zero audio errors** (tablet) [flaky: passed on retry, check only if it repeats]: Error: expect(received).toEqual(expected) // deep equality Expected: ArrayContaining [StringContaining "/media/sfx/rex-pop.mp3"] Received: ["http://127.0.0.1:4173/media/sfx/tap.mp3", "http://127.0.0.1:4173/media/sfx/favorite-on.mp3", "http://127.0.0.1:4173/media/sfx/favorite-off.mp3", "http://127.0.0.1:4173/media/sfx/tap-2.mp3"] Call Log: - Timeout 5000ms exceeded while waiting on the predicate
- **story.spec.ts :: reader uses the grown-up level, grows type, then Back closes** (tablet): Error: expect(received).toBe(expected) // Object.is equality Expected: "absolute" Received: "fixed"
- **tablet-turn.spec.ts :: the opened photo fits above its caption on short tablet screens** (tablet): Test timeout of 30000ms exceeded.
