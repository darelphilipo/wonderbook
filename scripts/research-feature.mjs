#!/usr/bin/env node
/**
 * Pre-Flight Feature Research Script
 * - Inspects TASKS.md for the active task (In Progress or first Queue item).
 * - Only runs if the task has a `[research]` tag and `.autopilot/research/<id>.md` does not exist.
 * - Mines Google Play Store (top 3 competitor apps, top 60 helpful reviews each, filtered >= 40 chars,
 *   keeping 15-20 negative/mixed 1-3★ pain points + 5-8 positive 4-5★ highlights) via `google-play-scraper`.
 * - Optionally queries Tavily API (or Brave Search API fallback) for Reddit parent/kid feedback & tablet UX tips.
 * - Saves a concise raw snippet bundle to /tmp/research-raw.txt for distillation into `.autopilot/research/<id>.md`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const TASKS_FILE = 'TASKS.md';
const RESEARCH_DIR = '.autopilot/research';

// Curated Play Store discovery queries per WonderBook [research] task
const PLAY_STORE_QUERIES = {
  T3: 'kids encyclopedia learning app',
  T5: 'kids offline encyclopedia reading',
  T6: 'kids animal science trivia quiz',
  T7: 'kids wildlife animal sounds',
  T8: 'kids world records fun facts',
  T9: 'kids drawing notebook sketchbook',
  T11: 'parental control kids reading timer',
  T12: 'kids educational offline packs'
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function findNextResearchTask() {
  if (!fs.existsSync(TASKS_FILE)) return null;
  const text = fs.readFileSync(TASKS_FILE, 'utf8');
  const lines = text.split(/\r?\n/);

  let section = '';
  for (const line of lines) {
    if (line.startsWith('## ')) {
      section = line.replace('## ', '').trim();
      continue;
    }
    if (section === 'In Progress' || section === 'Queue') {
      if (!line.startsWith('- [ ]')) continue;
      const m = line.match(/^- \[ \] \*\*(T[\w-]+)\s+\[research\]:\*\*\s*(.+)$/);
      if (m) {
        return { id: m[1], desc: m[2].trim() };
      }
      // Active task (first In Progress or first Queue item) is not tagged [research]
      return null;
    }
  }
  return null;
}

async function loadGooglePlayScraper() {
  const candidates = [
    '/tmp/research-deps/node_modules/google-play-scraper/index.js',
    'google-play-scraper'
  ];
  for (const candidate of candidates) {
    try {
      const target = candidate.startsWith('/') ? pathToFileURL(candidate).href : candidate;
      const mod = await import(target);
      return mod.default || mod;
    } catch {
      // Try next candidate
    }
  }
  return null;
}

function buildPlayStoreTerm(task) {
  if (PLAY_STORE_QUERIES[task.id]) return PLAY_STORE_QUERIES[task.id];
  const cleaned = task.desc
    .split(':')[0]
    .replace(/\*\*/g, '')
    .replace(/[^a-zA-Z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 50);
  return cleaned.toLowerCase().includes('kid') ? cleaned : `kids ${cleaned}`;
}

async function minePlayStoreReviews(task) {
  const gplay = await loadGooglePlayScraper();
  if (!gplay) {
    return ['## Google Play Store Mining\n- Skipped: `google-play-scraper` not installed.\n'];
  }

  const term = buildPlayStoreTerm(task);
  const sections = [`## Google Play Store Competitor Mining (Query: "${term}")`];

  try {
    const apps = await gplay.search({ term, num: 3, lang: 'en', country: 'us' });
    if (!apps || apps.length === 0) {
      sections.push('- No matching Play Store apps found.\n');
      return sections;
    }

    const negPool = [];
    const posPool = [];

    for (const app of apps.slice(0, 3)) {
      sections.push(`- **App:** ${app.title} (\`${app.appId}\`) — Rating: ${app.scoreText || app.score || 'n/a'}`);
      await sleep(500); // Polite pacing to avoid Google rate limits

      try {
        const res = await gplay.reviews({
          appId: app.appId,
          sort: gplay.sort?.HELPFULNESS ?? 2,
          num: 60,
          lang: 'en',
          country: 'us'
        });
        const items = Array.isArray(res) ? res : (res?.data || []);
        const filtered = items
          .filter((r) => typeof r.text === 'string' && r.text.trim().length >= 40)
          .map((r) => ({
            appTitle: app.title,
            score: Number(r.score) || 0,
            thumbsUp: Number(r.thumbsUp) || 0,
            text: r.text.replace(/\s+/g, ' ').trim().slice(0, 280)
          }));

        const neg = filtered
          .filter((r) => r.score >= 1 && r.score <= 3)
          .sort((a, b) => b.thumbsUp - a.thumbsUp)
          .slice(0, 7);
        const pos = filtered
          .filter((r) => r.score >= 4)
          .sort((a, b) => b.thumbsUp - a.thumbsUp)
          .slice(0, 3);

        negPool.push(...neg);
        posPool.push(...pos);
      } catch (err) {
        sections.push(`  - Review fetch error for ${app.appId}: ${err.message}`);
      }
    }

    // Global caps: 15-20 negative/mixed (<=20) and 5-8 positive (<=8)
    const topNeg = negPool.sort((a, b) => b.thumbsUp - a.thumbsUp).slice(0, 20);
    const topPos = posPool.sort((a, b) => b.thumbsUp - a.thumbsUp).slice(0, 8);

    sections.push('\n### Play Store Negative/Mixed Reviews (1★–3★ UX Pain Points & Bugs)');
    if (topNeg.length === 0) {
      sections.push('- (none found >= 40 chars)');
    } else {
      for (const r of topNeg) {
        sections.push(`- [${r.appTitle} | ${r.score}★ | 👍${r.thumbsUp}] ${r.text}`);
      }
    }

    sections.push('\n### Play Store Positive Reviews (4★–5★ What Kids & Parents Love)');
    if (topPos.length === 0) {
      sections.push('- (none found >= 40 chars)');
    } else {
      for (const r of topPos) {
        sections.push(`- [${r.appTitle} | ${r.score}★ | 👍${r.thumbsUp}] ${r.text}`);
      }
    }
    sections.push('');
  } catch (err) {
    sections.push(`- Play Store search error: ${err.message}\n`);
  }

  return sections;
}

async function searchTavily(query, apiKey) {
  const res = await fetch('https://api.tavily.com/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      api_key: apiKey,
      query,
      search_depth: 'basic',
      max_results: 4
    })
  });
  if (!res.ok) throw new Error(`Tavily HTTP ${res.status}`);
  const data = await res.json();
  return (data.results || []).map((r) => `- ${r.title} (${r.url}): ${(r.content || '').slice(0, 320)}`);
}

async function searchBrave(query, apiKey) {
  const url = `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(query)}&count=4`;
  const res = await fetch(url, {
    headers: { Accept: 'application/json', 'X-Subscription-Token': apiKey }
  });
  if (!res.ok) throw new Error(`Brave HTTP ${res.status}`);
  const data = await res.json();
  return (data.web?.results || []).map((r) => `- ${r.title} (${r.url}): ${(r.description || '').slice(0, 320)}`);
}

async function main() {
  const task = findNextResearchTask();
  if (!task) {
    console.log('RESEARCH_NEEDED=false');
    return;
  }

  fs.mkdirSync(RESEARCH_DIR, { recursive: true });
  const briefPath = path.join(RESEARCH_DIR, `${task.id}.md`);
  if (fs.existsSync(briefPath)) {
    console.log(`Research brief already cached at ${briefPath}`);
    console.log('RESEARCH_NEEDED=false');
    return;
  }

  const sections = [`# Raw Research for ${task.id}: ${task.desc}\n`];

  // 1. Free Play Store app discovery & high-signal review mining (no API key required)
  const playSections = await minePlayStoreReviews(task);
  sections.push(...playSections);

  // 2. Optional Reddit & Web UX search via Tavily or Brave
  const tavilyKey = process.env.TAVILY_API_KEY || '';
  const braveKey = process.env.BRAVE_API_KEY || '';
  if (tavilyKey || braveKey) {
    const shortTopic = task.desc.split(':')[0].replace(/\*\*/g, '').slice(0, 80);
    const queries = [
      `site:reddit.com (r/Parenting OR r/homeschool OR r/teachers OR r/AndroidApps) "${shortTopic}" kids app frustrating OR wish`,
      `site:reddit.com (r/Parenting OR r/homeschool) "${shortTopic}" kids app ages 6 to 12 favorite`,
      `"${shortTopic}" kids tablet mobile app UX design best practices ages 6-12`
    ];

    for (const q of queries) {
      try {
        const hits = tavilyKey ? await searchTavily(q, tavilyKey) : await searchBrave(q, braveKey);
        sections.push(`## Web/Reddit Query: ${q}\n${hits.join('\n') || '(no results)'}\n`);
      } catch (err) {
        sections.push(`## Web/Reddit Query: ${q}\n- Error: ${err.message}\n`);
      }
    }
  } else {
    sections.push('## Web/Reddit Search\n- Skipped (no TAVILY_API_KEY or BRAVE_API_KEY configured); using Play Store review mining only.\n');
  }

  fs.writeFileSync('/tmp/research-raw.txt', sections.join('\n'), 'utf8');
  console.log('RESEARCH_NEEDED=true');
  console.log(`RESEARCH_TASK_ID=${task.id}`);
  console.log(`RESEARCH_BRIEF_PATH=${briefPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(0); // Never block build on optional research failure
});
