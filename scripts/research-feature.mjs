#!/usr/bin/env node
/**
 * Pre-Flight Feature Research Script
 * - Inspects TASKS.md for the active task (In Progress or first Queue item).
 * - Only runs if the task has a `[research]` tag and `.autopilot/research/<id>.md` does not exist.
 * - Queries Tavily API (or Brave Search API fallback) for Reddit parent/kid feedback & tablet UX tips.
 * - Saves a concise raw snippet bundle to /tmp/research-raw.txt for distillation into `.autopilot/research/<id>.md`.
 */
import fs from 'node:fs';
import path from 'node:path';

const TASKS_FILE = 'TASKS.md';
const RESEARCH_DIR = '.autopilot/research';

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
      const m = line.match(/^- \[ \] \*\*(T\w+)\s+\[research\]:\*\*\s*(.+)$/);
      if (m) {
        return { id: m[1], desc: m[2].trim() };
      }
      // If an In Progress task exists without [research], stop searching Queue
      if (section === 'In Progress' && line.startsWith('- [ ]')) {
        return null;
      }
    }
  }
  return null;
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

  const tavilyKey = process.env.TAVILY_API_KEY || '';
  const braveKey = process.env.BRAVE_API_KEY || '';
  if (!tavilyKey && !braveKey) {
    console.log('No TAVILY_API_KEY or BRAVE_API_KEY configured — skipping web research.');
    console.log('RESEARCH_NEEDED=false');
    return;
  }

  const shortTopic = task.desc.split(':')[0].replace(/\*\*/g, '').slice(0, 80);
  const queries = [
    `site:reddit.com (r/Parenting OR r/homeschool OR r/teachers OR r/AndroidApps) "${shortTopic}" kids app frustrating OR wish`,
    `site:reddit.com (r/Parenting OR r/homeschool) "${shortTopic}" kids app ages 6 to 12 favorite`,
    `"${shortTopic}" kids tablet mobile app UX design best practices ages 6-12`
  ];

  const sections = [`# Raw Research for ${task.id}: ${task.desc}\n`];
  for (const q of queries) {
    try {
      const hits = tavilyKey ? await searchTavily(q, tavilyKey) : await searchBrave(q, braveKey);
      sections.push(`## Query: ${q}\n${hits.join('\n') || '(no results)'}\n`);
    } catch (err) {
      sections.push(`## Query: ${q}\n- Error: ${err.message}\n`);
    }
  }

  fs.writeFileSync('/tmp/research-raw.txt', sections.join('\n'), 'utf8');
  console.log(`RESEARCH_NEEDED=true`);
  console.log(`RESEARCH_TASK_ID=${task.id}`);
  console.log(`RESEARCH_BRIEF_PATH=${briefPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(0); // Never block build on optional research failure
});
