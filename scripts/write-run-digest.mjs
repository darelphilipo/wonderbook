#!/usr/bin/env node
import fs from 'node:fs';
import { execSync } from 'node:child_process';

const stripAnsi = (s) => s.replace(/\x1B\[[0-?]*[ -/]*[@-~]/g, '');
const readFileSafe = (p) => (fs.existsSync(p) ? stripAnsi(fs.readFileSync(p, 'utf8')) : '');
const tailLines = (text, n) => text.split(/\r?\n/).filter((l) => l.trim()).slice(-n);

const env = process.env;
const outcome = env.OUTCOME || 'unknown';
const buildStatus = env.BUILD_STATUS || 'skip';
const e2eStatus = env.E2E_STATUS || 'skip';
const timedOut = env.RUN_TIMED_OUT || 'no';
const rateLimited = env.RUN_RATE_LIMITED || 'no';
const exitCode = env.RUN_EXIT || '0';
const reviewVerdict = env.REVIEW_VERDICT || 'SKIP';

let changedFiles = '(none)';
try {
  changedFiles = execSync('git status --short', { encoding: 'utf8' }).trim() || '(none)';
} catch {}

const out = [
  `# WonderBook Last Run Digest — Run #${env.RUN_NUMBER || '?'}`,
  `- **Timestamp (UTC):** ${new Date().toISOString()}`,
  `- **Outcome:** \`${outcome}\` | **Duration:** ${env.RUN_DURATION || '?'} | **Exit:** ${exitCode}`,
  `- **Timeout:** ${timedOut} | **Rate Limited:** ${rateLimited} | **Tokens:** ${env.RUN_TOKENS || 'n/a'}`,
  `- **Review:** ${reviewVerdict} | **Build:** ${buildStatus} | **Smoke E2E:** ${e2eStatus}`,
  '',
  '## Changed Files',
  '```',
  changedFiles.split('\n').slice(0, 25).join('\n'),
  '```'
];

// Include reviewer notes if FIX_NEEDED or NEEDS_PLAN
if (fs.existsSync('/tmp/review-verdict.json')) {
  try {
    const rv = JSON.parse(fs.readFileSync('/tmp/review-verdict.json', 'utf8'));
    if (Array.isArray(rv.notes) && rv.notes.length > 0 && rv.verdict !== 'APPROVE') {
      out.push('', '## Reviewer Notes', ...rv.notes.slice(0, 10).map((n) => `- ${n}`));
    }
  } catch {}
}

// Only attach log excerpts if something actually failed or hit a limit
if (buildStatus === 'fail') {
  const lines = tailLines(readFileSafe('/tmp/build.log'), 40);
  out.push('', '## Build Error Tail', '```', ...lines, '```');
}

if (e2eStatus === 'fail') {
  const lines = tailLines(readFileSafe('/tmp/e2e.log'), 50);
  out.push('', '## Smoke E2E Failure Tail', '```', ...lines, '```');
}

if (exitCode !== '0' || timedOut === 'yes' || rateLimited === 'yes' || outcome === 'no-op') {
  const raw = readFileSafe('/tmp/opencode-run.log');
  const errLines = raw
    .split(/\r?\n/)
    .filter((l) => /error|fail|exception|429|rate.?limit|quota|timeout|enoent|err_/i.test(l))
    .filter((l) => !/npm warn|deprecated/i.test(l))
    .slice(-20);
  const tail = tailLines(raw, 25);
  const combined = [...new Set([...errLines, ...tail])].slice(-35);
  if (combined.length > 0) {
    out.push('', '## OpenCode Signal / Error Tail', '```', ...combined, '```');
  }
}

fs.mkdirSync('.autopilot', { recursive: true });
fs.writeFileSync('.autopilot/LAST_RUN_DIGEST.md', out.slice(0, 120).join('\n') + '\n', 'utf8');
