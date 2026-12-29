# Regression Failures (Priority #0)

- **discovery.spec.ts :: Today's Discovery photo, title and hook open the story once and Back closes it** (phone): Test timeout of 30000ms exceeded.
- **sound.spec.ts :: preloads clips, plays matched earcons, respects mute, and logs zero audio errors** (phone) [flaky: passed on retry, check only if it repeats]: Error: expect(received).toEqual(expected) // deep equality Expected: ArrayContaining [StringContaining "/media/sfx/story-open.mp3"] Received: ["http://127.0.0.1:4173/media/sfx/rex-pop.mp3", "http://127.0.0.1:4173/media/sfx/tap.mp3", "http://127.0.0.1:4173/media/sfx/favorite-on.mp3", "http://127.0.0.1:4173/media/sfx/favorite-off.mp3", "http://127.0.0.1:4173/media/sfx/rex-pop.mp3", "http://127.0.0.1
