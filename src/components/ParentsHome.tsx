import { Suspense, lazy, useMemo, useRef, useState } from 'react';
import {
  BookOpenText,
  LockKey,
  ShieldCheck,
  Star,
  TextAa,
  Trash,
  Users,
} from '@phosphor-icons/react';
import { readerName } from '../content/readers';
import type { ReaderSummary } from '../content/readerSummary';
import { SUPPORT_CARD_STORIES } from '../content/store';
import { copy, format } from '../i18n';
import { canRateApp, openPlayPage } from '../platform/rateApp';
import { readingLogLastDays } from '../storage/readingLog';
import {
  READING_LEVELS,
  type ReadingLevel,
  type TextSize,
} from '../storage/preferences';
import { hasPin } from '../storage/gate';
import { markRateAsked, wasRateAsked } from '../storage/rateAsked';
import type { ScreenTimeLimit } from '../storage/screenTime';
import { MAX_PROFILES, type Profile } from '../storage/profiles';
import { ErrorBoundary } from './ErrorBoundary';
import { ParentPinPanel } from './ParentPinPanel';
import { ParentsNotices } from './ParentsNotices';
import { ParentsResetPanel } from './ParentsResetPanel';
import { ParentsRow, ParentsRowPage } from './ParentsRows';
import { ParentsTextPanel } from './ParentsTextPanel';
import { RateCard } from './RateCard';
import { ReadingLogPanel } from './ReadingLogPanel';
import { ReadingWeekChart } from './ReadingWeekChart';
import { ScreenTimePanel } from './ScreenTimePanel';
import { SupportCard } from './SupportCard';

// T-FIX50: the story source list stays out of the main JS file until a
// grown-up unlocks Parents' Corner.
const loadCreditsPanel = () =>
  import('./CreditsPanel').then((module) => ({
    default: module.CreditsPanel,
  }));
const CreditsPanel = lazy(loadCreditsPanel);

// T5b-3a-3: Read Aloud voice settings stay out of the main JS bundle.
const loadVoicePanel = () =>
  import('./VoicePanel').then((module) => ({
    default: module.VoicePanel,
  }));
const VoicePanel = lazy(loadVoicePanel);

// T10a-3: sibling readers live behind the gate in their own small chunk.
const loadReadersPanel = () =>
  import('./ReadersPanel').then((module) => ({
    default: module.ReadersPanel,
  }));
const ReadersPanel = lazy(loadReadersPanel);

/** Loads all grown-up panels together so the unlocked page never jumps. */
export function preloadParentsPanels(): Promise<void> {
  return Promise.all([
    loadCreditsPanel(),
    loadVoicePanel(),
    loadReadersPanel(),
  ]).then(
    () => undefined,
    () => undefined,
  );
}

export type PreferencePatch = {
  readingLevel?: ReadingLevel;
  textSize?: TextSize;
  readMyselfOnly?: boolean;
};

type ParentsRowId = 'readers' | 'text' | 'pin' | 'log' | 'privacy' | 'reset';

export type ParentsHomeProps = {
  readingLevel: ReadingLevel;
  textSize: TextSize;
  soundMuted: boolean;
  readMyselfOnly: boolean;
  screenLimit: ScreenTimeLimit;
  usedSeconds: number;
  profiles: Profile[];
  activeId: string;
  onPreferencesChange: (patch: PreferencePatch) => void;
  onSoundMutedChange: (muted: boolean) => void;
  onScreenLimitChange: (limit: ScreenTimeLimit) => void;
  onLocalReset: () => void;
  onProfilesChange: () => void;
};

type UnlockedProps = ParentsHomeProps & {
  /** Loaded before the page opens, so no card pushes the page down later. */
  summary: ReaderSummary | null;
};

/** Unlocked Parents' Corner settings, rows and their shared row pages. */
export function ParentsHome({
  readingLevel,
  textSize,
  soundMuted,
  readMyselfOnly,
  screenLimit,
  usedSeconds,
  profiles,
  activeId,
  onPreferencesChange,
  onSoundMutedChange,
  onScreenLimitChange,
  onLocalReset,
  onProfilesChange,
  summary,
}: UnlockedProps) {
  const [openRow, setOpenRow] = useState<ParentsRowId | null>(null);
  const [pinSet, setPinSet] = useState(() => hasPin());
  // One request at a time: a visit with the rating card has no support card,
  // not even after the rating card is answered.
  const [asksRating] = useState(
    () =>
      canRateApp() &&
      !wasRateAsked() &&
      summary !== null &&
      summary.stories >= SUPPORT_CARD_STORIES,
  );
  const [rateAnswered, setRateAnswered] = useState(false);
  const introRef = useRef<HTMLParagraphElement | null>(null);

  const activeIndex = profiles.findIndex((reader) => reader.id === activeId);
  const activeProfile = activeIndex >= 0 ? profiles[activeIndex] : undefined;
  const activeReader = activeProfile
    ? readerName(activeProfile, activeIndex)
    : '';
  const manyReaders = profiles.length >= 2 && activeIndex >= 0;
  const weekDays = useMemo(() => readingLogLastDays(7), []);

  const textLine = format(copy.parents.rowTextLine, {
    size: copy.setup.textSizes[textSize],
    sound: copy.setup.sounds[soundMuted ? 'off' : 'on'].toLowerCase(),
    readAloud: readMyselfOnly
      ? copy.parents.readMyselfOnly
      : copy.parents.readAloudOn,
  });
  const readersLine = format(copy.parents.rowReadersLine, {
    count: profiles.length,
    max: MAX_PROFILES,
  });
  const closeRow = () => setOpenRow(null);

  return (
    <>
      <p
        className="overlay__subtitle"
        id="parents-subtitle"
        ref={introRef}
        tabIndex={-1}
      >
        {copy.parents.welcomeTitle}
      </p>
      <p className="overlay__body">{copy.parents.settingsBody}</p>

      {asksRating && !rateAnswered && summary && (
        <RateCard
          nickname={activeProfile?.name ?? ''}
          stories={summary.stories}
          onAnswer={() => {
            markRateAsked();
            setRateAnswered(true);
            // The tapped button is gone, so focus stays on this page.
            introRef.current?.focus({ preventScroll: true });
          }}
        />
      )}

      <ReadingWeekChart
        days={weekDays}
        title={copy.parents.weekMinutesTitle}
      />

      <div className="parents-top">
        {manyReaders && (
          <p className="parents-prefs__reader" data-parents-settings-for>
            {format(copy.readers.settingsFor, { name: activeReader })}
          </p>
        )}
        <fieldset
          className="setup__levels parents-levels"
          data-parents-levels
        >
          <legend className="setup__legend">
            {copy.parents.readingLevelLabel}
          </legend>
          <div className="parents-switch">
            {READING_LEVELS.map((level) => {
              const levelCopy = copy.setup.levels[level];
              const isSelected = readingLevel === level;

              return (
                <label
                  key={level}
                  className="setup__level parents-switch__option"
                  data-level={level}
                  data-selected={isSelected}
                >
                  <input
                    className="setup__radio"
                    type="radio"
                    name="parents-reading-level"
                    value={level}
                    checked={isSelected}
                    onChange={() =>
                      onPreferencesChange({ readingLevel: level })
                    }
                  />
                  <span className="setup__level-text">
                    <span className="setup__level-head">
                      <span className="setup__level-name">
                        {levelCopy.label}
                      </span>
                      <span className="setup__level-age">
                        {levelCopy.age}
                      </span>
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <ScreenTimePanel
          screenLimit={screenLimit}
          usedSeconds={usedSeconds}
          onScreenLimitChange={onScreenLimitChange}
        />
      </div>

      <div className="parents-rows" data-parents-rows>
        <ParentsRow
          id="readers"
          icon={<Users weight="bold" />}
          label={copy.parents.rowReaders}
          detail={readersLine}
          onOpen={() => setOpenRow('readers')}
        />
        <ParentsRow
          id="text"
          icon={<TextAa weight="bold" />}
          label={copy.parents.rowText}
          detail={textLine}
          onOpen={() => setOpenRow('text')}
        />
        <ParentsRow
          id="pin"
          icon={<LockKey weight="bold" />}
          label={copy.parents.rowPin}
          detail={pinSet ? copy.parents.rowPinSet : copy.parents.rowPinNotSet}
          onOpen={() => setOpenRow('pin')}
        />
        <ParentsRow
          id="log"
          icon={<BookOpenText weight="bold" />}
          label={copy.parents.rowLog}
          detail={copy.parents.rowLogLine}
          onOpen={() => setOpenRow('log')}
        />
        {canRateApp() && (
          <ParentsRow
            id="rate"
            icon={<Star weight="bold" />}
            label={copy.parents.rowRate}
            detail={copy.parents.rowRateLine}
            dataAttrs={{
              'data-parents-rate': '',
              'data-parents-rate-button': '',
            }}
            onOpen={openPlayPage}
          />
        )}
        {!asksRating && (
          <SupportCard
            nickname={activeProfile?.name ?? ''}
            summary={summary}
          />
        )}
        <ParentsRow
          id="privacy"
          icon={<ShieldCheck weight="bold" />}
          label={copy.parents.rowPrivacy}
          detail={copy.parents.rowPrivacyLine}
          onOpen={() => setOpenRow('privacy')}
        />
        <ParentsRow
          id="reset"
          icon={<Trash weight="bold" />}
          label={copy.parents.resetTitle}
          detail={copy.parents.resetRowLine}
          tone="danger"
          onOpen={() => setOpenRow('reset')}
        />
      </div>

      {openRow === 'readers' && (
        <ParentsRowPage
          title={copy.readers.sectionTitle}
          onClose={closeRow}
        >
          <ErrorBoundary variant="part">
            <Suspense fallback={null}>
              <ReadersPanel
                profiles={profiles}
                activeId={activeId}
                readingLevel={readingLevel}
                onProfilesChange={onProfilesChange}
              />
            </Suspense>
          </ErrorBoundary>
        </ParentsRowPage>
      )}
      {openRow === 'text' && (
        <ParentsRowPage title={copy.parents.rowText} onClose={closeRow}>
          <ParentsTextPanel
            textSize={textSize}
            soundMuted={soundMuted}
            readMyselfOnly={readMyselfOnly}
            onPreferencesChange={onPreferencesChange}
            onSoundMutedChange={onSoundMutedChange}
            voicePanel={
              <ErrorBoundary variant="part">
                <Suspense fallback={null}>
                  <VoicePanel readingLevel={readingLevel} />
                </Suspense>
              </ErrorBoundary>
            }
          />
        </ParentsRowPage>
      )}
      {openRow === 'pin' && (
        <ParentsRowPage title={copy.parents.pinTitle} onClose={closeRow}>
          <ParentPinPanel onPinChange={setPinSet} />
        </ParentsRowPage>
      )}
      {openRow === 'log' && (
        <ParentsRowPage title={copy.parents.rowLog} onClose={closeRow}>
          <ReadingLogPanel readerName={manyReaders ? activeReader : undefined} />
        </ParentsRowPage>
      )}
      {openRow === 'privacy' && (
        <ParentsRowPage title={copy.parents.rowPrivacy} onClose={closeRow}>
          <ErrorBoundary variant="part">
            <ParentsNotices />
          </ErrorBoundary>
          <ErrorBoundary variant="part">
            <Suspense fallback={null}>
              <CreditsPanel />
            </Suspense>
          </ErrorBoundary>
        </ParentsRowPage>
      )}
      {openRow === 'reset' && (
        <ParentsRowPage title={copy.parents.resetTitle} onClose={closeRow}>
          <ParentsResetPanel
            manyReaders={manyReaders}
            onLocalReset={onLocalReset}
          />
        </ParentsRowPage>
      )}
    </>
  );
}
