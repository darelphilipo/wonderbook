#!/usr/bin/env bash
# The last lock of a review run, right before it is pushed: the commit may hold
# only the report and the pipeline's own notes. Anything else and nothing is saved.
#   review-allowed.sh <review id> <commit the run started from>
set -euo pipefail
OK="^(\.autopilot/review/$1\.md|\.autopilot/(state\.json|LAST_RUN_DIGEST\.md|DONE_ARCHIVE\.md)|RUN_LOG\.md|TASKS\.md)$"
OTHER=$(git diff --no-ext-diff --no-renames --name-only "$2" HEAD | grep -Ev "$OK" || true)
if [ -n "$OTHER" ]; then
  echo "::error::A review run tried to change other files, so nothing was saved: $(echo $OTHER)"
  exit 1
fi
echo "Only the report and the run notes are saved."
