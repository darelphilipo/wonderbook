/**
 * WonderBook Autopilot Watchdog (Cloudflare Worker)
 * Runs every 15 minutes via Cron Trigger.
 * - Never overlaps active runs.
 * - Pauses automatically if a `needs-human-plan` issue is open or state.paused === true.
 * - Honors smart cooldowns set by the workflow (5m normal, 30m on OpenCode rate-limit/quota exhaustion).
 * - Trips a 3-failure circuit breaker and opens a `needs-human-plan` issue.
 */

async function ghFetch(env, path, opts = {}) {
  const res = await fetch(`https://api.github.com/repos/${env.GH_OWNER}/${env.GH_REPO}${path}`, {
    ...opts,
    headers: {
      Authorization: `Bearer ${env.GH_PAT}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'wonderbook-watchdog',
      'Content-Type': 'application/json',
      ...(opts.headers || {})
    }
  });
  if (!res.ok) {
    const txt = await res.text();
    const err = new Error(`GitHub API ${res.status} on ${path}: ${txt.slice(0, 200)}`);
    err.status = res.status;
    throw err;
  }
  return res.status === 204 ? null : res.json();
}

async function checkAndTrigger(env) {
  // 1. Check if autopilot is already running or queued
  const runs = await ghFetch(env, '/actions/workflows/opencode-autopilot.yml/runs?per_page=3');
  // Anything not finished counts as active: GitHub also uses waiting, pending
  // and requested for runs that have not started yet.
  const active = (runs.workflow_runs || []).find((r) => r.status !== 'completed');
  if (active) {
    return { action: 'skip', reason: `Run #${active.run_number} is currently ${active.status}` };
  }

  // 2. Check for open needs-human-plan issues
  const planIssues = await ghFetch(env, '/issues?state=open&labels=needs-human-plan');
  if (planIssues.length > 0) {
    return { action: 'paused', reason: `Open needs-human-plan issue #${planIssues[0].number}` };
  }

  // 3. Read .autopilot/state.json from main
  let state = { paused: false, cooldown_until: '1970-01-01T00:00:00Z', consecutive_failures: 0 };
  try {
    const file = await ghFetch(env, '/contents/.autopilot/state.json?ref=main');
    state = JSON.parse(atob(file.content.replace(/\n/g, '')));
  } catch (err) {
    // Only a missing file (first boot) may use the default state. Any other
    // failure could hide a pause, cooldown or tripped breaker, so do not run.
    if (err.status !== 404) {
      return { action: 'skip', reason: `Could not read state.json: ${err.message}` };
    }
  }

  if (state.paused) {
    return { action: 'paused', reason: state.pause_reason || 'state.paused is true' };
  }

  // 4. 3-Failure Circuit Breaker
  if ((state.consecutive_failures || 0) >= 3) {
    await ghFetch(env, '/issues', {
      method: 'POST',
      body: JSON.stringify({
        title: 'Autopilot Circuit Breaker Tripped (3 Consecutive Failures)',
        labels: ['needs-human-plan'],
        body: 'Autopilot failed 3 times in a row and has been paused by the Cloudflare Watchdog. Inspect `RUN_LOG.md` and `wip/opencode-checkpoint`, then reply `/plan <instructions>` to resume.'
      })
    });
    return { action: 'circuit-breaker', reason: 'Opened needs-human-plan issue after 3 failures' };
  }

  // 5. Enforce cooldown (5m normal, 30m rate-limit)
  const cooldownMs = Date.parse(state.cooldown_until || '1970-01-01T00:00:00Z');
  if (Date.now() < cooldownMs) {
    const minsLeft = Math.ceil((cooldownMs - Date.now()) / 60000);
    return { action: 'cooldown', reason: `Cooling down (${minsLeft}m remaining)` };
  }

  // 6. Trigger next Autopilot run
  await ghFetch(env, '/actions/workflows/opencode-autopilot.yml/dispatches', {
    method: 'POST',
    body: JSON.stringify({ ref: 'main' })
  });

  return { action: 'triggered', reason: 'Dispatched opencode-autopilot.yml on main' };
}

export default {
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(
      checkAndTrigger(env)
        .then((r) => console.log('Watchdog result:', JSON.stringify(r)))
        .catch((err) => console.error('Watchdog error:', err.message))
    );
  },

  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/status') {
      try {
        const file = await ghFetch(env, '/contents/.autopilot/state.json?ref=main');
        const state = JSON.parse(atob(file.content.replace(/\n/g, '')));
        return new Response(JSON.stringify(state, null, 2), {
          headers: { 'Content-Type': 'application/json' }
        });
      } catch (err) {
        return new Response(JSON.stringify({ error: err.message }), { status: 500 });
      }
    }
    return new Response('WonderBook Autopilot Watchdog active. Visit /status for state.', { status: 200 });
  }
};
