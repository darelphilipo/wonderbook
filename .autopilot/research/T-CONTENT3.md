# Research Brief: T-CONTENT3 Cross-shelf story links

## Top Real-World Pain Points
- 27 of 60 stories only link (`related_ids`) to stories on their own shelf, so Keep exploring trails from them rarely jump to a new shelf.
- Cross-shelf jumps (an asteroid that ended the dinosaurs, a knight's armor next to Triceratops) are the "wait, those connect?" moments kids remember.

## Concrete UX Tweaks (Fits 15m Scope)
- In each story below, replace its weakest same-shelf `related_ids` entry with one cross-shelf story. Keep 3 or 4 links per story.
- Candidates are listed by shared topic tags (best first). They are only a start: pick the one a kid would understand in one sentence (same body part, same idea, same place, same record). Skip a weak tag match like a water animal next to an aqueduct and choose by meaning instead.
- emperor-penguin (animals): europa-ocean (space; ocean, ice-and-cold) or saturn-rings (space; ice-and-cold) or neptune-diamond-rain (space; ice-and-cold)
- axolotl (animals): roman-aqueducts (history; water-life) or spinosaurus (dinosaurs; water-life)
- mantis-shrimp (animals): petra (history; colors) or samurai-armor (history; colors) or easter-island-moai (history; ocean)
- platypus (animals): roman-aqueducts (history; water-life) or stegosaurus (dinosaurs; strange-bodies) or spinosaurus (dinosaurs; water-life)
- mimic-octopus (animals): petra (history; colors) or samurai-armor (history; colors) or easter-island-moai (history; ocean)
- saturn-rings (space): emperor-penguin (animals; ice-and-cold) or great-wall (history; record-breakers) or ancient-olympics (history; record-breakers)
- mars-rovers (space): viking-longships (history; explorers) or wright-flyer (history; explorers)
- jupiter-red-spot (space): brachiosaurus (dinosaurs; giants) or spinosaurus (dinosaurs; giants) or giant-squid (animals; giants)
- neptune-diamond-rain (space): emperor-penguin (animals; ice-and-cold) or woolly-mammoth (dinosaurs; ice-and-cold) or saber-toothed-cat (dinosaurs; ice-and-cold)
- astronaut-life (space): wright-flyer (history; inventions, explorers) or viking-longships (history; explorers)
- black-holes (space): giant-squid (animals; giants, deep-mysteries) or chicxulub-asteroid (dinosaurs; deep-mysteries, stars) or pyramids-of-giza (history; deep-mysteries)
- voyager-1 (space): great-wall (history; record-breakers) or ancient-olympics (history; record-breakers) or brachiosaurus (dinosaurs; record-breakers)
- james-webb-telescope (space): chicxulub-asteroid (dinosaurs; stars) or wright-flyer (history; inventions)
- great-wall (history): saturn-rings (space; record-breakers) or voyager-1 (space; record-breakers) or brachiosaurus (dinosaurs; record-breakers)
- pyramids-of-giza (history): black-holes (space; deep-mysteries) or honeybee-dance (animals; builders) or giant-squid (animals; deep-mysteries)
- petra (history): mantis-shrimp (animals; colors) or mimic-octopus (animals; colors) or jumping-spider (animals; colors)
- roman-aqueducts (history): axolotl (animals; water-life) or platypus (animals; water-life) or spinosaurus (dinosaurs; water-life)
- machu-picchu (history): honeybee-dance (animals; builders) or olympus-mons (space; volcanoes-and-mountains) or international-space-station (space; builders)
- terracotta-army (history): honeybee-dance (animals; builders) or international-space-station (space; builders)
- easter-island-moai (history): giant-squid (animals; ocean, deep-mysteries) or emperor-penguin (animals; ocean) or great-white-shark (animals; ocean)
- knights-and-castles (history): triceratops (dinosaurs; armor) or stegosaurus (dinosaurs; armor) or honeybee-dance (animals; builders)
- tyrannosaurus-rex (dinosaurs): great-white-shark (animals; hunters) or jumping-spider (animals; hunters) or jupiter-red-spot (space; giants)
- triceratops (dinosaurs): samurai-armor (history; armor) or knights-and-castles (history; armor) or pangolin (animals; armor)
- stegosaurus (dinosaurs): pangolin (animals; armor, strange-bodies) or platypus (animals; strange-bodies) or samurai-armor (history; armor)
- spinosaurus (dinosaurs): great-white-shark (animals; hunters) or axolotl (animals; water-life) or platypus (animals; water-life)
- microraptor (dinosaurs): jumping-spider (animals; tiny-wonders) or honeybee-dance (animals; tiny-wonders) or firefly-glow (animals; tiny-wonders)
- therizinosaurus (dinosaurs): platypus (animals; strange-bodies) or pangolin (animals; strange-bodies)

## Out of Scope (Defer)
- No new graph file, no new app code, no changes to the recommendation weights.
- No new tags, and no edits to story text.
