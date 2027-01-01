import { useEffect, useState } from 'react';
import { copy, format } from '../i18n';
import { loadAttribution } from '../content/attribution';
import { STARTER_ARTICLES } from '../content/explore';
import {
  loadSoundCredits,
  loadSounds,
  type SoundCard,
} from '../content/sounds';
import { STORY_TEXT_CREDITS } from '../content/storyCredits';

type PhotoCredit = {
  id: string;
  article: string;
  title: string;
  author: string;
  license: string;
};

type SoundCreditRow = {
  key: string;
  kind: 'audio' | 'photo';
  name: string;
  author: string;
  license: string;
};

function soundCreditName(id: string): string {
  return id
    .split('-')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

/** Story titles keep the credit list quiet; raw Wikimedia file names stay out. */
const STORY_TITLES = new Map(
  STARTER_ARTICLES.map((article) => [article.id, article.title]),
);

function creditStoryTitle(credit: PhotoCredit): string {
  return STORY_TITLES.get(credit.article) ?? credit.article;
}

function toPhotoCredit(raw: unknown): PhotoCredit | null {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;
  if (
    typeof record.title !== 'string' ||
    typeof record.author !== 'string' ||
    typeof record.license !== 'string'
  ) {
    return null;
  }
  const file = typeof record.file === 'string' ? record.file : '';
  const fileId =
    file
      .split('/')
      .pop()
      ?.replace(/\.[^.]+$/, '') ?? '';
  const article =
    typeof record.article === 'string' ? record.article : fileId;
  if (!article) return null;
  return {
    id: fileId || article,
    article,
    title: record.title,
    author: record.author,
    license: record.license,
  };
}

/** Photo and story-text credits accordion for Parents' Corner (T-ARCH3c). */
export function CreditsPanel() {
  const [credits, setCredits] = useState<PhotoCredit[] | null>(null);
  const [creditsError, setCreditsError] = useState(false);
  const [soundCredits, setSoundCredits] = useState<SoundCreditRow[] | null>(
    null,
  );
  const [soundCreditsError, setSoundCreditsError] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const loadCredits = async () => {
      try {
        const rawCredits = await loadAttribution();
        if (!Array.isArray(rawCredits)) throw new Error('Credits format');
        // One bad entry must never hide the valid photo credits around it.
        const parsed = rawCredits
          .map(toPhotoCredit)
          .filter((credit): credit is PhotoCredit => credit !== null);
        if (parsed.length === 0) throw new Error('Credits format');
        if (cancelled) return;
        setCredits(parsed);
      } catch {
        if (!cancelled) setCreditsError(true);
      }
    };

    void loadCredits();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    const loadSoundCreditList = async () => {
      try {
        const [rawCredits, sounds] = await Promise.all([
          loadSoundCredits(),
          loadSounds().catch((): SoundCard[] => []),
        ]);
        const names = new Map(
          sounds.map((sound) => [sound.id, sound.name]),
        );
        const parsed = rawCredits.map((credit) => ({
          key: credit.key,
          kind: credit.kind,
          name: names.get(credit.id) ?? soundCreditName(credit.id),
          author: credit.author,
          license: credit.license,
        }));
        if (cancelled) return;
        setSoundCredits(parsed);
      } catch {
        if (!cancelled) setSoundCreditsError(true);
      }
    };

    void loadSoundCreditList();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <details className="parents-credits" data-parents-credits>
      <summary className="parents-credits__summary" data-parents-credits-summary>
        <span className="parents-credits__summary-text">
          {copy.parents.creditsTitle}
        </span>
        {credits && (
          <span className="parents-credits__summary-count">
            {format(copy.parents.creditsCount, {
              count: credits.length,
            })}
          </span>
        )}
      </summary>

      <div className="parents-credits__panel">
        <section
          className="parents-credits__thanks"
          data-parents-thanks
          aria-labelledby="parents-thanks-heading"
        >
          <h3
            className="parents-credits__story-title"
            id="parents-thanks-heading"
          >
            {copy.parents.thanksTitle}
          </h3>
          <p className="parents-credits__body">{copy.parents.thanksBody}</p>
        </section>
        <p className="parents-credits__body">{copy.parents.creditsBody}</p>
        {credits ? (
          <ul className="parents-credits__list">
            {credits.map((credit) => (
              <li
                key={credit.id}
                className="parents-credits__item"
                data-photo-credit={credit.id}
              >
                <span className="parents-credits__photo">
                  {creditStoryTitle(credit)}
                </span>
                <span className="parents-credits__meta">
                  {format(copy.parents.creditMeta, {
                    author: credit.author,
                    license: credit.license,
                  })}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="parents-credits__body" role="status">
            {creditsError
              ? copy.parents.creditsError
              : copy.parents.creditsLoading}
          </p>
        )}

        {/* Story text stays a plain credit list: no links, no buttons. */}
        <section
          className="parents-credits__story"
          data-parents-story-credits
          aria-labelledby="parents-story-credits-heading"
        >
          <h3
            className="parents-credits__story-title"
            id="parents-story-credits-heading"
          >
            {copy.parents.storyCreditsTitle}
          </h3>
          <p className="parents-credits__body">
            {copy.parents.storyCreditsBody}
          </p>
          <ul className="parents-credits__list">
            {STORY_TEXT_CREDITS.map((entry) => (
              <li
                key={entry.id}
                className="parents-credits__item"
                data-story-credit={entry.id}
              >
                <span className="parents-credits__photo">{entry.title}</span>
                <span className="parents-credits__meta">
                  {format(copy.parents.storyCreditsMeta, {
                    article: entry.source,
                  })}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section
          className="parents-credits__story"
          data-parents-sound-credits
          aria-labelledby="parents-sound-credits-heading"
        >
          <h3
            className="parents-credits__story-title"
            id="parents-sound-credits-heading"
          >
            {copy.parents.soundCreditsTitle}
          </h3>
          <p className="parents-credits__body">
            {copy.parents.soundCreditsBody}
          </p>
          {soundCredits ? (
            <ul className="parents-credits__list">
              {soundCredits.map((credit) => (
                <li
                  key={credit.key}
                  className="parents-credits__item"
                  data-sound-credit={credit.key}
                  data-sound-credit-kind={credit.kind}
                >
                  <span className="parents-credits__photo">
                    {format(
                      credit.kind === 'audio'
                        ? copy.parents.soundCreditsAudio
                        : copy.parents.soundCreditsPhoto,
                      { name: credit.name },
                    )}
                  </span>
                  <span className="parents-credits__meta">
                    {format(copy.parents.creditMeta, {
                      author: credit.author,
                      license: credit.license,
                    })}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="parents-credits__body" role="status">
              {soundCreditsError
                ? copy.parents.soundCreditsError
                : copy.parents.soundCreditsLoading}
            </p>
          )}
        </section>
      </div>
    </details>
  );
}
