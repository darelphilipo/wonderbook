#!/usr/bin/env bash
# Saves the commit just made to main, on top of anything pushed meanwhile.
# Never hides a failure: exit 0 means it is on main, exit 3 means another
# change touched the same lines and nothing was pushed (the commit is kept).
# Clashes in the run's own bookkeeping files are settled by keeping this commit.
set -u
BOOKKEEPING='^(\.autopilot/state\.json|\.autopilot/LAST_RUN_DIGEST\.md|RUN_LOG\.md)$'
export GIT_EDITOR=true

for TRY in 1 2 3 4; do
  if ! git pull --rebase --autostash origin main; then
    while [ -d "$(git rev-parse --git-path rebase-merge)" ]; do
      CLASH=$(git diff --name-only --diff-filter=U)
      if [ -z "$CLASH" ] || echo "$CLASH" | grep -Evq "$BOOKKEEPING"; then
        echo "::error::Could not save: another change touched the same lines in: $(echo $CLASH)"
        git rebase --abort
        exit 3
      fi
      echo "$CLASH" | while read -r FILE; do git checkout --theirs -- "$FILE" && git add -- "$FILE"; done
      git rebase --continue || true
    done
  fi
  if git push origin HEAD:main; then exit 0; fi
  echo "Push $TRY did not go through, trying again."
  sleep $((TRY * ${CI_PUSH_WAIT:-5}))
done
echo "::error::Could not push to main after 4 tries."
exit 1
