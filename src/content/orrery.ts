import type { CSSProperties } from 'react';

export type OrreryKind = 'star' | 'planet' | 'dwarf';

export type OrreryPlanet = {
  id: string;
  name: string;
  kind: OrreryKind;
  photo: string;
  photoAlt: string;
  photoAuthor: string;
  photoLicense: string;
  hook: string;
  stats: {
    size: string;
    day: string;
    year: string;
  };
  story: readonly [string, string, string];
  /** Orbit radius as a fraction of half the stage width. Zero keeps the Sun
      in the middle. */
  orbit: number;
  /** Seconds for one full orbit at speed 1. */
  period: number;
  /** Starting angle in radians. */
  phase: number;
  /** Size of the visible planet inside its 56px tap target. */
  visualSize: number;
  /** CSS background that paints the little planet. */
  color: string;
  ring?: boolean;
};

export type OrreryPlanetStyle = CSSProperties & {
  '--planet-size': string;
  '--planet-color': string;
};

/** Spread starting phases so neighbour tap circles stay clear when paused. */
function deg(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

export const ORRERY_PLANETS: readonly OrreryPlanet[] = [
  {
    id: 'sun',
    name: 'Sun',
    kind: 'star',
    photo: 'sun-2.webp',
    photoAlt: 'The Sun glowing yellow with a bright loop of gas rising from its edge.',
    photoAuthor: 'NASA / Michael Kirk',
    photoLicense: 'CC0',
    hook: 'The star that holds our solar system together.',
    stats: {
      size: '109 Earths wide',
      day: 'About 25 Earth days',
      year: 'No year. It is the center.',
    },
    story: [
      'The Sun is a giant ball of hot, glowing gas. It is a star, and it sits at the center of our solar system. Its gravity pulls every planet along its path.',
      'The Sun is so big that about 1 million Earths could fit inside it. It gives our planet light and warmth. Without the Sun, Earth would be dark and frozen.',
      'Never look straight at the Sun. Its light is far too bright for your eyes. At night, you can see the Sun\'s light again in the shine of the Moon.',
    ],
    orbit: 0,
    period: 1,
    phase: 0,
    visualSize: 50,
    color:
      'radial-gradient(circle at 35% 30%, rgb(255, 247, 194), rgb(255, 211, 77) 48%, rgb(240, 140, 0))',
  },
  {
    id: 'mercury',
    name: 'Mercury',
    kind: 'planet',
    photo: 'orrery-mercury.webp',
    photoAlt: 'Mercury, a gray rocky world covered in craters.',
    photoAuthor: 'NASA / Johns Hopkins APL / ASU / Carnegie Institution of Washington',
    photoLicense: 'Public domain',
    hook: 'The smallest planet, racing closest to the Sun.',
    stats: {
      size: '0.38 Earths wide',
      day: '59 Earth days',
      year: '88 Earth days',
    },
    story: [
      'Mercury is the smallest planet and the closest one to the Sun. It is a rocky world covered with craters, like a ball that has been hit by many stones. It has almost no air to keep heat in.',
      'With almost no air, Mercury swings from very hot days to very cold nights. One day on Mercury lasts about 59 Earth days. Its year is much shorter: Mercury zips around the Sun in 88 Earth days.',
      'NASA\'s MESSENGER spacecraft flew past and orbited Mercury. It took close photos and showed us a gray, cratered surface. Mercury has no moons.',
    ],
    orbit: 0.29,
    period: 7,
    phase: deg(16),
    visualSize: 20,
    color:
      'radial-gradient(circle at 35% 30%, rgb(217, 212, 203), rgb(155, 151, 143) 55%, rgb(94, 90, 85))',
  },
  {
    id: 'venus',
    name: 'Venus',
    kind: 'planet',
    photo: 'orrery-venus.webp',
    photoAlt: 'A globe view of Venus made from radar maps of its hidden surface.',
    photoAuthor: 'NASA/JPL',
    photoLicense: 'Public domain',
    hook: 'The hottest planet, wrapped in thick clouds.',
    stats: {
      size: '0.95 Earths wide',
      day: '243 Earth days',
      year: '225 Earth days',
    },
    story: [
      'Venus is about the same size as Earth, but it is very different. Thick clouds of gas wrap around it and trap heat like a blanket. That makes Venus the hottest planet in our solar system.',
      'Venus turns the opposite way from most planets. It spins very slowly, so one day on Venus lasts longer than its whole year. Its clouds are made of acid and help make the sky yellow.',
      'NASA\'s Magellan spacecraft used radar to see through the clouds. It found volcanoes, mountains and flat plains on the surface. Venus is sometimes called Earth\'s twin because they are so close in size.',
    ],
    orbit: 0.36,
    period: 10,
    phase: deg(52),
    visualSize: 26,
    color:
      'radial-gradient(circle at 35% 30%, rgb(255, 233, 166), rgb(217, 164, 65) 55%, rgb(143, 95, 27))',
  },
  {
    id: 'earth',
    name: 'Earth',
    kind: 'planet',
    photo: 'planet-earth.webp',
    photoAlt: 'Earth from space, blue oceans and white clouds like a marble.',
    photoAuthor: 'Harrison Schmitt / Apollo 17',
    photoLicense: 'Public domain',
    hook: 'Our home planet, with blue oceans and life.',
    stats: {
      size: '1 Earth wide',
      day: '24 hours',
      year: '365 Earth days',
    },
    story: [
      'Earth is our home, and it is the only planet known to have living things. From space it looks like a blue and white marble. Blue oceans cover most of its surface, and white clouds drift above them.',
      'Earth spins once every 24 hours, which gives us day and night. It goes around the Sun once every 365 days, which makes one year. Its tilt brings us the seasons.',
      'Earth has one large Moon. The Moon\'s gravity pulls on our oceans and makes the tides. Earth\'s air holds oxygen for us to breathe and helps keep the planet warm.',
    ],
    orbit: 0.43,
    period: 13,
    phase: deg(88),
    visualSize: 26,
    color:
      'radial-gradient(circle at 35% 30%, rgb(127, 208, 255), rgb(37, 99, 235) 55%, rgb(15, 59, 138))',
  },
  {
    id: 'mars',
    name: 'Mars',
    kind: 'planet',
    photo: 'mars-rovers.webp',
    photoAlt: 'NASA\'s Perseverance rover on the red ground of Mars.',
    photoAuthor: 'NASA',
    photoLicense: 'Public domain',
    hook: 'The red planet, home to giant volcanoes.',
    stats: {
      size: '0.53 Earths wide',
      day: '24.6 hours',
      year: '687 Earth days',
    },
    story: [
      'Mars is a cold desert world. Its surface is red because of rusty dust, so people call it the Red Planet. Mars has giant volcanoes and a deep canyon called Valles Marineris.',
      'The tallest volcano on Mars is Olympus Mons. It is about two and a half times as tall as Mount Everest. Mars spins in about 24.6 hours, almost like Earth, but its year is longer: 687 Earth days.',
      'NASA has sent many robots to Mars. Rovers like Perseverance drive over the rocks and take photos. They are looking for signs of ancient water and tiny life from long ago.',
    ],
    orbit: 0.5,
    period: 17,
    phase: deg(124),
    visualSize: 21,
    color:
      'radial-gradient(circle at 35% 30%, rgb(255, 176, 122), rgb(211, 84, 42) 55%, rgb(124, 45, 18))',
  },
  {
    id: 'jupiter',
    name: 'Jupiter',
    kind: 'planet',
    photo: 'jupiter-red-spot.webp',
    photoAlt: 'Jupiter\'s Great Red Spot, a giant storm, seen by Voyager 1.',
    photoAuthor: 'NASA',
    photoLicense: 'Public domain',
    hook: 'The biggest planet, with a storm wider than Earth.',
    stats: {
      size: '11 Earths wide',
      day: '9.9 hours',
      year: '12 Earth years',
    },
    story: [
      'Jupiter is the biggest planet in our solar system. It is a giant ball of gas with no solid ground to stand on. More than 1,000 Earths could fit inside it.',
      'The Great Red Spot is a giant storm on Jupiter. It is wider than Earth and has been watched for hundreds of years. Jupiter spins fast, so one day there lasts only about 10 hours.',
      'Jupiter has many moons. Some are small and rocky, and some may hide oceans under ice, like Europa. Jupiter\'s strong gravity helps keep asteroids and comets on safer paths.',
    ],
    orbit: 0.575,
    period: 23,
    phase: deg(160),
    visualSize: 42,
    color:
      'radial-gradient(circle at 35% 30%, rgb(244, 214, 176), rgb(201, 138, 82) 42%, rgb(160, 105, 60) 62%, rgb(235, 208, 173) 82%, rgb(176, 109, 60))',
  },
  {
    id: 'saturn',
    name: 'Saturn',
    kind: 'planet',
    photo: 'saturn-rings.webp',
    photoAlt: 'Saturn and its bright rings lit by the Sun.',
    photoAuthor: 'NASA / JPL / Space Science Institute',
    photoLicense: 'Public domain',
    hook: 'The ringed giant, made mostly of gas.',
    stats: {
      size: '9 Earths wide',
      day: '10.7 hours',
      year: '29 Earth years',
    },
    story: [
      'Saturn is famous for its bright rings. They are made of ice and rock, from tiny grains to chunks as big as a house. The rings look wide, but they are very thin.',
      'Saturn is a gas giant, the second biggest planet. It spins so fast that it bulges at the middle. One day on Saturn lasts about 10.7 hours, and its year takes about 29 Earth years.',
      'Saturn has more than 100 known moons. Its largest moon is Titan, which has thick air and lakes of liquid methane. NASA\'s Cassini spacecraft studied Saturn and its rings for 13 years.',
    ],
    orbit: 0.655,
    period: 29,
    phase: deg(196),
    visualSize: 36,
    ring: true,
    color:
      'radial-gradient(circle at 35% 30%, rgb(255, 224, 163), rgb(216, 163, 74) 55%, rgb(140, 90, 26))',
  },
  {
    id: 'uranus',
    name: 'Uranus',
    kind: 'planet',
    photo: 'orrery-uranus.webp',
    photoAlt: 'Uranus as a pale blue-green ball seen by Voyager 2.',
    photoAuthor: 'NASA/JPL-Caltech',
    photoLicense: 'Public domain',
    hook: 'The tilted ice giant that rolls on its side.',
    stats: {
      size: '4 Earths wide',
      day: '17 hours',
      year: '84 Earth years',
    },
    story: [
      'Uranus is an ice giant with a pale blue-green color. The color comes from methane gas in its air. Its air is mostly hydrogen and helium, with some methane too.',
      'Uranus is tipped on its side. It rolls around the Sun like a ball on its side, and each pole gets many years of sunlight then many years of darkness. One day lasts about 17 hours and one year lasts 84 Earth years.',
      'Uranus has faint dark rings and many small moons. Only one spacecraft has visited it: NASA\'s Voyager 2 flew past in 1986. It sent back the first close photos of this strange, tilted world.',
    ],
    orbit: 0.725,
    period: 36,
    phase: deg(232),
    visualSize: 28,
    color:
      'radial-gradient(circle at 35% 30%, rgb(201, 247, 245), rgb(103, 215, 218) 55%, rgb(31, 138, 156))',
  },
  {
    id: 'neptune',
    name: 'Neptune',
    kind: 'planet',
    photo: 'neptune-diamond-rain.webp',
    photoAlt: 'Neptune as a pale blue ball with thin white clouds, seen by Voyager 2.',
    photoAuthor: 'NASA / Voyager 2 / PDS / OPUS / Ardenau4',
    photoLicense: 'CC0',
    hook: 'The windy blue world at the edge of the planets.',
    stats: {
      size: '4 Earths wide',
      day: '16 hours',
      year: '165 Earth years',
    },
    story: [
      'Neptune is the farthest planet from the Sun. It is a pale blue ice giant, and its color comes from methane gas in the air. It is a little smaller than Uranus but has more mass.',
      'Neptune has the fastest winds in our solar system. They can blow faster than 2,000 km per hour. One day on Neptune lasts about 16 hours, and one year takes about 165 Earth years.',
      'Neptune has one large moon called Triton. Triton orbits backwards and may be a captured world from the Kuiper Belt. NASA\'s Voyager 2 flew past Neptune in 1989 and is still the only spacecraft to visit it.',
    ],
    orbit: 0.79,
    period: 43,
    phase: deg(268),
    visualSize: 28,
    color:
      'radial-gradient(circle at 35% 30%, rgb(143, 183, 255), rgb(43, 95, 217) 55%, rgb(18, 45, 122))',
  },
  {
    id: 'pluto',
    name: 'Pluto',
    kind: 'dwarf',
    photo: 'orrery-pluto.webp',
    photoAlt: 'Pluto in true color, with bright tan and dark brown icy plains.',
    photoAuthor: 'NASA / Johns Hopkins APL / SwRI / Alex Parker',
    photoLicense: 'Public domain',
    hook: 'A tiny icy world with a giant heart of ice.',
    stats: {
      size: '0.19 Earths wide',
      day: '6.4 Earth days',
      year: '248 Earth years',
    },
    story: [
      'Pluto is a small icy dwarf planet in the Kuiper Belt. It is smaller than Earth\'s Moon and has five known moons. The biggest moon is Charon, which is about half as wide as Pluto.',
      'Pluto takes 248 Earth years to go around the Sun. It spins once every 6.4 Earth days. Its surface is very cold, with frozen nitrogen, methane and water ice.',
      'NASA\'s New Horizons spacecraft flew past Pluto in 2015. It showed us a huge heart-shaped plain of ice and tall mountains of water ice. Before that flyby, no one knew what Pluto looked like up close.',
    ],
    orbit: 0.85,
    period: 50,
    phase: deg(304),
    visualSize: 15,
    color:
      'radial-gradient(circle at 35% 30%, rgb(241, 220, 195), rgb(184, 145, 109) 55%, rgb(107, 79, 58))',
  },
  {
    id: 'eris',
    name: 'Eris',
    kind: 'dwarf',
    photo: 'orrery-eris.webp',
    photoAlt: 'Eris and its moon Dysnomia as bright dots in dark space.',
    photoAuthor: 'Michael Brown',
    photoLicense: 'Public domain',
    hook: 'A faraway dwarf planet that changed how we think about planets.',
    stats: {
      size: '0.18 Earths wide',
      day: '15.8 Earth days',
      year: '558 Earth years',
    },
    story: [
      'Eris is a dwarf planet far beyond Neptune. It is about the same size as Pluto and has one known moon, Dysnomia. Eris is one of the most distant objects we can see in our solar system.',
      'Eris takes about 558 Earth years to go around the Sun. It spins once every 15.8 Earth days. Sunlight there is very dim and weak.',
      'Astronomers found Eris in 2005. The discovery made scientists rethink what counts as a planet, and Pluto was later reclassified as a dwarf planet. No spacecraft has visited Eris yet.',
    ],
    orbit: 0.91,
    period: 58,
    phase: deg(340),
    visualSize: 13,
    color:
      'radial-gradient(circle at 35% 30%, rgb(255, 255, 255), rgb(207, 211, 220) 55%, rgb(138, 143, 153))',
  },
];

export const ORRERY_SPEEDS = [1, 2, 3] as const;
export type OrrerySpeed = (typeof ORRERY_SPEEDS)[number];

export function planetById(id: string): OrreryPlanet | undefined {
  return ORRERY_PLANETS.find((planet) => planet.id === id);
}

export function planetStyle(planet: OrreryPlanet): OrreryPlanetStyle {
  return {
    '--planet-size': `${planet.visualSize}px`,
    '--planet-color': planet.color,
  };
}

/** Current orbit angle in radians for a planet after elapsed orbit-seconds. */
export function orbitAngle(planet: OrreryPlanet, elapsedSeconds: number): number {
  if (planet.orbit === 0 || planet.period <= 0) return 0;
  return planet.phase + (elapsedSeconds / planet.period) * Math.PI * 2;
}

/** Planet center offset in pixels from the center of a square stage. */
export function orbitPosition(
  planet: OrreryPlanet,
  elapsedSeconds: number,
  stageSize: number,
): { x: number; y: number } {
  if (planet.orbit === 0) return { x: 0, y: 0 };
  const angle = orbitAngle(planet, elapsedSeconds);
  const radius = (stageSize / 2) * planet.orbit;
  return {
    x: Math.cos(angle) * radius,
    y: Math.sin(angle) * radius,
  };
}

/**
 * The planet a finger meant: the one whose center is nearest the tap. Tap
 * circles near the Sun overlap, so the top button alone would often be the
 * neighbour. Returns undefined when nothing is within `reach` pixels.
 */
export function nearestPlanet(
  centers: readonly { id: string; x: number; y: number }[],
  tapX: number,
  tapY: number,
  reach: number,
): string | undefined {
  let best: string | undefined;
  let bestDistance = reach;
  for (const center of centers) {
    const distance = Math.hypot(center.x - tapX, center.y - tapY);
    if (distance <= bestDistance) {
      best = center.id;
      bestDistance = distance;
    }
  }
  return best;
}
