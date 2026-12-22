import { useCallback, useEffect, useRef, useState } from 'react';
import { Sparkle, X } from '@phosphor-icons/react';
import {
  loadProgress,
  loadWelcomeSeenDay,
  saveWelcomeSeenDay,
  welcomeForDay,
} from '../content/progress';
import { copy, format } from '../i18n';
import { hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';
import { localDateKey } from '../storage/readingLog';

type WelcomeCardProps = {
  /** Hidden while the kid types a search; stays open for when they clear it. */
  hidden: boolean;
  /** Bumped when a story closes so the count and Next line stay fresh. */
  refreshKey: number;
};

/**
 * T-ARCH7: the once-a-day Welcome back card, moved out of ExploreShelf with
 * its state and refresh logic. Same copy, markup, data hooks and behavior.
 */
export function WelcomeCard({ hidden, refreshKey }: WelcomeCardProps) {
  // T-PROG4a: once-a-day welcome note, dismissed with one tap, never a nag.
  const [welcome, setWelcome] = useState<{
    stories: number;
    nextMessage: string | null;
  } | null>(null);
  const welcomeOpenRef = useRef(false);
  useEffect(() => {
    welcomeOpenRef.current = welcome !== null;
  }, [welcome]);

  // T-FIX46: keep the Welcome back numbers fresh while the card is showing.
  const refreshWelcome = useCallback(() => {
    void loadProgress()
      .then((report) => {
        setWelcome((current) =>
          current
            ? {
                stories: report.stats.stories.total,
                nextMessage: report.nextBadge?.message ?? null,
              }
            : current,
        );
      })
      .catch(() => {
        // A calm extra; a storage hiccup never interrupts Explore.
      });
  }, []);

  const lastRefreshKeyRef = useRef(refreshKey);
  useEffect(() => {
    if (refreshKey === lastRefreshKeyRef.current) return;
    lastRefreshKeyRef.current = refreshKey;
    if (welcomeOpenRef.current) refreshWelcome();
  }, [refreshKey, refreshWelcome]);

  useEffect(() => {
    const today = localDateKey();
    const decision = welcomeForDay(loadWelcomeSeenDay(), today);
    if (decision === 'seen') return;
    saveWelcomeSeenDay(today);
    if (decision !== 'show') return;
    let cancelled = false;
    void loadProgress()
      .then((report) => {
        if (cancelled || report.stats.stories.total <= 0) return;
        setWelcome({
          stories: report.stats.stories.total,
          nextMessage: report.nextBadge?.message ?? null,
        });
      })
      .catch(() => {
        // A calm extra; a storage hiccup never interrupts Explore.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!welcome || hidden) return null;

  return (
    <aside
      className="shelf-welcome"
      data-shelf-welcome
      aria-labelledby="shelf-welcome-title"
    >
      <span
        className="shelf-welcome__mark wb-medallion wb-medallion--brass"
        aria-hidden="true"
      >
        <Sparkle weight="duotone" focusable="false" />
      </span>
      <div className="shelf-welcome__body">
        <p className="shelf-welcome__title" id="shelf-welcome-title">
          {copy.explore.welcome.title}
        </p>
        <p className="shelf-welcome__line" data-welcome-stories>
          {welcome.stories === 1
            ? copy.explore.welcome.storyRead
            : format(copy.explore.welcome.storiesRead, {
                count: welcome.stories,
              })}
        </p>
        {welcome.nextMessage && (
          <p className="shelf-welcome__next" data-welcome-next>
            {welcome.nextMessage}
          </p>
        )}
      </div>
      <button
        type="button"
        className="wb-btn wb-btn--ghost shelf-welcome__dismiss"
        data-welcome-dismiss
        aria-label={copy.app.closeOverlay}
        onClick={() => {
          playSound('tap');
          void hapticTap();
          setWelcome(null);
        }}
      >
        <X weight="bold" aria-hidden="true" focusable="false" />
      </button>
    </aside>
  );
}
