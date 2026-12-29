/**
 * Bundled Sound Lab data (T7b, T-SOUND2a).
 *
 * `sounds.json` holds sound clips, photos and facts, and `attribution.json`
 * lists every sound clip and photo credit. Both live under
 * `public/media/sounds/` and load once per app run. Each row is checked before
 * use, so one bad entry is skipped instead of breaking the tab.
 *
 * Old animal rows use `animal` + `habitat`. Other rows may use `name` + `shelf`
 * (`body`, `earth` or `machines`), plus an optional `story` id and `alike`
 * sound ids. Every checked card has one `name`, one `group` and one `kind`.
 */
const SOUNDS_URL = `${import.meta.env.BASE_URL || './'}media/sounds/sounds.json`;
const SOUND_CREDITS_URL = `${import.meta.env.BASE_URL || './'}media/sounds/attribution.json`;

export const SOUND_HABITATS = [
  'Ocean',
  'Jungle',
  'Savanna',
  'Woodland',
] as const;

export const SOUND_SHELVES = ['body', 'earth', 'machines'] as const;

export type SoundHabitat = (typeof SOUND_HABITATS)[number];
export type SoundShelf = (typeof SOUND_SHELVES)[number];
export type SoundGroup = SoundHabitat | SoundShelf;
export type SoundKind = 'animal' | SoundShelf;

/** Every Sound Lab group in display order: habitats first, then shelves. */
export const SOUND_GROUPS: readonly SoundGroup[] = [
  ...SOUND_HABITATS,
  ...SOUND_SHELVES,
];

export type SoundCard = {
  id: string;
  name: string;
  group: SoundGroup;
  kind: SoundKind;
  photo: string;
  photoAlt: string;
  photoFocus?: string;
  audio: string;
  durationSec: number;
  fact: string;
  story?: string;
  alike?: string[];
};

export type SoundCredit = {
  key: string;
  id: string;
  kind: 'audio' | 'photo';
  title: string;
  author: string;
  license: string;
  source: string;
};

const AUDIO_PATH_RE = /^media\/sounds\/[a-z0-9-]+\.ogg$/;
const PHOTO_PATH_RE =
  /^media\/(?:sounds\/[a-z0-9-]+|articles\/[a-z0-9-]+)\.webp$/;
const CREDIT_FILE_RE =
  /^public\/media\/(?:sounds\/[a-z0-9-]+\.ogg|sounds\/[a-z0-9-]+\.webp|articles\/[a-z0-9-]+\.webp)$/;
const ID_RE = /^[a-z0-9-]+$/;
const FOCUS_RE = /^(\d{1,3})% (\d{1,3})%$/;

function isFocusPoint(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const match = FOCUS_RE.exec(value);
  if (!match) return false;
  return Number(match[1]) <= 100 && Number(match[2]) <= 100;
}

function isCleanText(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.trim().length > 0 &&
    !value.includes('\u2014')
  );
}

function toSoundCard(raw: unknown): SoundCard | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;
  const { animal, name, habitat, shelf, photo, photoAlt, audio, durationSec, fact } =
    record;

  // A row must pick exactly one of each pair, or it is skipped.
  const hasAnimal = animal !== undefined;
  const hasName = name !== undefined;
  if (hasAnimal === hasName) return null;
  const hasHabitat = habitat !== undefined;
  const hasShelf = shelf !== undefined;
  if (hasHabitat === hasShelf) return null;

  const cardName = hasName ? name : animal;
  if (!isCleanText(record.id) || !ID_RE.test(record.id)) {
    return null;
  }
  if (!isCleanText(cardName) || !isCleanText(photoAlt) || !isCleanText(fact)) {
    return null;
  }

  let group: SoundGroup;
  let kind: SoundKind;
  if (hasShelf) {
    if (
      typeof shelf !== 'string' ||
      !SOUND_SHELVES.includes(shelf as SoundShelf)
    ) {
      return null;
    }
    group = shelf as SoundShelf;
    kind = group;
  } else {
    if (
      typeof habitat !== 'string' ||
      !SOUND_HABITATS.includes(habitat as SoundHabitat)
    ) {
      return null;
    }
    group = habitat as SoundHabitat;
    kind = 'animal';
  }

  if (!isCleanText(photo) || !PHOTO_PATH_RE.test(photo)) return null;
  if (!isCleanText(audio) || !AUDIO_PATH_RE.test(audio)) return null;
  if (
    typeof durationSec !== 'number' ||
    !Number.isFinite(durationSec) ||
    durationSec <= 0
  ) {
    return null;
  }

  let photoFocus: string | undefined;
  if (record.photoFocus !== undefined) {
    if (!isFocusPoint(record.photoFocus)) return null;
    photoFocus = record.photoFocus;
  }

  let story: string | undefined;
  if (record.story !== undefined) {
    if (!isCleanText(record.story) || !ID_RE.test(record.story)) return null;
    story = record.story;
  }

  let alike: string[] | undefined;
  if (record.alike !== undefined) {
    if (!Array.isArray(record.alike)) return null;
    const cleaned: string[] = [];
    for (const item of record.alike) {
      if (!isCleanText(item) || !ID_RE.test(item)) return null;
      if (!cleaned.includes(item)) cleaned.push(item);
    }
    alike = cleaned;
  }

  return {
    id: record.id,
    name: cardName,
    group,
    kind,
    photo,
    photoAlt,
    ...(photoFocus !== undefined ? { photoFocus } : {}),
    audio,
    durationSec,
    fact,
    ...(story !== undefined ? { story } : {}),
    ...(alike !== undefined ? { alike } : {}),
  };
}

function toSoundCredit(raw: unknown): SoundCredit | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;
  const { id, kind, file, title, author, license, source } = record;
  if (!isCleanText(id) || !ID_RE.test(id)) return null;
  if (kind !== 'audio' && kind !== 'photo') return null;
  if (typeof file !== 'string' || !CREDIT_FILE_RE.test(file)) return null;
  if (
    !isCleanText(title) ||
    !isCleanText(author) ||
    !isCleanText(license) ||
    !isCleanText(source)
  ) {
    return null;
  }
  return {
    key: `${id}-${kind}`,
    id,
    kind,
    title,
    author,
    license,
    source,
  };
}

let soundsPromise: Promise<SoundCard[]> | null = null;
let soundCreditsPromise: Promise<SoundCredit[]> | null = null;

/** Load and cache the Sound Lab library once per app run. */
export function loadSounds(): Promise<SoundCard[]> {
  if (!soundsPromise) {
    soundsPromise = fetch(SOUNDS_URL)
      .then((response) => {
        if (!response.ok) throw new Error(`Sounds ${response.status}`);
        return response.json() as Promise<unknown>;
      })
      .then((raw) => {
        const rows =
          raw && typeof raw === 'object' && !Array.isArray(raw)
            ? (raw as { sounds?: unknown }).sounds
            : null;
        if (!Array.isArray(rows)) throw new Error('Sounds format');
        const seen = new Set<string>();
        const cards: SoundCard[] = [];
        for (const row of rows) {
          const card = toSoundCard(row);
          if (!card || seen.has(card.id)) continue;
          seen.add(card.id);
          cards.push(card);
        }
        if (cards.length === 0) throw new Error('Sounds empty');
        return cards;
      })
      .catch((error: unknown) => {
        soundsPromise = null;
        throw error;
      });
  }
  return soundsPromise;
}

/** Load and cache the bundled Sound Lab media credits once per app run. */
export function loadSoundCredits(): Promise<SoundCredit[]> {
  if (!soundCreditsPromise) {
    soundCreditsPromise = fetch(SOUND_CREDITS_URL)
      .then((response) => {
        if (!response.ok) throw new Error(`Sound credits ${response.status}`);
        return response.json() as Promise<unknown>;
      })
      .then((raw) => {
        if (!Array.isArray(raw)) throw new Error('Sound credits format');
        const seen = new Set<string>();
        const credits: SoundCredit[] = [];
        for (const row of raw) {
          const credit = toSoundCredit(row);
          if (!credit || seen.has(credit.key)) continue;
          seen.add(credit.key);
          credits.push(credit);
        }
        if (credits.length === 0) throw new Error('Sound credits empty');
        return credits;
      })
      .catch((error: unknown) => {
        soundCreditsPromise = null;
        throw error;
      });
  }
  return soundCreditsPromise;
}

/** Resolve a validated bundled sound or photo path against the app base. */
export function soundMediaSrc(path: string): string {
  return `${import.meta.env.BASE_URL || './'}${path.replace(/^\/+/, '')}`;
}
