/**
 * T10a-2: reader display names and pictures for the header switch pop-up.
 * Plain helpers with no React, shared by the header and the screen.
 */
import { copy, format } from '../i18n';

export const READER_PICTURES = [
  'paw',
  'rocket',
  'fish',
  'butterfly',
  'leaf',
  'planet',
  'bird',
  'bug',
] as const;

export type ReaderPicture = (typeof READER_PICTURES)[number];

const PICTURES = new Set<string>(READER_PICTURES);

export function isReaderPicture(value: unknown): value is ReaderPicture {
  return typeof value === 'string' && PICTURES.has(value);
}

type NamedReader = { name?: string };

/** The saved nickname, or "Reader 1" to "Reader 4" by place in the list. */
export function readerName(reader: NamedReader, index: number): string {
  const name = typeof reader.name === 'string' ? reader.name.trim() : '';
  return name || format(copy.readers.defaultName, { number: index + 1 });
}

/**
 * One different picture per reader. A saved valid picture stays first, so an
 * empty, unknown or repeated picture gets the first picture still free.
 */
export function readerPictures(
  readers: readonly { avatar?: string }[],
): ReaderPicture[] {
  const pictures: (ReaderPicture | null)[] = readers.map(() => null);
  const used = new Set<ReaderPicture>();

  readers.forEach((reader, index) => {
    if (!isReaderPicture(reader.avatar) || used.has(reader.avatar)) return;
    used.add(reader.avatar);
    pictures[index] = reader.avatar;
  });

  let next = 0;
  readers.forEach((_reader, index) => {
    if (pictures[index]) return;
    while (next < READER_PICTURES.length && used.has(READER_PICTURES[next])) {
      next += 1;
    }
    const picture =
      READER_PICTURES[next] ?? READER_PICTURES[index % READER_PICTURES.length];
    used.add(picture);
    pictures[index] = picture;
    next += 1;
  });

  return pictures as ReaderPicture[];
}
