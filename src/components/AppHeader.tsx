import {
  BookOpen,
  LockKey,
  Medal,
  SpeakerHigh,
  SpeakerSlash,
} from '@phosphor-icons/react';
import type { BarRepaint } from '../hooks/useBarRepaint';
import type { Profile } from '../storage/profiles';
import {
  readerName,
  readerPictures,
} from '../content/readers';
import { copy, format } from '../i18n';
import { ReaderPictureMark } from './ReaderSwitcher';

/**
 * Slim 64px Storybook header: 44px brand medallion, the Medal level button,
 * the sound switch and the tucked-away Parents' Corner lock. With 2 or more
 * readers the brass book becomes this reader's picture button (T10a-2).
 */
export function AppHeader({
  levelNumber,
  soundMuted,
  barRepaint,
  profiles,
  activeReaderId,
  onOpenReaders,
  onOpenTrophies,
  onToggleSound,
  onOpenParents,
}: {
  levelNumber: number;
  soundMuted: boolean;
  barRepaint: BarRepaint;
  profiles: Profile[];
  activeReaderId: string;
  onOpenReaders: () => void;
  onOpenTrophies: () => void;
  onToggleSound: () => void;
  onOpenParents: () => void;
}) {
  const readerIndex = profiles.findIndex((kid) => kid.id === activeReaderId);
  const showReaders = profiles.length >= 2 && readerIndex >= 0;
  const reader =
    showReaders
      ? {
          name: readerName(profiles[readerIndex], readerIndex),
          picture: readerPictures(profiles)[readerIndex],
        }
      : null;

  return (
    <header className="topbar" data-repaint={barRepaint}>
      <div className="wordmark">
        {reader ? (
          <button
            type="button"
            className="wordmark__reader"
            data-reader-switch
            data-reader-picture={reader.picture}
            aria-label={format(copy.readers.change, { name: reader.name })}
            aria-haspopup="dialog"
            onClick={onOpenReaders}
          >
            <span
              className={`wordmark__mark wb-medallion reader-picture--${reader.picture}`}
              aria-hidden="true"
            >
              <ReaderPictureMark picture={reader.picture} />
            </span>
          </button>
        ) : (
          <span
            className="wordmark__mark wb-medallion wb-medallion--brass"
            aria-hidden="true"
          >
            <BookOpen weight="duotone" focusable="false" />
          </span>
        )}
        <span className="wordmark__text">
          <span className="wordmark__name">{copy.app.name}</span>
        </span>
      </div>

      <div className="topbar__actions">
        <button
          type="button"
          className="trophies-trigger wb-btn"
          data-trophies-trigger
          data-level={levelNumber}
          aria-haspopup="dialog"
          aria-label={format(copy.levels.card.levelLabel, {
            level: levelNumber,
          })}
          onClick={onOpenTrophies}
        >
          <Medal
            weight="fill"
            data-icon="medal"
            aria-hidden="true"
            focusable="false"
          />
          <span
            className="trophies-trigger__count"
            aria-hidden="true"
            data-header-level
          >
            {levelNumber}
          </span>
        </button>

        <button
          type="button"
          className="sound-toggle wb-btn wb-btn--ghost"
          data-sound-toggle
          data-sound-state={soundMuted ? 'muted' : 'on'}
          aria-pressed={!soundMuted}
          aria-label={copy.sound.label}
          onClick={onToggleSound}
        >
          {soundMuted ? (
            <SpeakerSlash
              weight="duotone"
              aria-hidden="true"
              focusable="false"
            />
          ) : (
            <SpeakerHigh
              weight="duotone"
              aria-hidden="true"
              focusable="false"
            />
          )}
        </button>

        <button
          type="button"
          className="parents-trigger wb-btn wb-btn--ghost"
          data-parents-trigger
          aria-haspopup="dialog"
          aria-label={copy.parents.open}
          onClick={onOpenParents}
        >
          <LockKey weight="duotone" aria-hidden="true" focusable="false" />
        </button>
      </div>
    </header>
  );
}
