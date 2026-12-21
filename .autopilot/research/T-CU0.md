# Research Brief: Content Update 1 (four new shelves)

## Top Real-World Pain Points
- Family reviews of DK, Smithsonian, Britannica and Usborne kids encyclopedias name four big topics WonderBook has no shelf for: the human body, how things work and accidental inventions, extreme Earth and weather with rocks and gems, and kids around the world.
- These match the four `planned_expansion_packs` in `content/manifest.json`, so this update refreshes those packs instead of inventing new ones.
- Reviewers praise breadth over depth (many topics, short and clear), "what we still don't know" framing (our Still a mystery! block), and puzzles, size charts and "Why?" questions (our quiz, Size it up and question hooks).
- Ancient history is loved most as "what life was like for a kid then", and the same angle works for kids around the world today.

## Concrete UX Tweaks (Fits 15m Scope)
- Every new story opens with a "Why?" or "How?" style question hook.
- Every story with a real size, speed or number fills `size_it_up` with a kid-sized comparison.
- Every story has a Still a mystery! block when the sources name an open question; never invent one.
- Kids Around the World stories and new History stories include one part headed like `If you were a kid in Japan` or `If you were a kid in Rome`, using only sourced facts.
- Topic lists per pack (refresh `sample_topics` and `target_count` in the manifest from these; all titles are topics, not facts):
  - **human-body-brain (30):** Your Brain, How Memory Works, Why We Sleep and Dream, Your Beating Heart, Blood, Bones and the Skeleton, Muscles, Skin, Eyes and Color, Ears and Balance, Smell, Taste and the Tongue, Teeth, How Food Is Digested, Gut Microbes, Germs and the Immune System, Sneezes, Hiccups, Why We Yawn, Reflexes, Fingerprints, DNA, Hair and Nails, Lungs and Breathing, Laughing, Goosebumps, Growing Taller, Left or Right Handed, Body Water, Your Voice.
  - **earth-wild-weather (30):** Volcanoes, Earthquakes, Tsunamis, Tornadoes, Lightning, Hurricanes, Hailstones, Rainbows, Northern Lights, Glaciers, Ice Caves, Geysers, Caves and Stalactites, Coral Reefs, Mariana Trench, Inside the Earth, Sahara Desert, Amazon Rainforest, Crystals, Diamonds, Floating Rock (Pumice), Meteorites, Grand Canyon, Mount Everest, Antarctica, Galapagos Islands, Zombie-Ant Fungi, Quicksand, Rogue Waves, Salt Flats.
  - **mega-machines (30):** How Planes Fly, Rockets, Submarines, Suspension Bridges, Maglev Trains, How GPS Works, Robots, Wind Turbines, 3D Printers, Elevators, Tunnels Under the Sea, Bicycles; accidental inventions: X-rays, Penicillin, Microwave Oven, Sticky Notes, Silly Putty, Slinky, Velcro (from burrs); kid inventors: Popsicle (Frank Epperson), Braille (Louis Braille), Earmuffs (Chester Greenwood), Trampoline (George Nissen), with their ages only from the sources; everyday wonders: Light Bulbs, Batteries, Fridges, Zippers, Printing Press, Telescopes, Clocks.
  - **world-wonders-countries (40), shown as Kids Around the World:** a kid's life in Japan, Brazil, Egypt, India, Iceland, Australia, Peru, Kenya, Mexico, China, Canada, Norway, Mongolia, Morocco, Indonesia, Italy, Nigeria, Greenland, New Zealand, Vietnam, South Korea, Ghana, Argentina, Finland, Nepal, Philippines, Ethiopia, Chile, Turkey, Ireland; themes: Homes Around the World, School Lunches Around the World, Games Kids Play, How Kids Get to School, Saying Hello in Many Languages, Festivals of Light, Money Around the World, Breakfasts Around the World, Pets Around the World, Kids' Day Celebrations.

## Out of Scope (Defer)
- No reproduction, puberty, illness close-ups, surgery or medical advice in Human Body stories.
- No religion ranked or explained as true or false, no politics, no wars, and no stereotypes in Kids Around the World.
- No AI images, no photos of identifiable living people (kids included) as hero photos.
- Whether these packs ship free or as T12 expansion packs is the owner's call, not this task's.
