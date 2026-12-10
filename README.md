# WonderBook — Offline Kids Encyclopedia (Ages 6–12)

**Claim:** *Ad-Free Offline Kids Encyclopedia*

## What WonderBook Does
*(Updated automatically by OpenCode Autopilot as user-facing features ship.)*
- **Explore:** 100% offline encyclopedia with Explorer (6–8) & Scholar (9–12) reading levels, visible search, zoomable real photos, and opt-in Read Aloud.
- **Wild Sound Lab:** Exotic wildlife audio soundboard with acoustic facts and a timed Guess the Sound challenge.
- **Top 10:** Curated Guinness-style Record-Breaker lists linked directly to offline articles.
- **Field Notebook:** Touch-friendly drawing canvas + collectible creature/fact card maker.
- **Parents' Corner:** Birth-year/math gate with Daily Reading Log, Screen-Time Timer, Read Myself Only toggle, Profile Manager, and one-time Offline Expansion Packs.

---

## Quick Setup Checklist

### 1. Initialize GitHub Repo
1. Create a new GitHub repository (e.g., `wonderbook`) and unzip this starter kit into the root.
2. Push to `main`.
3. Enable **GitHub Pages** → Source: **GitHub Actions** (for 30-second phone/tablet web previews).

### 2. Add GitHub Repository Secrets
Go to **Settings → Secrets and variables → Actions** and add:
- `OPENCODE_KEY` *(required)* — your OpenCode API key.
- `TAVILY_API_KEY` *(optional, recommended)* — free tier (1,000 searches/mo) for Pre-Flight Reddit/Web UX research.
- `BRAVE_API_KEY` *(optional fallback)* — if you prefer Brave Search over Tavily.

### 3. Deploy the Cloudflare Worker Watchdog
```bash
cd cloudflare-worker
npx wrangler secret put GH_PAT   # Fine-grained PAT with Actions:Write, Issues:Write, Contents:Read
npx wrangler deploy
```
- Update `GH_OWNER` and `GH_REPO` in `cloudflare-worker/wrangler.toml` if your repo name differs.
- Visit `https://wonderbook-watchdog.<your-subdomain>.workers.dev/status` anytime from your phone to check Autopilot state.

### 4. Manual Gemini Planning Handoff
When Autopilot hits a complex task (or 2 failed regression attempts), it opens a **`needs-human-plan`** issue and pauses:
1. Copy `PLAN_REQUEST.md` from `main` into Gemini.
2. Reply on the GitHub Issue with `/plan <paste Gemini output>`.
3. The bot saves `PLAN_RESPONSE.md`, closes the issue, and the Cloudflare Worker automatically resumes.
