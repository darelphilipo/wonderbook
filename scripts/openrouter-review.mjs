#!/usr/bin/env node
/**
 * Test reviewer: checks starter stories against their saved source text
 * using a model on OpenRouter. Read only: it never edits the story pack.
 *
 * Usage: OPENROUTER_API_KEY=... node scripts/openrouter-review.mjs <model> <id,id,...>
 * Writes review-output/<id>.json and review-output/summary.md
 */
import fs from 'node:fs';
import path from 'node:path';

const [model = 'z-ai/glm-latest:free', idList = 'blue-whale'] = process.argv.slice(2);
const key = process.env.OPENROUTER_API_KEY;
const endpoint = process.env.OPENROUTER_URL || 'https://openrouter.ai/api/v1/chat/completions';
if (!key) { console.error('OPENROUTER_API_KEY is not set.'); process.exit(1); }

const pack = JSON.parse(fs.readFileSync('public/packs/starter/articles.json', 'utf8')).articles;
const ids = idList === 'all' ? pack.map((a) => a.id) : idList.split(',').map((s) => s.trim()).filter(Boolean);
const MAX_SOURCE = 60000; // characters of source text sent per story
fs.mkdirSync('review-output', { recursive: true });

const RULES = `You are a strict fact checker for WonderBook, an offline encyclopedia for kids aged 6 to 12.
You get one story as JSON and the source text it must be based on. Check every field:
(1) every number, date, comparison and claim with only, first, biggest, fastest, never, every or all is in the source;
(2) comparisons use only these sizes and are rounded honestly: school bus 12 m, car 4.5 m, giraffe 5 m, a 6 year old 1.15 m tall, classroom 9 m wide, walking 5 km/h, highway car 100 km/h, ruler 30 cm, pencil 19 cm, paper clip 3 cm, grain of rice 6 mm, grain of sand 0.5 mm; no fractions smaller than a half; "tall" only for height;
(3) metric units only, speeds in km/h, never m/s, mph, miles, feet or pounds;
(4) the mystery is an open question the source mentions, and the story does not answer it;
(5) weird_but_true is surprising, from the source, and not already in body, scholarBody or facts;
(6) wrong quiz choices are believable, the same kind of thing as the answer and never also true; the guess question differs from every quiz question; the hook does not give away the guess answer; at most 1 name or date question;
(7) facts, size_it_up and weird_but_true agree with the story text;
(8) nothing scary or unsuitable for a 6 year old, and no long dashes.
Reply with JSON only, no other text:
{"verdict": "APPROVE" or "FIX_NEEDED", "issues": [{"check": 1-8, "field": "<field>", "problem": "<what is wrong>", "fix": "<exact replacement text, grounded in the source>"}]}
Only list real problems you can point to in the source. If there are none, use APPROVE with an empty list.`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function ask(messages) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    const started = Date.now();
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, messages, temperature: 0 }),
    });
    const text = await res.text();
    const secs = ((Date.now() - started) / 1000).toFixed(1);
    if (res.ok) {
      const j = JSON.parse(text);
      if (j.error) throw new Error(`API error: ${JSON.stringify(j.error).slice(0, 400)}`);
      return { content: j.choices?.[0]?.message?.content || '', usage: j.usage || {}, secs, served: j.model };
    }
    console.log(`  attempt ${attempt}: HTTP ${res.status} after ${secs}s: ${text.slice(0, 300)}`);
    if (res.status !== 429 && res.status < 500) throw new Error(`HTTP ${res.status}: ${text.slice(0, 400)}`);
    await sleep(20000 * attempt);
  }
  throw new Error('Gave up after 3 attempts (rate limit or server error).');
}

function parseVerdict(content) {
  const m = content.match(/\{[\s\S]*\}/);
  if (!m) return null;
  try { return JSON.parse(m[0]); } catch { return null; }
}

const rows = [];
let failed = 0;
for (const id of ids) {
  const story = pack.find((a) => a.id === id);
  const srcFile = path.join('content/sources', `${id}.txt`);
  if (!story || !fs.existsSync(srcFile)) { console.log(`${id}: no story or no source, skipped`); rows.push(`| ${id} | skipped | | |`); continue; }
  const source = fs.readFileSync(srcFile, 'utf8').slice(0, MAX_SOURCE);
  console.log(`${id}: asking ${model} (${source.length} source chars)`);
  try {
    const out = await ask([
      { role: 'system', content: RULES },
      { role: 'user', content: `STORY JSON:\n${JSON.stringify(story, null, 1)}\n\nSOURCE TEXT:\n${source}` },
    ]);
    const v = parseVerdict(out.content);
    fs.writeFileSync(`review-output/${id}.json`, JSON.stringify({ id, model, served: out.served, secs: out.secs, usage: out.usage, verdict: v, raw: v ? undefined : out.content }, null, 2));
    if (!v) { failed++; console.log(`  could not read JSON from the reply after ${out.secs}s`); rows.push(`| ${id} | unreadable reply | ${out.secs}s | |`); continue; }
    const issues = v.issues || [];
    console.log(`  ${v.verdict} with ${issues.length} issue(s) in ${out.secs}s, tokens ${out.usage.prompt_tokens || '?'} in / ${out.usage.completion_tokens || '?'} out`);
    for (const i of issues) console.log(`   - (${i.check}) ${i.field}: ${i.problem} => ${i.fix}`);
    rows.push(`| ${id} | ${v.verdict} | ${out.secs}s | ${issues.map((i) => `(${i.check}) ${i.field}: ${String(i.problem).replace(/\|/g, '/')}`).join('<br>')} |`);
  } catch (e) {
    failed++;
    console.log(`  failed: ${e.message}`);
    rows.push(`| ${id} | error | | ${e.message.replace(/\|/g, '/').slice(0, 200)} |`);
  }
}

const summary = `## OpenRouter review test\n\nModel: \`${model}\`\n\n| Story | Verdict | Time | Issues |\n|---|---|---|---|\n${rows.join('\n')}\n`;
fs.writeFileSync('review-output/summary.md', summary);
console.log('\n' + summary);
if (failed === ids.length) process.exit(1);
