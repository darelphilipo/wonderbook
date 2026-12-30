import { useMemo, useState } from 'react';
import {
  Bird,
  Bug,
  Butterfly,
  Check,
  Fish,
  Leaf,
  PawPrint,
  Planet,
  Rocket,
} from '@phosphor-icons/react';
import { readerName, readerPictures, type ReaderPicture } from '../content/readers';
import { calculateLevel, cleanLevel, levelPercent, xpFromRecords } from '../content/levels';
import { copy } from '../i18n';
import { hapticTap } from '../platform/haptics';
import { stop as stopReadAloud } from '../platform/readAloud';
import { playSound } from '../platform/sound';
import { stopSoundLab } from '../platform/soundLab';
import { getSharedItem, savedKeyFor } from '../storage/localStore';
import { chooseProfile, type Profile } from '../storage/profiles';
import { Modal } from './Modal';
import { RingPhoto } from './RingPhoto';

export const REOPEN_TROPHIES_KEY = 'wonderbook.reopen-trophies.v1';

const READER_ICONS = {
  paw: PawPrint,
  rocket: Rocket,
  fish: Fish,
  butterfly: Butterfly,
  leaf: Leaf,
  planet: Planet,
  bird: Bird,
  bug: Bug,
} as const satisfies Record<ReaderPicture, unknown>;

/** One shared duotone icon for a reader picture id. */
export function ReaderPictureMark({ picture }: { picture: ReaderPicture }) {
  const Icon = READER_ICONS[picture];
  return <Icon weight="duotone" aria-hidden="true" focusable="false" />;
}

function readIds(raw: unknown): unknown[] {
  if (Array.isArray(raw)) return raw;
  if (raw && typeof raw === 'object') {
    const stars = (raw as { stars?: unknown }).stars;
    if (Array.isArray(stars)) return stars;
  }
  return [];
}

function savedJson(key: string, readerId: string): unknown {
  try {
    return JSON.parse(getSharedItem(savedKeyFor(key, readerId)) ?? 'null');
  } catch {
    return null;
  }
}

/** The reader's level ring, read from their own saved progress without writing. */
function readerLevelPercent(readerId: string): number {
  const records = {
    readIds: readIds(savedJson('wonderbook.read.v1', readerId)),
    starIds: readIds(savedJson('wonderbook.stars.v1', readerId)),
    scholarReadIds: readIds(savedJson('wonderbook.scholar.v1', readerId)),
  };
  const savedLevel = savedJson('wonderbook.level.v1', readerId);
  const highest =
    savedLevel && typeof savedLevel === 'object' && !Array.isArray(savedLevel)
      ? cleanLevel((savedLevel as { highest?: unknown }).highest)
      : 1;
  return levelPercent(calculateLevel(xpFromRecords(records), highest, records));
}

/**
 * T10a-2: "Who is reading?" opens from the header picture when a device has
 * 2 or more readers. Kids only switch here; Add, Edit and Delete live behind
 * the parent gate. Switching reloads the page so no screen, timer or late save
 * can leak from one reader to the next.
 */
export function ReaderSwitcher({
  profiles,
  activeId,
  onClose,
  reopenTrophies = false,
}: {
  profiles: Profile[];
  activeId: string;
  onClose: () => void;
  reopenTrophies?: boolean;
}) {
  const pictures = readerPictures(profiles);
  const [failed, setFailed] = useState(false);
  const ringDone = useMemo(
    () =>
      new Map(
        profiles.map((reader) => [reader.id, readerLevelPercent(reader.id) / 100]),
      ),
    [profiles],
  );

  const switchTo = (id: string) => {
    playSound('tap');
    void hapticTap();
    if (id === activeId) {
      onClose();
      return;
    }
    setFailed(false);
    stopReadAloud();
    stopSoundLab();
    if (!chooseProfile(id)) {
      setFailed(true);
      return;
    }
    if (reopenTrophies) {
      try {
        window.sessionStorage.setItem(REOPEN_TROPHIES_KEY, '1');
      } catch {
        // Reopening My Trophies is a comfort, never a reason to block a switch.
      }
    }
    window.location.reload();
  };

  return (
    <Modal
      variant="dialog"
      labelledBy="reader-switcher-title"
      onClose={onClose}
      panelClassName="readers-panel"
    >
      <div className="readers" data-reader-switcher>
        <h2 className="overlay__title" id="reader-switcher-title">
          {copy.readers.title}
        </h2>
        <div className="readers__grid">
          {profiles.map((reader, index) => {
            const picture = pictures[index];
            const name = readerName(reader, index);
            const isCurrent = reader.id === activeId;
            return (
              <button
                key={reader.id}
                type="button"
                className="reader-tile"
                data-reader-tile={reader.id}
                data-reader-picture={picture}
                data-reader-current={isCurrent ? 'true' : 'false'}
                aria-pressed={isCurrent}
                onClick={() => switchTo(reader.id)}
              >
                <RingPhoto
                  size={72}
                  done={ringDone.get(reader.id) ?? 0}
                  animate
                  className="reader-tile__ring"
                >
                  <span
                    className={`reader-tile__picture reader-picture--${picture}`}
                    aria-hidden="true"
                  >
                    <ReaderPictureMark picture={picture} />
                  </span>
                </RingPhoto>
                <span className="reader-tile__name">{name}</span>
                {isCurrent && (
                  <span className="reader-tile__now">
                    <Check
                      weight="bold"
                      aria-hidden="true"
                      focusable="false"
                    />
                    <span>{copy.readers.readingNow}</span>
                  </span>
                )}
              </button>
            );
          })}
        </div>
        {failed && (
          <p className="readers__error" role="alert" data-reader-error>
            {copy.readers.switchFailed}
          </p>
        )}
      </div>
    </Modal>
  );
}
