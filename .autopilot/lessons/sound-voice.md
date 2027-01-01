# Lessons: Sound and Voice

Read this before you change any sound, Sound Lab or Read Aloud. It is part of `AGENTS.md`.

- Leaving the app: everything that makes a sound (voice, animal calls, a name waiting on a timer) stops through `onAppHidden` in `src/platform/appHidden.ts`. Never add a second `visibilitychange` listener for sound. A tap that makes a sound answers within half a second, even on a device with no voice.
- Voice: only `src/platform/readAloud.ts` talks to the speech plugin. Its `speak` call never finishes after a `stop`, so never wait for it: give each sentence a number and ignore late answers. Only voices that work offline are used. An empty voice list is never a final answer on the first try, on Android or in a browser: Chrome fills its list a moment later, so ask again and test with a list that arrives late. The voice stops or pauses when its story or screen goes away.
- Sound tests: two small sounds within 60ms count as one, and helpers like `openAllStories` and `searchFor` tap buttons that make a sound. Wait 90ms after each one (`pauseBetweenTaps`) before the sound you check, or the test fails now and then.
- Opening something over a sound: whatever opens over Sound Lab calls `stopSoundLab()`, the one stop for both the sound and a name still being said (`onStopSoundLab`). Read Aloud stops for the quiz and Make a fact card (`overlayOpen` in `useStorySpeech`) and for a new level page (`LevelPage`), and keeps going under a photo. Any new full page that can open over a story stops it too.
