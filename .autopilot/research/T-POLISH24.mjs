// One-time text fixes for T-POLISH24. Run from the repo root, then delete this file.
// Safe to run twice. It stops, and writes nothing, if a sentence it needs is gone.
import fs from 'node:fs';
const FILE = 'public/packs/starter/articles.json';
const pack = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const list = pack.articles ?? pack;
const story = (id) => list.find((s) => s.id === id);
const missing = [];
const swap = (id, field, from, to) => {
  const s = story(id);
  if (s[field].includes(to)) return;
  if (!s[field].includes(from)) { missing.push(`${id} ${field}: ${from}`); return; }
  s[field] = s[field].replace(from, () => to);
};

// 1. Straight quotes everywhere.
for (const s of list) {
  Object.assign(s, JSON.parse(JSON.stringify(s).replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '\\"')));
}

// 2. Long sentences become two.
swap('cheetah', 'body', 'It can only sprint for a short time, so it must', 'It can only sprint for a short time. So it must');
swap('cheetah', 'body', 'A mother has about 3 or 4 cubs, and she teaches', 'A mother has about 3 or 4 cubs. She teaches');
swap('giant-squid', 'body', 'photos of a live giant squid in its deep home.', 'photos of a live giant squid. It was in its deep home.');
swap('black-holes', 'body', 'heavier than our Sun, and these huge ones sit', 'heavier than our Sun. These huge ones sit');
swap('james-webb-telescope', 'body', '18 gold-coated pieces, and the pieces fold', '18 gold-coated pieces. The pieces fold');
swap('microraptor', 'body', 'on its arms and legs, so it looked', 'on its arms and legs. It looked');
swap('cats', 'body', 'not fixed like human arms, so it can slide', 'not fixed like human arms. So it can slide');
swap('great-wall', 'body', 'The whole wall is 21,196.18 km long, which makes it one', 'The whole wall is more than twenty thousand kilometers long. That makes it one');
swap('great-wall', 'body', 'in the 7th century BC, and later Emperor Qin Shi Huang joined', 'in the 7th century BC. Later, Emperor Qin Shi Huang joined');
swap('great-wall', 'body', 'The Ming dynasty ruled from 1368 AD to 1644 AD. They built', 'The Ming dynasty was a family of rulers. They led China from 1368 to 1644. They built');
swap('great-wall', 'body', 'between 4000 and 5,500 km', 'between 4,000 and 5,500 kilometers');
swap('mars-rovers', 'body', 'Air there is mostly carbon dioxide.', 'Air there is mostly a gas called carbon dioxide.');
swap('mimic-octopus', 'body', 'it hides six arms and holds the other two', 'it hides six arms. It holds the other two');
swap('olympus-mons', 'body', '300,000 sq km, which is about the size of Italy', '300,000 square kilometers. That is about the size of Italy');
swap('olympus-mons', 'body', 'It may still be active, so scientists', 'It may still be active. So scientists');
swap('europa-ocean', 'body', 'with long cracks and lines, but almost no big craters', 'with long cracks and lines. It has almost no big craters');
swap('petra', 'body', 'The stone is pink and red, so people', 'The stone is pink and red. So people');
swap('giant-squid', 'scholarBody', '10 meters for males, measured from', '10 meters for males. That is measured from');
swap('pyramids-of-giza', 'scholarBody', 'on the Nile from Tura, while granite blocks', 'on the Nile from Tura. Granite blocks');
swap('giant-pandas', 'scholarBody', 'in its range because all bamboo', 'in its range. That is because all bamboo');

story('great-wall').facts = story('great-wall').facts.map((f) => f.replace('is 21,196.18 kilometers long in total', 'is more than twenty thousand kilometers long'));

// 3. Hard words explained.
const teach = (id, word, meaning) => {
  const s = story(id);
  const words = Array.isArray(s.word_to_know) ? s.word_to_know : [s.word_to_know];
  if (!words.some((w) => w.word === word)) s.word_to_know = [...words, { word, meaning }];
};
teach('great-wall', 'Dynasty', 'A dynasty is a family of rulers who pass power down to their children.');
teach('ankylosaurus', 'Keratin', 'Keratin is the hard stuff that your fingernails and hair are made of.');

// 4. Quiz choices of about the same length. The right answer keeps its place.
const choices = (id, i, next) => { story(id).quiz[i].choices = next; };
choices('jumping-spider', 1, ['To stay safe if the jump fails', 'To mark the way back home', 'To help it float on the wind']);
choices('jumping-spider', 2, ['Only on warm sandy beaches', 'On all continents but Antarctica', 'Only deep inside dark caves']);
choices('moon-footprints', 1, ['About two and a half hours', 'About two and a half minutes', 'About two and a half days']);
choices('northern-lights', 0, ['Light from the Moon', 'Light from big cities', 'Particles from the Sun']);
choices('ancient-egyptian-mummies', 1, ['To keep a body for the next life', 'To show the body in a museum', 'To scare robbers from a tomb']);
choices('ancient-olympics', 1, ['A round medal made of gold', 'A wreath of olive leaves', 'A shiny cup made of silver']);
choices('therizinosaurus', 1, ['A giant flying bird', 'A turtle-like reptile', 'A very big fish']);
choices('giant-pandas', 1, ['A sharp claw for climbing trees', 'A wrist bone that acts like a thumb', 'A soft pad for walking on snow']);
choices('planet-earth', 2, ['The pull of the Moon', 'The high ozone layer', 'The hot liquid outer core']);
choices('pirates', 0, ['Big chests full of gold coins', 'Useful cargo like food and rope', 'Old maps to buried treasure']);

// 5. Units spelled out in the easy text. Scholar text and the short fact table keep km, m and kg.
const UNITS = { 'km/h': ['kilometer per hour', 'kilometers per hour'], km: ['kilometer', 'kilometers'], cm: ['centimeter', 'centimeters'], mm: ['millimeter', 'millimeters'], m: ['meter', 'meters'], kg: ['kilogram', 'kilograms'], g: ['gram', 'grams'] };
const spell = (text) => text.replace(/((?:^|[^\d.,])?)([\d][\d.,]*|million|billion)\s(km\/h|km|cm|mm|kg|m|g)(?![\w/²³])/g, (_, pre, n, u) => `${pre}${n} ${UNITS[u][n === '1' ? 0 : 1]}`);
for (const s of list) {
  for (const f of ['hook', 'body', 'size_it_up', 'weird_but_true', 'mystery']) if (s[f]) s[f] = spell(s[f]);
  s.facts = s.facts.map(spell);
  for (const q of [...(s.quiz ?? []), ...(s.guess ? [s.guess] : [])]) {
    for (const f of ['prompt', 'question', 'because', 'answer']) if (typeof q[f] === 'string') q[f] = spell(q[f]);
    q.choices = q.choices.map(spell);
  }
}

// 6. One spelling of honeybee in its own story.
const bee = story('honeybee-dance');
Object.assign(bee, JSON.parse(JSON.stringify(bee).replace(/\bhoney bee/g, 'honeybee').replace(/\bHoney bee/g, 'Honeybee')));

if (missing.length) {
  console.error('STOP, nothing written. These sentences changed:\n' + missing.join('\n'));
  process.exit(1);
}
fs.writeFileSync(FILE, JSON.stringify(pack, null, 2) + '\n');
console.log('Text fixes written.');
