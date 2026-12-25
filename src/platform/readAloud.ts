/**
 * T5b-3a-1: one shared Read Aloud player for the whole app.
 *
 * This is the only module that talks to `@capacitor-community/text-to-speech`
 * (the plugin is loaded with a dynamic import so it stays out of the main
 * bundle). The plugin cannot pause: the player speaks one sentence at a time,
 * pauses by stopping and remembering the sentence, and resumes from that
 * sentence's start. Every `speak` gets a number; answers or errors with an
 * old number are ignored because a `stop` can leave an old call hanging on
 * Android and gives an error on the web.
 *
 * Only offline English voices are used (`lang` starts with `en` and
 * `localService` is true). The plugin's `voice` option is a position in the
 * full voice list, so a chosen `voiceURI` is looked up again right before
 * every sentence. Nothing ever speaks before `play` is called.
 */
import { Capacitor } from '@capacitor/core';
import type { SpeechItem } from '../content/speechText';
import { loadVoiceSettings } from '../storage/voice';

type TextToSpeechModule = typeof import('@capacitor-community/text-to-speech');
type PluginVoice =
  import('@capacitor-community/text-to-speech').SpeechSynthesisVoice;

export type ReadAloudStatus = 'idle' | 'playing' | 'paused';

export type ReadAloudState = {
  status: ReadAloudStatus;
  /** Story that owns the current playback, if any. */
  storyId: string | null;
  /** Index in the speech list, or `-1` when nothing is active. */
  itemIndex: number;
  /** True after the voice failed or timed out, until the next play/stop. */
  failed: boolean;
  /** True after the list finished on its own (not after a stop). */
  finished: boolean;
};

export type ReadAloudVoice = {
  voiceURI: string;
  name: string;
  lang: string;
  localService: boolean;
  default: boolean;
};

export type PlayOptions = {
  storyId?: string | null;
  /** Speaking rate; defaults to 1.0. */
  rate?: number;
  /** Saved offline voiceURI; falls back to the first offline English voice. */
  voiceURI?: string;
};

const VOICE_RETRY_AT_MS = [300, 1000, 3000] as const;
const HEADING_PAUSE_MS = 300;
const SENTENCE_BASE_TIMEOUT_MS = 10_000;
const SENTENCE_CHAR_TIMEOUT_MS = 150;
const DEFAULT_LANG = 'en-US';

const IDLE_STATE: ReadAloudState = {
  status: 'idle',
  storyId: null,
  itemIndex: -1,
  failed: false,
  finished: false,
};

let state: ReadAloudState = { ...IDLE_STATE };
const listeners = new Set<(state: ReadAloudState) => void>();

let pluginPromise: Promise<TextToSpeechModule> | null = null;
let allVoices: PluginVoice[] | null = null;
let offlineVoices: ReadAloudVoice[] | null = null;
let voiceLoadPromise: Promise<ReadAloudVoice[]> | null = null;

let items: SpeechItem[] = [];
let playbackOptions: PlayOptions = {};
let speakSeq = 0;
let hasActiveSpeech = false;
let speakTimeout: ReturnType<typeof setTimeout> | null = null;
let advanceTimer: ReturnType<typeof setTimeout> | null = null;
let pendingAdvanceIndex: number | null = null;

let backgroundListenersInstalled = false;

function setState(patch: Partial<ReadAloudState>): void {
  const next: ReadAloudState = { ...state, ...patch };
  if (
    next.status === state.status &&
    next.storyId === state.storyId &&
    next.itemIndex === state.itemIndex &&
    next.failed === state.failed &&
    next.finished === state.finished
  ) {
    return;
  }
  state = next;
  for (const listener of [...listeners]) {
    try {
      listener(state);
    } catch {
      // A broken screen must never break playback.
    }
  }
}

/** Subscribe to player state changes. Returns an unsubscribe function. */
export function subscribe(
  listener: (state: ReadAloudState) => void,
): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Current player state, handy for React's `useSyncExternalStore`. */
export function getReadAloudState(): ReadAloudState {
  return state;
}

function loadPlugin(): Promise<TextToSpeechModule> {
  if (!pluginPromise) {
    pluginPromise = import('@capacitor-community/text-to-speech').catch(
      (error: unknown) => {
        pluginPromise = null;
        throw error;
      },
    );
  }
  return pluginPromise;
}

function stopPluginIfLoaded(): void {
  if (!pluginPromise) return;
  void pluginPromise
    .then((module) => module.TextToSpeech.stop())
    .catch(() => undefined);
}

async function getPluginVoices(): Promise<PluginVoice[]> {
  try {
    const module = await loadPlugin();
    const result = await module.TextToSpeech.getSupportedVoices();
    return Array.isArray(result?.voices) ? result.voices : [];
  } catch {
    return [];
  }
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function isOfflineEnglish(voice: PluginVoice): boolean {
  return Boolean(
    voice &&
      typeof voice.lang === 'string' &&
      voice.lang.toLowerCase().startsWith('en') &&
      voice.localService === true,
  );
}

function toReadAloudVoice(voice: PluginVoice): ReadAloudVoice {
  return {
    voiceURI: typeof voice.voiceURI === 'string' ? voice.voiceURI : '',
    name: typeof voice.name === 'string' ? voice.name : '',
    lang: typeof voice.lang === 'string' ? voice.lang : '',
    localService: voice.localService === true,
    default: voice.default === true,
  };
}

function isNativePlatform(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

async function loadVoicesWithRetries(): Promise<ReadAloudVoice[]> {
  let raw: PluginVoice[] = [];
  // Android may report an empty list right after startup; the web shell has
  // its voice list ready at once, so an empty answer there is final.
  const maxAttempt = isNativePlatform() ? VOICE_RETRY_AT_MS.length : 0;
  let elapsed = 0;
  for (let attempt = 0; attempt <= maxAttempt; attempt += 1) {
    if (attempt > 0) {
      const retryAt = VOICE_RETRY_AT_MS[attempt - 1];
      await wait(Math.max(0, retryAt - elapsed));
      elapsed = retryAt;
    }
    raw = await getPluginVoices();
    if (raw.length > 0) break;
  }
  allVoices = raw;
  return raw.filter(isOfflineEnglish).map(toReadAloudVoice);
}

/**
 * Loads the installed voices once per app start. Android may have an empty
 * voice list right after startup, so an empty list is retried after 300,
 * 1000 and 3000 ms; the final answer is kept for the rest of the app run.
 */
export function loadOfflineVoices(): Promise<ReadAloudVoice[]> {
  if (!voiceLoadPromise) {
    voiceLoadPromise = loadVoicesWithRetries()
      .then((voices) => {
        offlineVoices = voices;
        return voices;
      })
      .catch(() => {
        allVoices = [];
        offlineVoices = [];
        return [];
      });
  }
  return voiceLoadPromise;
}

type ResolvedVoice = {
  index: number;
  lang: string;
};

function resolveVoice(voiceURI?: string): ResolvedVoice | null {
  if (!allVoices || allVoices.length === 0) return null;
  const offline = offlineVoices ?? [];
  if (offline.length === 0) return null;

  const wanted = typeof voiceURI === 'string' ? voiceURI.trim() : '';
  const chosen =
    (wanted ? offline.find((voice) => voice.voiceURI === wanted) : undefined) ??
    offline[0];
  if (!chosen) return null;

  let index = allVoices.findIndex(
    (voice) => voice.voiceURI === chosen.voiceURI,
  );
  let lang = chosen.lang || DEFAULT_LANG;
  if (index < 0) {
    // The remembered voice disappeared: fall back to the first offline one.
    const fallback = offline[0];
    index = allVoices.findIndex((voice) => voice.voiceURI === fallback.voiceURI);
    lang = fallback.lang || DEFAULT_LANG;
  }
  if (index < 0) return null;
  return { index, lang };
}

function normalizeRate(rate?: number): number {
  if (typeof rate !== 'number' || !Number.isFinite(rate) || rate <= 0) {
    return 1;
  }
  return Math.min(10, Math.max(0.1, rate));
}

function clearPlaybackTimers(): void {
  if (speakTimeout !== null) {
    clearTimeout(speakTimeout);
    speakTimeout = null;
  }
  if (advanceTimer !== null) {
    clearTimeout(advanceTimer);
    advanceTimer = null;
  }
  pendingAdvanceIndex = null;
}

function cancelPluginSpeech(): void {
  if (!hasActiveSpeech) return;
  hasActiveSpeech = false;
  stopPluginIfLoaded();
}

// ------------------------------------------------------------- wake lock

type WakeLockSentinelLike = {
  release?: () => Promise<void> | void;
};

type NavigatorWithWakeLock = Navigator & {
  wakeLock?: {
    request?: (type: 'screen') => Promise<WakeLockSentinelLike>;
  };
};

let wakeLockSentinel: WakeLockSentinelLike | null = null;
let wakeLockPending = false;
let wakeLockGeneration = 0;

function getWakeLockRequest():
  | ((type: 'screen') => Promise<WakeLockSentinelLike>)
  | null {
  try {
    if (typeof navigator === 'undefined') return null;
    const wakeLock = (navigator as NavigatorWithWakeLock).wakeLock;
    const request = wakeLock?.request;
    if (typeof request !== 'function') return null;
    return request.bind(wakeLock);
  } catch {
    return null;
  }
}

function releaseSentinel(sentinel: WakeLockSentinelLike | null): void {
  if (!sentinel || typeof sentinel.release !== 'function') return;
  try {
    void Promise.resolve(sentinel.release()).catch(() => undefined);
  } catch {
    // Wake lock is optional; never break playback.
  }
}

function acquireWakeLock(): void {
  if (wakeLockSentinel || wakeLockPending) return;
  const request = getWakeLockRequest();
  if (!request) return;
  const generation = ++wakeLockGeneration;
  wakeLockPending = true;
  try {
    const pending = request('screen');
    if (!pending || typeof pending.then !== 'function') {
      wakeLockPending = false;
      return;
    }
    pending
      .then((sentinel) => {
        if (generation !== wakeLockGeneration || state.status !== 'playing') {
          wakeLockPending = false;
          releaseSentinel(sentinel);
          return;
        }
        wakeLockPending = false;
        wakeLockSentinel = sentinel;
      })
      .catch(() => {
        if (generation === wakeLockGeneration) wakeLockPending = false;
      });
  } catch {
    if (generation === wakeLockGeneration) wakeLockPending = false;
  }
}

function releaseWakeLock(): void {
  wakeLockGeneration += 1;
  wakeLockPending = false;
  const sentinel = wakeLockSentinel;
  wakeLockSentinel = null;
  releaseSentinel(sentinel);
}

// -------------------------------------------------------- background pause

function installBackgroundListeners(): void {
  if (backgroundListenersInstalled) return;
  backgroundListenersInstalled = true;
  try {
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') pauseIfPlaying();
      });
    }
  } catch {
    // Visibility events are best-effort.
  }

  if (isNativePlatform()) {
    void import('@capacitor/app')
      .then(({ App }) =>
        App.addListener('appStateChange', ({ isActive }) => {
          if (!isActive) pauseIfPlaying();
        }),
      )
      .catch(() => undefined);
  }
}

function pauseIfPlaying(): void {
  if (state.status === 'playing') pause();
}

// ---------------------------------------------------------------- playback

function failPlayback(seq: number): void {
  if (seq !== speakSeq) return;
  speakSeq += 1;
  clearPlaybackTimers();
  cancelPluginSpeech();
  releaseWakeLock();
  items = [];
  playbackOptions = {};
  setState({
    status: 'idle',
    itemIndex: -1,
    failed: true,
    finished: false,
  });
}

function finishNaturally(): void {
  speakSeq += 1;
  clearPlaybackTimers();
  hasActiveSpeech = false;
  releaseWakeLock();
  items = [];
  playbackOptions = {};
  setState({
    status: 'idle',
    itemIndex: -1,
    failed: false,
    finished: true,
  });
}

function advanceAfter(item: SpeechItem): void {
  if (state.status !== 'playing') return;
  const next = state.itemIndex + 1;
  if (next >= items.length) {
    finishNaturally();
    return;
  }

  // A small calm breath after the title and each section heading.
  if (item.kind === 'title' || item.kind === 'heading') {
    pendingAdvanceIndex = next;
    advanceTimer = setTimeout(() => {
      advanceTimer = null;
      const target = pendingAdvanceIndex;
      pendingAdvanceIndex = null;
      if (target === null || state.status !== 'playing') return;
      if (target >= items.length) {
        finishNaturally();
        return;
      }
      setState({ itemIndex: target });
      speakCurrent();
    }, HEADING_PAUSE_MS);
    return;
  }

  setState({ itemIndex: next });
  speakCurrent();
}

function speakCurrent(): void {
  if (state.status !== 'playing') return;
  const item = items[state.itemIndex];
  if (!item) {
    finishNaturally();
    return;
  }

  const seq = ++speakSeq;
  clearPlaybackTimers();

  const run = async (): Promise<void> => {
    let module: TextToSpeechModule;
    try {
      module = await loadPlugin();
    } catch {
      if (seq !== speakSeq) return;
      failPlayback(seq);
      return;
    }
    if (seq !== speakSeq || state.status !== 'playing') return;

    if (!offlineVoices) {
      try {
        await loadOfflineVoices();
      } catch {
        // Handled by the voice check below.
      }
    }
    if (seq !== speakSeq || state.status !== 'playing') return;

    const voice = resolveVoice(playbackOptions.voiceURI);
    if (!voice) {
      failPlayback(seq);
      return;
    }

    const timeoutMs =
      SENTENCE_BASE_TIMEOUT_MS +
      SENTENCE_CHAR_TIMEOUT_MS * item.spoken.length;
    const timeoutId = setTimeout(() => {
      if (seq !== speakSeq || state.status !== 'playing') return;
      failPlayback(seq);
    }, timeoutMs);
    speakTimeout = timeoutId;

    hasActiveSpeech = true;
    try {
      await module.TextToSpeech.speak({
        text: item.spoken,
        lang: voice.lang,
        rate: normalizeRate(playbackOptions.rate),
        pitch: 1,
        volume: 1,
        voice: voice.index,
      });
    } catch {
      if (seq !== speakSeq) {
        if (state.status !== 'playing') stopPluginIfLoaded();
        return;
      }
      if (speakTimeout === timeoutId) {
        clearTimeout(timeoutId);
        speakTimeout = null;
      }
      hasActiveSpeech = false;
      failPlayback(seq);
      return;
    }

    if (seq !== speakSeq) {
      // A late answer after stop/pause; on web a canceled utterance can still
      // settle. Only stop if nothing new is playing.
      if (state.status !== 'playing') stopPluginIfLoaded();
      return;
    }
    if (speakTimeout === timeoutId) {
      clearTimeout(timeoutId);
      speakTimeout = null;
    }
    hasActiveSpeech = false;
    if (state.status !== 'playing') return;
    advanceAfter(item);
  };

  void run();
}

function startPlayback(
  list: SpeechItem[],
  startAt: number,
  options: PlayOptions,
): void {
  const safeList = Array.isArray(list) ? list : [];
  if (safeList.length === 0) {
    stop();
    return;
  }
  const safeStart =
    typeof startAt === 'number' && Number.isFinite(startAt)
      ? Math.min(Math.max(Math.floor(startAt), 0), safeList.length - 1)
      : 0;

  items = safeList;
  const saved =
    options?.rate === undefined || options?.voiceURI === undefined
      ? loadVoiceSettings()
      : null;
  playbackOptions = {
    storyId: options?.storyId ?? null,
    rate: options?.rate ?? saved?.speed,
    voiceURI: options?.voiceURI ?? saved?.voiceURI,
  };
  speakTimeout = null;
  advanceTimer = null;
  pendingAdvanceIndex = null;
  installBackgroundListeners();

  setState({
    status: 'playing',
    storyId: playbackOptions.storyId ?? null,
    itemIndex: safeStart,
    failed: false,
    finished: false,
  });
  acquireWakeLock();
  speakCurrent();
}

/** Start speaking a list, optionally from one item, as a kid tap response. */
export function play(
  list: SpeechItem[],
  startAt = 0,
  options: PlayOptions = {},
): void {
  cancelPluginSpeech();
  speakSeq += 1;
  clearPlaybackTimers();
  releaseWakeLock();
  startPlayback(list, startAt, options);
}

/** Stop the current sentence and remember it for `resume`. */
export function pause(): void {
  if (state.status !== 'playing') return;
  const pending = pendingAdvanceIndex;
  speakSeq += 1;
  clearPlaybackTimers();
  cancelPluginSpeech();
  releaseWakeLock();
  const itemIndex = pending ?? state.itemIndex;
  setState({
    status: 'paused',
    itemIndex,
    failed: false,
    finished: false,
  });
}

/** Say the remembered sentence again from its start. */
export function resume(): void {
  if (state.status !== 'paused') return;
  if (
    items.length === 0 ||
    state.itemIndex < 0 ||
    state.itemIndex >= items.length
  ) {
    stop();
    return;
  }
  installBackgroundListeners();
  setState({
    status: 'playing',
    failed: false,
    finished: false,
  });
  acquireWakeLock();
  speakCurrent();
}

/** Stop everything and clear the current story/sentence. */
export function stop(): void {
  speakSeq += 1;
  clearPlaybackTimers();
  cancelPluginSpeech();
  releaseWakeLock();
  items = [];
  playbackOptions = {};
  setState({ ...IDLE_STATE });
}
