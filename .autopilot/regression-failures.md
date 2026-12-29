# Regression Failures (Priority #0)

- **sound.spec.ts :: preloads clips, plays matched earcons, respects mute, and logs zero audio errors** (tablet) [flaky: passed on retry, check only if it repeats]: Error: expect(received).toEqual(expected) // deep equality Expected: ArrayContaining [StringContaining "/media/sfx/rex-pop.mp3"] Received: ["http://127.0.0.1:4173/media/sfx/tap.mp3", "http://127.0.0.1:4173/media/sfx/favorite-on.mp3", "http://127.0.0.1:4173/media/sfx/favorite-off.mp3", "http://127.0.0.1:4173/media/sfx/tap-2.mp3"] Call Log: - Timeout 5000ms exceeded while waiting on the predicate
