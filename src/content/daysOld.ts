/**
 * T17: pure local-calendar date math for the "How Many Days Old Am I?" activity.
 * Counting uses UTC-constructed calendar dates from the local year/month/day so
 * daylight saving changes and leap years can never shift a count by one.
 */

export type BirthDate = {
  year: number;
  month: number;
  day: number;
};

export type DaysOldInfo =
  | { status: 'future' }
  | {
      status: 'ok';
      daysOld: number;
      nextBirthdayIn: number;
      isBirthdayToday: boolean;
      fact: string;
    };

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year: number, month: number): number {
  if (month === 2) return isLeapYear(year) ? 29 : 28;
  if ([4, 6, 9, 11].includes(month)) return 30;
  return 31;
}

/** Whole calendar days between two local calendar dates (positive if end is later). */
export function daysBetween(start: BirthDate, end: BirthDate): number {
  const startUtc = Date.UTC(start.year, start.month - 1, start.day);
  const endUtc = Date.UTC(end.year, end.month - 1, end.day);
  return Math.round((endUtc - startUtc) / 86_400_000);
}

function compareDates(a: BirthDate, b: BirthDate): number {
  if (a.year !== b.year) return a.year - b.year;
  if (a.month !== b.month) return a.month - b.month;
  return a.day - b.day;
}

function localDateParts(date: Date): BirthDate {
  return {
    year: date.getFullYear(),
    month: date.getMonth() + 1,
    day: date.getDate(),
  };
}

/** Birthday date observed in a given year. Feb 29 is observed on Mar 1 in common years. */
export function birthdayInYear(birth: BirthDate, year: number): BirthDate {
  if (birth.month === 2 && birth.day === 29 && !isLeapYear(year)) {
    return { year, month: 3, day: 1 };
  }
  return { year, month: birth.month, day: birth.day };
}

/**
 * All kid-safe science and history facts. Each calendar month/day picks one
 * deterministically, so the same birthday always shows the same fact.
 */
export const DAY_FACTS: readonly string[] = [
  'The Sun is a star, just like the stars you see at night.',
  "A blue whale's heart is about as big as a small car.",
  'Octopuses have three hearts and blue blood.',
  'Honeybees can dance to tell other bees where flowers are.',
  'The Moon is about 384,400 kilometers away from Earth.',
  "Saturn's wide rings are made of ice and rock.",
  "A giraffe's tongue is about 50 centimeters long.",
  'Penguins are birds, but they cannot fly in the air.',
  'The Pacific Ocean is the largest ocean on Earth.',
  'Mount Everest is the tallest mountain above sea level.',
  'Lightning is a giant spark of electricity in the sky.',
  'A rainbow appears when sunlight shines through tiny water drops.',
  'Plants make their own food using sunlight.',
  'Trees can move water from their roots up to their leaves.',
  'Your brain sends tiny signals around your body to help you move.',
  'Your heart beats about 100,000 times in one day.',
  'Your bones are strong, but they are light enough to move easily.',
  'Your skin is the largest organ on your body.',
  'Ancient Egyptians wrote with pictures called hieroglyphs.',
  'The Great Wall of China is thousands of kilometers long.',
  'The first astronauts reached the Moon in 1969.',
  'The Chinese invented paper many hundreds of years ago.',
  'The wheel helped people move things more easily.',
  'Dinosaurs lived on Earth for millions of years before people appeared.',
  'Fossils are old remains or traces of living things inside rock.',
  'A comet is a ball of ice and dust that travels around the Sun.',
  'Jupiter is the largest planet in our solar system.',
  'Mars is called the Red Planet because of its rusty dust.',
  'Venus is the hottest planet in our solar system.',
  'Mercury is the closest planet to the Sun.',
  'Earth is the only planet known to have liquid water on its surface.',
  'Stars look tiny because they are very far away.',
  'Astronauts float in space because they are falling around Earth.',
  'The International Space Station travels around Earth about every 90 minutes.',
  'A shooting star is usually a tiny rock burning up in the air.',
  'The Sun is about 100 times wider than Earth.',
  'Sunlight takes about 8 minutes to reach Earth.',
  'The Moon has no air, so astronauts cannot breathe there without a suit.',
  'A year on Neptune lasts about 165 Earth years.',
  'Some stars are much bigger than the Sun.',
  'Bats find their way in the dark using sound.',
  'Elephants use their trunks to drink, smell, and pick up things.',
  'A cheetah can run faster than 100 kilometers per hour.',
  'Polar bears have black skin under their white fur.',
  'A frog can breathe through its skin.',
  'Butterflies taste with their feet.',
  'A hummingbird can flap its wings very fast.',
  'Dolphins talk to each other with clicks and whistles.',
  'Sea turtles can swim thousands of kilometers across the ocean.',
  'An ant can carry many times its own weight.',
  'Owls can turn their heads far to look behind them.',
  'A kangaroo keeps its baby in a pouch.',
  'Camels store fat in their humps, not water.',
  'Sharks have been on Earth longer than trees.',
  'Coral reefs are built by tiny animals called coral polyps.',
  'A snail can have thousands of tiny teeth on its tongue.',
  'Some birds travel thousands of kilometers to find warm weather.',
  'Spiders have eight legs, while insects have six.',
  'A crocodile cannot stick out its tongue.',
  'The largest animal on Earth is the blue whale.',
  'A sea otter can use rocks to crack open shells.',
  'Bees visit flowers to collect nectar and pollen.',
  'A mushroom is not a plant. It belongs to a group called fungi.',
  'Banana plants are not trees, even though they look tall.',
  'Cacti store water in their stems to survive dry places.',
  'Some seeds can travel on the wind like tiny parachutes.',
  'Bamboo is one of the fastest growing plants in the world.',
  'A strawberry is not a true berry, but a banana is.',
  'Sunflowers turn to follow the Sun while they are young.',
  'Moss often grows in damp, shady places.',
  'The Amazon rainforest is home to millions of kinds of living things.',
  'A volcano opens in the ground and can let out hot rock and gas.',
  "Earthquakes happen when pieces of Earth's crust move suddenly.",
  'Tornadoes are spinning columns of air that touch the ground.',
  'Snowflakes are made of ice crystals.',
  'Hail is made of balls of ice that form inside storm clouds.',
  'Clouds are made of tiny drops of water or tiny pieces of ice.',
  'The ocean covers most of Earth’s surface.',
  'The Dead Sea is so salty that people can float on it easily.',
  'A glacier is a huge river of ice that moves very slowly.',
  'Deserts can be hot during the day and cold at night.',
  'The Nile River in Africa is one of the longest rivers in the world.',
  'Niagara Falls is a famous group of waterfalls in North America.',
  'The Grand Canyon was carved by a river over a very long time.',
  'Sand is made of tiny pieces of rock, shell, and coral.',
  'Wind can shape rocks and sand into arches and dunes.',
  'The ozone layer helps protect life from strong sunlight.',
  "The tides rise and fall mainly because of the Moon's pull.",
  'The North Pole is near the Arctic Ocean.',
  'Antarctica is the coldest continent on Earth.',
  'An iceberg floats because ice is lighter than the water around it.',
  'A stalactite hangs from a cave ceiling, and a stalagmite grows from the floor.',
  'A magnet has two poles, called north and south.',
  'Gravity pulls objects toward each other.',
  'Sound travels through air, water, and solids.',
  'Light bends when it passes from air into water.',
  'Electricity can flow through metal wires.',
  'A thermometer measures temperature.',
  'A telescope helps you see faraway things like stars.',
  'A microscope helps you see things that are too small to see.',
  'The first airplane flight by the Wright brothers was in 1903.',
  'Alexander Graham Bell helped invent the telephone.',
  'Marie Curie studied radioactivity and won two Nobel Prizes.',
  'The printing press helped more people read books.',
  'The compass helped sailors find their way at sea.',
  'The first computers were much bigger than a room.',
  'Books were once copied by hand before printing presses.',
  'The English alphabet has 26 letters.',
  'Sign language uses hands and faces to share words.',
  'Music can be written using notes on a staff.',
  'The days of the week are named after old gods and heavenly bodies.',
  'A leap year has 366 days instead of 365.',
  'February can have 28 or 29 days.',
  'There are 24 hours in one day.',
  'Earth spins once around its axis about every 24 hours.',
  'Earth travels around the Sun once every year.',
  'The seasons change because Earth is tilted as it travels around the Sun.',
  'A shadow forms when something blocks light.',
  'A prism can split white light into many colors.',
  'A mirror reflects light so you can see yourself.',
];

/** Deterministic kid-safe fact keyed by month (1-12) and day. */
export function factForDate(month: number, day: number): string {
  const index = Math.abs(month * 31 + day) % DAY_FACTS.length;
  return DAY_FACTS[index];
}

/** Days old and next-birthday countdown for a birthday, computed in local dates. */
export function birthdayInfo(birth: BirthDate, today: Date = new Date()): DaysOldInfo {
  const todayParts = localDateParts(today);
  if (compareDates(birth, todayParts) > 0) return { status: 'future' };

  const daysOld = daysBetween(birth, todayParts);
  const thisYearBirthday = birthdayInYear(birth, todayParts.year);
  const untilThisYear = daysBetween(todayParts, thisYearBirthday);

  let nextBirthdayIn: number;
  let isBirthdayToday = false;

  if (untilThisYear === 0) {
    isBirthdayToday = true;
    nextBirthdayIn = daysBetween(
      todayParts,
      birthdayInYear(birth, todayParts.year + 1),
    );
  } else if (untilThisYear > 0) {
    nextBirthdayIn = untilThisYear;
  } else {
    nextBirthdayIn = daysBetween(
      todayParts,
      birthdayInYear(birth, todayParts.year + 1),
    );
  }

  return {
    status: 'ok',
    daysOld,
    nextBirthdayIn,
    isBirthdayToday,
    fact: factForDate(birth.month, birth.day),
  };
}
