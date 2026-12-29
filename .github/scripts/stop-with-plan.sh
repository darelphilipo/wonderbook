#!/usr/bin/env bash
# After three unfinished runs in a row, write PLAN_REQUEST.md and open the
# needs-human-plan issue. The run timer waits while that issue is open, and a
# /plan reply starts the runs again (see opencode-bot.yml).
set -euo pipefail
RUN_NUMBER="$1"
STRIKES=$(node -p "require('./.autopilot/state.json').consecutive_failures || 0")
[ "$STRIKES" -ge 3 ] || exit 0

TASK=$(grep -m1 -oE '^- \[ \] \*\*[A-Za-z0-9-]+' TASKS.md | sed 's/.*\*\*//' || true)
TASK="${TASK:-UNKNOWN}"
{
  echo "# Work saved by run #${RUN_NUMBER} on wip/opencode-checkpoint"
  git log -1 --format='%s' wip/opencode-checkpoint
  echo
  git diff --stat wip/opencode-checkpoint~1 wip/opencode-checkpoint | tail -n 40
  echo
  echo "Handoff notes in that work:"
  git show wip/opencode-checkpoint:TASKS.md | grep -F '**Handoff:**' | cut -c1-1500 || echo "none"
} > /tmp/saved-work.txt

node scripts/bundle-plan-context.mjs "$TASK" \
  "Three runs in a row (the last was #${RUN_NUMBER}) could not finish ${TASK}. Say what to do next: finish the saved work, split the task, or change it." \
  .autopilot/LAST_RUN_DIGEST.md /tmp/saved-work.txt
git add PLAN_REQUEST.md
git commit -m "chore(plan): three unfinished runs, PLAN_REQUEST.md for ${TASK} (#${RUN_NUMBER})"
bash .github/scripts/ci-push.sh || true

gh label create "needs-human-plan" --color "D93F0B" --description "Autopilot paused awaiting Gemini plan" 2>/dev/null || true
gh issue create \
  --title "Autopilot Paused: ${TASK} was not finished in 3 runs (Run #${RUN_NUMBER})" \
  --label "needs-human-plan" \
  --body "Three runs in a row could not finish ${TASK}, so the runs stopped. Their work is safe on \`wip/opencode-checkpoint\`.

1. \`PLAN_REQUEST.md\` on \`main\` holds the task, the last error and the saved work. Give it to Claude or Gemini.
2. Reply here with \`/plan <the plan>\`.

The next run follows the plan and goes on with the saved work."
