# Lessons: Picks, Loops and Search

Read this before you change picks, anything random, loops over many items, or search. It is part of `AGENTS.md`.

- Random picks and loops: test anything random over many picks with a seeded random (no early repeats, every shelf reached), not only `() => 0`, and with more picks than any history cap, since a counter taken from a capped list stops moving. Loops over pixels, queues or lists mark visited items, keep a hard bound, and get tests just inside and just outside any tolerance, with a time limit. An order that takes turns between shelves is tested with shelves of very different sizes (15 and 40 stories), since plain turns leave the biggest shelf alone at the end.
- Search and matching: test what must not show up as well as what must (`whale` never finds a story that only says `whole`), on both reading levels, with the full list of results and not only the first one. When a shelf name is also a word in a story title (`earth`, Planet Earth), that story comes first, then the shelf.
