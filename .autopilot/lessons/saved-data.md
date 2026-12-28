# Lessons: Saved Data and Readers

Read this before you change saving, loading, deleting, sibling readers or the Android safe copy. It is part of `AGENTS.md`.

- Saved data: loading keeps a missing value missing (no made-up defaults). Counts use only ids of stories that still exist. Deleting or trimming an item (a drawing, a page) first checks what uses it, with a warning or a kept copy. When code right after a storage write or delete reads that data, `await` the write; `void` is only for sounds and haptics. When an action saves twice and the second save fails, undo the first, so a retry never leaves copies. Removing anything saved (a card, a drawing, the PIN) takes two taps. All saved keys are read and written through `src/storage/localStore.ts`, so the Android safe copy never misses one. The safe copy is never emptied because the working copy looks empty, only by a reset or a delete the kid or parent asked for.
- Readers (sibling profiles): code asks `localStore.ts` for the plain key (`wonderbook.read.v1`) and it finds the right reader. Never build a `p2` key by hand. A new saved key belongs to one reader unless it is added to `SHARED_KEYS`, and a new store or id says whose it is. Changing reader always reloads the page. Tests are in `e2e/profiles.spec.ts`.
- Queues that save data: one item that fails is skipped and tried again later, and never blocks the items behind it.
