import { Component, type ErrorInfo, type ReactNode } from 'react';
import { ArrowLeft } from '@phosphor-icons/react';
import { copy } from '../i18n';
import { hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';
import { Modal } from './Modal';
import { RexMascot } from './RexMascot';

declare global {
  interface Window {
    /** Test-only crash switch; unset in normal app use. */
    __wbTestCrash?: 'app' | 'story';
  }
}

/** Test-only crash trigger: only throws when a test sets window.__wbTestCrash. */
export function crashIfRequested(kind: 'app' | 'story'): void {
  if (typeof window !== 'undefined' && window.__wbTestCrash === kind) {
    throw new Error(`WonderBook test crash (${kind})`);
  }
}

/** Calm parchment recovery card for a whole-app render error. */
function AppErrorScreen() {
  return (
    <main className="error-screen" data-error-screen="app" role="alert">
      <div className="error-card">
        <RexMascot pose="teaching" className="error-card__rex" />
        <h1 className="error-card__title">{copy.error.appMessage}</h1>
        <button
          type="button"
          className="wb-btn wb-btn--gold error-card__button"
          data-error-action="app"
          onClick={() => window.location.reload()}
        >
          {copy.error.appAction}
        </button>
      </div>
    </main>
  );
}

/** Calm line and a way to try again for one part that did not load. */
function PartError({ titleId }: { titleId?: string }) {
  return (
    <div className="error-part">
      <p
        className="overlay__body error-part__text"
        id={titleId}
        data-error-part
        role="alert"
      >
        {copy.error.partMessage}
      </p>
      <button
        type="button"
        className="wb-btn wb-btn--gold error-card__button"
        data-error-action="part"
        onClick={() => window.location.reload()}
      >
        {copy.error.partAction}
      </button>
    </div>
  );
}

/** Story reader fallback: normal Back button, live header and tabs around it. */
function StoryErrorScreen({ onBack }: { onBack: () => void }) {
  return (
    <Modal
      variant="page"
      labelledBy="story-error-title"
      onClose={onBack}
      barClassName="reader__bar"
      topBar={
        <div className="reader__nav">
          <button
            type="button"
            className="wb-btn wb-btn--ghost reader__back"
            data-reader-back
            onClick={() => {
              playSound('back');
              void hapticTap();
              onBack();
            }}
          >
            <ArrowLeft weight="bold" aria-hidden="true" focusable="false" />
            <span>{copy.explore.readerBack}</span>
          </button>
        </div>
      }
    >
      <div
        className="error-card error-card--story"
        data-error-screen="story"
        role="alert"
      >
        <RexMascot pose="peeking" className="error-card__rex" />
        <h2 className="error-card__title" id="story-error-title">
          {copy.error.storyMessage}
        </h2>
      </div>
    </Modal>
  );
}

type ErrorBoundaryProps = {
  /** `sheet` is a `part` that opens over the page, so its message does too. */
  variant: 'app' | 'story' | 'part' | 'sheet';
  onBack?: () => void;
  /** Changing this clears a caught story error without remounting children. */
  resetKey?: string;
  children: ReactNode;
};

type ErrorBoundaryState = {
  hasError: boolean;
};

/**
 * T-SAFE1: last line of defense for render errors. Keeps a calm parchment
 * screen with a way out, never clears or changes saved data, never sends
 * anything anywhere and logs only to the console.
 */
export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error(
      'WonderBook caught a render error.',
      error,
      info.componentStack,
    );
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps): void {
    if (
      this.state.hasError &&
      prevProps.resetKey !== this.props.resetKey
    ) {
      this.setState({ hasError: false });
    }
  }

  render(): ReactNode {
    if (!this.state.hasError) return this.props.children;
    if (this.props.variant === 'app') return <AppErrorScreen />;
    if (this.props.variant === 'part') {
      return <PartError />;
    }
    const onBack = this.props.onBack ?? (() => window.location.reload());
    if (this.props.variant === 'sheet') {
      return (
        <Modal labelledBy="part-error-title" onClose={onBack}>
          <PartError titleId="part-error-title" />
        </Modal>
      );
    }
    return <StoryErrorScreen onBack={onBack} />;
  }
}
