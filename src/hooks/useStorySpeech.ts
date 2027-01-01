/**
 * T-PREP4a: holds the story reader's Read Aloud state, sentence following,
 * sound notice and toggle, moved out of ArticleReader without changing what
 * a kid sees, hears or taps.
 */
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type RefObject,
} from 'react';
import { buildSpeech, type SpeechSection } from '../content/speechText';
import { hapticTap } from '../platform/haptics';
import {
  getReadAloudState,
  pause,
  play,
  resume,
  stop,
  subscribe,
} from '../platform/readAloud';
import { playSound } from '../platform/sound';
import { onSavedChange } from '../storage/localStore';
import { loadPreferences, type ReadingLevel } from '../storage/preferences';
import { loadSoundMuted } from '../storage/sound';

const SOUND_STORAGE_KEY = 'wonderbook.sound.v1';

type StorySpeechOptions = {
  articleId: string;
  title: string;
  sections: SpeechSection[] | undefined;
  storyReady: boolean;
  readerTier: ReadingLevel;
  /** The quiz or Make a fact card is open over the story. */
  overlayOpen: boolean;
  voiceAvailable: boolean;
  readerRef: RefObject<HTMLDivElement | null>;
};

export function useStorySpeech({
  articleId,
  title,
  sections,
  storyReady,
  readerTier,
  overlayOpen,
  voiceAvailable,
  readerRef,
}: StorySpeechOptions) {
  const readAloudState = useSyncExternalStore(subscribe, getReadAloudState);
  const [soundMuted, setSoundMuted] = useState<boolean>(() =>
    loadSoundMuted(),
  );
  // T11: the grown-up can hide Read Aloud for this reader.
  const [readMyselfOnly, setReadMyselfOnly] = useState<boolean>(
    () => loadPreferences().readMyselfOnly,
  );
  const [soundNotice, setSoundNotice] = useState(false);
  const [endDismissed, setEndDismissed] = useState(false);
  const lastSpeechSectionRef = useRef<number | null>(null);
  const manualSpeechSectionRef = useRef<number | null>(null);
  const programmaticScrollUntilRef = useRef(0);

  const speechSections = useMemo(() => sections ?? [], [sections]);
  const speechItems = useMemo(
    () => buildSpeech(title, speechSections),
    [title, speechSections],
  );
  const speechActive = readAloudState.storyId === articleId;
  const speechStatus = speechActive ? readAloudState.status : 'idle';
  const wrapping =
    speechActive &&
    (readAloudState.status === 'playing' || readAloudState.status === 'paused');
  const activeSentenceIndex = wrapping ? readAloudState.itemIndex : null;
  const activeSpeechItem = wrapping
    ? speechItems[readAloudState.itemIndex]
    : undefined;
  const titleActive = wrapping && activeSpeechItem?.kind === 'title';
  const speechFailed = speechActive && readAloudState.failed;
  const showSpeechEnd =
    !readMyselfOnly &&
    speechActive &&
    readAloudState.finished &&
    !endDismissed &&
    storyReady;
  const playingSpeechIndex =
    speechActive && readAloudState.status === 'playing'
      ? readAloudState.itemIndex
      : null;
  const playingSpeechSection =
    playingSpeechIndex === null
      ? null
      : (speechItems[playingSpeechIndex]?.section ?? null);

  // T5b-3a-2: a new story or reading level stops the voice and clears notes.
  useEffect(() => {
    stop();
    lastSpeechSectionRef.current = null;
    manualSpeechSectionRef.current = null;
    setEndDismissed(false);
    setSoundNotice(false);
  }, [articleId, readerTier]);

  // Leaving the reader (Back, tab tap, Time's Up) stops the voice.
  useEffect(
    () => () => {
      stop();
    },
    [],
  );

  // The quiz and Make a fact card stop the voice; photos leave it alone.
  useEffect(() => {
    if (!overlayOpen) return;
    if (getReadAloudState().status !== 'idle') stop();
  }, [overlayOpen]);

  // T11: Read Myself Only hides the voice controls and stops any voice.
  useEffect(() => {
    return onSavedChange((key) => {
      if (!key.endsWith('.preferences.v1')) return;
      setReadMyselfOnly(loadPreferences().readMyselfOnly);
    });
  }, []);

  useEffect(() => {
    if (!readMyselfOnly) return;
    if (getReadAloudState().status !== 'idle') stop();
  }, [readMyselfOnly]);

  // Turning sound off stops the voice right away, matching the header switch.
  useEffect(() => {
    const syncSound = () => {
      const muted = loadSoundMuted();
      setSoundMuted(muted);
      if (muted) {
        if (getReadAloudState().status !== 'idle') stop();
      } else {
        setSoundNotice(false);
      }
    };
    return onSavedChange((key) => {
      if (key === SOUND_STORAGE_KEY) syncSound();
    });
  }, []);

  // Follow the sentence being read only when it leaves the visible area.
  useEffect(() => {
    if (playingSpeechIndex === null || playingSpeechSection === null) return;
    if (lastSpeechSectionRef.current !== playingSpeechSection) {
      lastSpeechSectionRef.current = playingSpeechSection;
      manualSpeechSectionRef.current = null;
    }
    if (manualSpeechSectionRef.current === playingSpeechSection) return;
    const reader = readerRef.current;
    if (!reader) return;
    const sheet = reader.querySelector<HTMLElement>('.reader__sheet');
    const body =
      sheet && sheet.scrollHeight > sheet.clientHeight + 1
        ? sheet
        : reader.closest<HTMLElement>('[data-modal-body]');
    if (!body) return;
    const sentence = reader.querySelector<HTMLElement>(
      '[data-reader-sentence-active="true"]',
    );
    if (!sentence) return;
    const bodyRect = body.getBoundingClientRect();
    const rect = sentence.getBoundingClientRect();
    const edge = 16;
    if (
      rect.top >= bodyRect.top + edge &&
      rect.bottom <= bodyRect.bottom - edge
    ) {
      return;
    }
    const reduced = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches;
    const target =
      body.scrollTop +
      (rect.top - bodyRect.top) -
      Math.max(edge, (body.clientHeight - rect.height) / 2);
    programmaticScrollUntilRef.current =
      performance.now() + (reduced ? 100 : 900);
    body.scrollTo({
      top: Math.max(0, target),
      behavior: reduced ? 'auto' : 'smooth',
    });
  }, [
    playingSpeechIndex,
    playingSpeechSection,
    speechItems,
    articleId,
    readerTier,
    readerRef,
  ]);

  // A kid scrolling away by hand is not pulled back until the next section.
  useEffect(() => {
    const reader = readerRef.current;
    if (!reader) return;
    const sheet = reader.querySelector<HTMLElement>('.reader__sheet');
    const body =
      sheet && sheet.scrollHeight > sheet.clientHeight + 1
        ? sheet
        : reader.closest<HTMLElement>('[data-modal-body]');
    if (!body) return;
    const markManual = () => {
      if (getReadAloudState().status === 'idle') return;
      manualSpeechSectionRef.current = lastSpeechSectionRef.current;
    };
    const onScroll = () => {
      if (performance.now() < programmaticScrollUntilRef.current) return;
      markManual();
    };
    const onKey = (event: KeyboardEvent) => {
      if (
        event.key === 'ArrowUp' ||
        event.key === 'ArrowDown' ||
        event.key === 'PageUp' ||
        event.key === 'PageDown' ||
        event.key === 'Home' ||
        event.key === 'End' ||
        event.key === ' '
      ) {
        markManual();
      }
    };
    body.addEventListener('scroll', onScroll, { passive: true });
    body.addEventListener('wheel', markManual, { passive: true });
    body.addEventListener('touchmove', markManual, { passive: true });
    body.addEventListener('keydown', onKey);
    return () => {
      body.removeEventListener('scroll', onScroll);
      body.removeEventListener('wheel', markManual);
      body.removeEventListener('touchmove', markManual);
      body.removeEventListener('keydown', onKey);
    };
  }, [articleId, readerRef]);

  // Reset follow bookkeeping when playback goes idle or finishes.
  useEffect(() => {
    if (readAloudState.status === 'idle') {
      lastSpeechSectionRef.current = null;
      manualSpeechSectionRef.current = null;
    }
  }, [readAloudState.status, articleId, readerTier]);

  // T5b-3a-2 / T5b-3b: one tap plays, pauses or keeps going from the same
  // sentence. The bar button pauses any playback; a section button toggles
  // only its own part and stops anything else that was playing.
  const canReadAloud = voiceAvailable && !readMyselfOnly;
  const toggleReadAloud = (
    startAt = 0,
    sectionIndex: number | null = null,
  ) => {
    if (readMyselfOnly || !storyReady || !speechItems.length) return;
    if (loadSoundMuted()) {
      setSoundMuted(true);
      setSoundNotice(true);
      return;
    }
    setSoundNotice(false);
    const current = getReadAloudState();
    const active =
      current.storyId === articleId &&
      (sectionIndex == null || current.section === sectionIndex);
    if (active && current.status !== 'idle') {
      if (current.status === 'playing') pause();
      else resume();
    } else {
      setEndDismissed(false);
      play(speechItems, startAt, {
        storyId: articleId,
        section: sectionIndex,
      });
    }
    playSound('tap');
    void hapticTap();
  };

  const dismissSpeechEnd = useCallback(() => {
    setEndDismissed(true);
  }, []);

  return {
    canReadAloud,
    speechItems,
    speechStatus,
    speechSection: readAloudState.section,
    activeSentenceIndex,
    wrapping,
    titleActive,
    soundMuted,
    showSoundOffNotice: !readMyselfOnly && soundNotice,
    showSpeechFailedNotice: !readMyselfOnly && speechFailed && !soundNotice,
    showSpeechEnd,
    toggleReadAloud,
    dismissSpeechEnd,
  };
}
