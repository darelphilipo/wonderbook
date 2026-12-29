/**
 * T-NEW13a: the story's bottom tool bar (Listen and Text) that sits above the
 * phone tab bar and stays put while a story scrolls.
 * T-NEW13b: on phones it also holds Card and Longer (or Shorter), so each job
 * has one button there. Wider screens keep the in-story buttons until T-NEW16.
 */
import { BookOpenText, Cards, CheckCircle } from '@phosphor-icons/react';
import { useBarTint } from '../hooks/barTint';
import { copy } from '../i18n';
import type { ReadAloudStatus } from '../platform/readAloud';
import { ReadAloudButton } from './ReadAloudButton';
import { ReaderSizeControl } from './ReaderSizeControl';

type StoryBarProps = {
  articleId: string;
  canReadAloud: boolean;
  speechStatus: ReadAloudStatus;
  soundMuted: boolean;
  onToggleReadAloud: () => void;
  scaleIndex: number;
  onScaleChange: (next: number) => void;
  isPhone: boolean;
  factCardSaved: boolean;
  onMakeFactCard: () => void;
  canShowLonger: boolean;
  showingShorter: boolean;
  onTryScholar: () => void;
  onTryShorter: () => void;
};

export function StoryBar({
  articleId,
  canReadAloud,
  speechStatus,
  soundMuted,
  onToggleReadAloud,
  scaleIndex,
  onScaleChange,
  isPhone,
  factCardSaved,
  onMakeFactCard,
  canShowLonger,
  showingShorter,
  onTryScholar,
  onTryShorter,
}: StoryBarProps) {
  const tint = useBarTint();
  const showSwap = canShowLonger || showingShorter;

  return (
    <div
      className="story-bar"
      role="group"
      aria-label={copy.explore.storyTools}
      data-story-bar
      data-repaint={tint}
    >
      {isPhone && factCardSaved && (
        <p
          className="story-bar__saved"
          role="status"
          data-story-fact-card-saved
        >
          <CheckCircle weight="fill" aria-hidden="true" focusable="false" />
          <span>{copy.explore.factCardSaved}</span>
        </p>
      )}
      {canReadAloud && (
        <ReadAloudButton
          status={speechStatus}
          muted={soundMuted}
          onPress={onToggleReadAloud}
          showLabel
        />
      )}
      <ReaderSizeControl
        key={articleId}
        scaleIndex={scaleIndex}
        onScaleChange={onScaleChange}
      />
      {isPhone && (
        <button
          type="button"
          className="reader__tool story-bar__tool"
          data-make-fact-card
          aria-haspopup="dialog"
          aria-label={copy.explore.factCardButton}
          onClick={onMakeFactCard}
        >
          <Cards weight="bold" aria-hidden="true" focusable="false" />
          <span>{copy.explore.storyBarCard}</span>
        </button>
      )}
      {isPhone && showSwap && (
        <button
          type="button"
          className="reader__tool story-bar__tool"
          data-try-scholar={canShowLonger ? '' : undefined}
          data-read-shorter={showingShorter ? 'bar' : undefined}
          aria-label={
            showingShorter ? copy.explore.readShorter : copy.explore.tryScholar
          }
          onClick={showingShorter ? onTryShorter : onTryScholar}
        >
          <BookOpenText weight="bold" aria-hidden="true" focusable="false" />
          <span>
            {showingShorter
              ? copy.explore.storyBarShorter
              : copy.explore.storyBarLonger}
          </span>
        </button>
      )}
    </div>
  );
}
