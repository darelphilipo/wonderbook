<div align="center">

<img src="docs/pictures/icon.webp" width="112" alt="WonderBook app icon">

# WonderBook

**A calm little encyclopedia for curious kids aged 6 to 12.**

198 true stories with real photos. No ads, no accounts, and it works without the internet.

[**Try it in your browser**](https://darelphilipo.github.io/wonderbook/) · [**Get the Android test app**](https://github.com/darelphilipo/wonderbook/releases/tag/dev-latest) · [**Privacy policy**](https://darelphilipo.github.io/wonderbook/privacy.html)

</div>

<p align="center">
  <img src="docs/pictures/phone-explore.webp" width="24%" alt="Explore: the story of the day and colorful shelves">
  <img src="docs/pictures/phone-shelf.webp" width="24%" alt="The Dinosaurs shelf with photo cards">
  <img src="docs/pictures/phone-sounds.webp" width="24%" alt="Wild Sound Lab playing a blue whale">
  <img src="docs/pictures/phone-planets.webp" width="24%" alt="The Solar System with moving planets">
</p>

## What kids can do

- 📖 **Read true stories.** There are eight shelves: Animals, Space, History, Dinosaurs, My Body, Wild Earth, How It Works and Kids Around the World.
- 👂 **Listen along.** Read Aloud reads a story out loud with the device's own voice.
- 🌍 **Find something new each day.** Today's Discovery picks one story, and Surprise me picks another.
- 🔊 **Hear real sounds.** The Wild Sound Lab has 24 of them, and a game to guess what made each one.
- 🪐 **Watch the planets move.** Tap one to see its photo and facts.
- 🏆 **See the fastest, tallest and oldest things** in the Top 10 lists.
- ✏️ **Draw and write** in the Field Notebook, with stamps and fact cards.
- 🐾 **Collect stamps, badges and levels** by reading and taking short quizzes.

It works on phones and tablets.

<p align="center">
  <img src="docs/pictures/tablet-explore.webp" width="90%" alt="WonderBook on a tablet, with shelves next to the story of the day">
</p>

## What parents should know

| | |
| --- | --- |
| **Safe by design** | No ads, no chat, no tracking and no sign-up. Kids never see a link out of the app. |
| **Private** | Stories read, drawings and nicknames stay on your device. We never see them. |
| **Two reading levels** | Explorer for ages 6 to 8 and Scholar for ages 9 to 12. |
| **More than one child** | Up to four readers, each with their own progress and drawings. |
| **Parents' Corner** | A daily reading timer, a reading log and other settings, behind a sum or your own PIN. |
| **Free** | Every story in the app today is free. |

## How to get it

WonderBook isn't on Google Play yet. Until then you can:

- **Try it in a browser:** open the [web version](https://darelphilipo.github.io/wonderbook/). Nothing to install.
- **Test it on Android:** download `app-debug.apk` from the [test release](https://github.com/darelphilipo/wonderbook/releases/tag/dev-latest) and open it on your phone or tablet. Android will ask you to allow the install. This is a test version, so expect it to change often.

## Where the stories and photos come from

The stories are based on [Simple English Wikipedia](https://simple.wikipedia.org), then shortened and rewritten for kids. Each one is checked against its source.

The photos are real, mostly from Wikimedia Commons, and never made by AI. A few stories use drawings made by people. The red panda and the app icon are the only pictures made with an AI tool.

Everyone whose work we use is named in the app, under Parents' Corner.

## Questions and ideas

Know a topic kids would love? [Suggest a story](https://github.com/darelphilipo/wonderbook/issues/new?template=suggest-a-story.yml). The [guide](CONTRIBUTING.md) says what makes a good one.

Found a mistake in a story, or something that doesn't work? [Open an issue](https://github.com/darelphilipo/wonderbook/issues) and say which story or screen it was. Please leave out your child's name and other private details, because issues are public.

<details>
<summary><b>For developers</b></summary>

<br>

WonderBook is built with React, TypeScript and Vite, and Capacitor turns it into an Android app. You need Node 22.

```bash
npm install
npm run dev          # open the app in a browser
npm run typecheck    # check the types
npm run build        # check stories, credits, sizes and tests, then build
npx playwright test e2e/smoke.spec.ts    # quick test on a phone and a tablet size
```

| Where | What |
| --- | --- |
| `src/` | The app |
| `public/packs/` and `public/media/` | Stories, photos and sounds |
| `e2e/` | Tests that use the app like a kid does |
| `android/` | The Android project |
| `scripts/` | Checks and tools for stories and photos |

**License:** the code is public to read, but it is not open source. The stories are adapted from Wikipedia under CC BY-SA 4.0, and each photo and sound keeps its own license. See [`LICENSE`](LICENSE).

More to read:

- [`CONTEXT.md`](CONTEXT.md): a short map of the code
- [`DESIGN_SYSTEM.md`](DESIGN_SYSTEM.md): colors, sizes and layout rules
- [`CONTENT_RULES.md`](CONTENT_RULES.md): which stories, photos and sounds are allowed
- [`AGENTS.md`](AGENTS.md): how the automatic coding runs work
- [`docs/SETUP.md`](docs/SETUP.md): keys, releases and the run timer, for the owner

</details>
