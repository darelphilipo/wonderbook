import {
  Anchor,
  ArrowRight,
  Binoculars,
  BookOpen,
  Books,
  CalendarCheck,
  CalendarDots,
  CastleTurret,
  Compass,
  Crown,
  Fish,
  Flag,
  Footprints,
  Gear,
  Globe,
  GraduationCap,
  Heartbeat,
  Leaf,
  Lightbulb,
  Lighthouse,
  Mountains,
  NotePencil,
  PaintBrush,
  PawPrint,
  Rocket,
  SealCheck,
  ShootingStar,
  Sparkle,
  Star,
  StarFour,
  Sun,
  Trophy,
  Waves,
  type Icon as BadgeIcon,
} from '@phosphor-icons/react';
import {
  BADGE_RULES,
  badgeWords,
  type BadgeId,
  type ProgressReport,
} from '../content/progress';
import { shelfColorStyle } from '../content/shelves';
import { copy, format } from '../i18n';
import type { CategoryFilter } from './ExploreSearch';

/** T-LEVEL1d: where a not-yet badge takes the kid when tapped. */
export type TrophyTarget =
  | { tab: 'explore'; shelf: CategoryFilter }
  | { tab: 'notebook' };

/** Shelf badges open their shelf, drawing/card badges open Notebook, and
 * reading badges open Explore on All. */
function badgeTarget(id: BadgeId): TrophyTarget {
  const rule = BADGE_RULES.find((item) => item.id === id);
  if (rule?.metric === 'drawings' || rule?.metric === 'cards') {
    return { tab: 'notebook' };
  }
  if (rule?.metric === 'shelf' && rule.shelf) {
    return { tab: 'explore', shelf: rule.shelf };
  }
  return { tab: 'explore', shelf: 'all' };
}

/** One jewel medallion icon for each local badge, keyed by badge id. */
const BADGE_ICONS = {
  'first-story': BookOpen,
  'stories-5': Books,
  'stories-10': Compass,
  'stories-25': Sparkle,
  'stories-50': Trophy,
  'stories-100': Crown,
  'stories-150': Mountains,
  'stories-200': Flag,
  'stories-250': Binoculars,
  'animals-expert': PawPrint,
  'space-expert': Rocket,
  'history-expert': CastleTurret,
  'dinosaurs-expert': Footprints,
  'body-expert': Heartbeat,
  'earth-expert': Leaf,
  'machines-expert': Gear,
  'world-expert': Globe,
  'first-star': Star,
  'stars-10': ShootingStar,
  'stars-25': StarFour,
  'stars-50': Lightbulb,
  'stars-100': GraduationCap,
  'deep-diver': Anchor,
  'longer-10': Fish,
  'longer-25': Waves,
  'longer-50': Lighthouse,
  'first-drawing': PaintBrush,
  'first-card': NotePencil,
  'days-3': Sun,
  'days-7': CalendarDots,
  'days-14': CalendarCheck,
} as const satisfies Record<BadgeId, unknown>;

/** A new shelf or a growing badge (`stories-300`) with no icon of its own. */
function badgeIcon(id: string): BadgeIcon {
  return (BADGE_ICONS as Partial<Record<string, BadgeIcon>>)[id] ?? SealCheck;
}

type BadgeKind = 'shelf' | 'reading' | 'quiz' | 'notebook' | 'day';

/** Which jewel color an earned badge gets (T-KID2). */
function badgeKind(id: BadgeId): BadgeKind {
  const rule = BADGE_RULES.find((item) => item.id === id);
  if (!rule) return 'reading';
  if (rule.metric === 'shelf') return 'shelf';
  if (rule.metric === 'stars') return 'quiz';
  if (rule.metric === 'drawings' || rule.metric === 'cards') return 'notebook';
  if (rule.metric === 'days') return 'day';
  return 'reading';
}

/** Shelf Expert badges borrow their shelf jewel color. */
function badgeShelf(id: BadgeId): string | null {
  const rule = BADGE_RULES.find((item) => item.id === id);
  return rule?.metric === 'shelf' && rule.shelf ? rule.shelf : null;
}

const BADGE_ORDER = new Map<string, number>(
  BADGE_RULES.map((rule, index) => [rule.id, index]),
);

/**
 * T-KID2: earned badges first, newest first. The rest show the closest to
 * done first so a kid sees the easiest next win at the top and on the left.
 */
function sortBadgesForDisplay(badges: ProgressReport['badges']) {
  return [...badges].sort((a, b) => {
    if (a.earned !== b.earned) return a.earned ? -1 : 1;
    if (a.earned && b.earned) {
      const dateA = a.earnedDate ?? '';
      const dateB = b.earnedDate ?? '';
      if (dateA !== dateB) return dateB.localeCompare(dateA);
    } else if (a.remaining !== b.remaining) {
      return a.remaining - b.remaining;
    }
    return (
      (BADGE_ORDER.get(a.id) ?? Number.MAX_SAFE_INTEGER) -
      (BADGE_ORDER.get(b.id) ?? Number.MAX_SAFE_INTEGER)
    );
  });
}

/** Turn a stored `YYYY-MM-DD` badge date into a short kid-readable date. */
function friendlyDate(dateKey: string | null): string {
  if (!dateKey) return '';
  const parts = dateKey.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!parts) return dateKey;
  const date = new Date(
    Number(parts[1]),
    Number(parts[2]) - 1,
    Number(parts[3]),
  );
  if (Number.isNaN(date.getTime())) return dateKey;
  try {
    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return dateKey;
  }
}

/**
 * T-PREP5a: the badge grid moved out of MyTrophies.
 * Plain props in; a not-yet badge calls onOpenTarget with where to go.
 */
export function TrophyBadges({
  badges,
  earnedCount,
  nextBadge,
  onOpenTarget,
}: {
  badges: ProgressReport['badges'];
  earnedCount: number;
  nextBadge: ProgressReport['nextBadge'];
  onOpenTarget: (target: TrophyTarget) => void;
}) {
  const sorted = sortBadgesForDisplay(badges);
  return (
    <section
      className="trophies__badges"
      aria-labelledby="trophies-badges-title"
    >
      <div className="trophies__badges-head">
        <h3 className="trophies__section-title" id="trophies-badges-title">
          {copy.trophies.badgesTitle}
        </h3>
        <p className="trophies__count" data-trophy-earned-count>
          {format(copy.trophies.earnedCount, {
            earned: earnedCount,
            total: sorted.length,
          })}
        </p>
      </div>

      {nextBadge && (
        <p className="trophies__next" data-trophy-next>
          {nextBadge.message}
        </p>
      )}

      <ul className="trophies__grid">
        {sorted.map((badge) => {
          const Icon = badgeIcon(badge.id);
          const kind = badgeKind(badge.id);
          const shelf = badgeShelf(badge.id);
          const earnedDate = friendlyDate(badge.earnedDate);
          const unitCopy = badgeWords(badge.id);
          const unit =
            badge.remaining === 1 ? unitCopy.unitOne : unitCopy.unitMany;
          const target = badge.earned ? null : badgeTarget(badge.id);
          const badgeContent = (
            <>
              <span
                className="wb-medallion trophies__medallion"
                data-trophy-medallion={badge.id}
                aria-hidden="true"
              >
                <Icon weight="fill" focusable="false" />
              </span>
              <h4 className="trophies__badge-title">{badge.title}</h4>
              {badge.earned ? (
                <p
                  className="trophies__badge-note"
                  data-trophy-earned-date={badge.id}
                >
                  {earnedDate
                    ? format(copy.trophies.earnedOn, { date: earnedDate })
                    : copy.trophies.earned}
                </p>
              ) : (
                <p className="trophies__badge-left" data-trophy-left={badge.id}>
                  {format(copy.progress.moreToGo, {
                    count: badge.remaining,
                    unit,
                  })}
                </p>
              )}
            </>
          );
          return (
            <li
              key={badge.id}
              className="trophies__badge-cell"
              data-trophy-badge={badge.id}
              data-earned={badge.earned}
              data-badge-group={kind}
              style={shelf ? shelfColorStyle(shelf) : undefined}
            >
              {target ? (
                <button
                  type="button"
                  className="trophies__badge trophies__badge--target"
                  data-trophy-open={badge.id}
                  onClick={() => onOpenTarget(target)}
                >
                  {badgeContent}
                  <span
                    className="trophies__badge-go"
                    data-trophy-arrow
                    aria-hidden="true"
                  >
                    <ArrowRight weight="bold" focusable="false" />
                  </span>
                </button>
              ) : (
                <div className="trophies__badge">{badgeContent}</div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
