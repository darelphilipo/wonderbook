/**
 * T-NEW13a: the story's bottom tool bar (Listen and Text) that sits above the
 * phone tab bar and stays put while a story scrolls.
 */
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
};

export function StoryBar({
  articleId,
  canReadAloud,
  speechStatus,
  soundMuted,
  onToggleReadAloud,
  scaleIndex,
  onScaleChange,
}: StoryBarProps) {
  const tint = useBarTint();

  return (
    <div
      className="story-bar"
      role="group"
      aria-label={copy.explore.storyTools}
      data-story-bar
      data-repaint={tint}
    >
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
    </div>
  );
}
