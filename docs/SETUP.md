# Setup for the Owner

How the parts around the app are set up. The app itself is described in the [README](../README.md). Never put a key, a password or the signing file in this repository.

## GitHub

1. **Website:** Settings, Pages, Source: GitHub Actions. This serves the web version and the privacy policy.
2. **Secrets:** Settings, Secrets and variables, Actions.

| Secret | What for | Needed |
| --- | --- | --- |
| `OPENCODE_KEY` | The automatic coding runs | Yes |
| `TAVILY_API_KEY`, `BRAVE_API_KEY` | Web research before a new feature | No |
| `FIREBASE_PROJECT_ID`, `FIREBASE_SERVICE_ACCOUNT` | The app check on Firebase devices | No |
| `ANDROID_KEYSTORE_BASE64` | The signing file as text (`base64 -w 0 upload-keystore.jks`) | For a Play release |
| `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` | Opens the signing file | For a Play release |

Keep a copy of the signing file and its passwords somewhere safe outside GitHub.

## The run timer

A Cloudflare Worker starts a run about every 15 minutes when a task waits in `TASKS.md`. It starts nothing while a run is active, while the runs are paused, or while an issue called `needs-human-plan` is open.

The live Worker is changed on Cloudflare itself. **Do not deploy the copy in `cloudflare-worker/`**: it is older and would replace the working one.

## When the runs stop and ask for a plan

After three unfinished runs in a row, or for a very large task, an issue called `needs-human-plan` opens.

1. Give `PLAN_REQUEST.md` to Claude or Gemini.
2. Reply to the issue with `/plan` and the plan.

The issue closes and the runs go on.

## Story ideas from parents

Ideas from the form open as issues with the label `story-idea`. They never start a run or a build.

1. Read the idea. Hide or delete anything private about a child right away.
2. If you like it, add the topic to `TASKS.md` in your own words, then close the issue with a short thank you.
3. **Never write `/opencode` on an issue someone else opened.** That gives their text to the coding model as an order.

## Workflows you can start by hand

| Workflow | What it does |
| --- | --- |
| `build-apk.yml` | Makes the test app and puts it in the `dev-latest` release |
| `build-aab.yml` | Makes the signed file for Google Play |
| `deploy-pages.yml` | Updates the web version |
| `regression.yml` | Runs every test |
| `app-pictures.yml` | Takes pictures of the app on Android phones and tablets. By hand, `thorough=true` checks every screen, and `only=notebook` with it checks just the Notebook |

For example: `gh workflow run build-apk.yml --repo darelphilipo/wonderbook`

## Google Play

The steps are in `TASKS.md`, under `Manual Play Console Checklist`. In short: target ages 6 to 8 and 9 to 12, the privacy policy link `https://darelphilipo.github.io/wonderbook/privacy.html`, no data collected or shared, then a closed test with at least 12 testers for 14 days in a row.
