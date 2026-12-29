// Deliberately no <StrictMode>: its dev-only double effect mount would push
// duplicate history entries for overlays (see useOverlayHistory), which breaks
// Android Back handling while developing.
import '@fontsource/atkinson-hyperlegible/latin-400.css';
import '@fontsource/atkinson-hyperlegible/latin-700.css';
import { createRoot } from 'react-dom/client';
import App from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import './styles/fonts.css';
import './styles/theme.css';
import './styles/shell.css';
import './styles/setup.css';
import './styles/explore.css';
import './styles/ring-photo.css';
import './styles/shelf-page.css';
import './styles/reader.css';
import './styles/reader-tablet.css';
import './styles/quiz.css';
import './styles/lightbox.css';
import './styles/notebook.css';
import './styles/trophies.css';
import './styles/level-page.css';
import './styles/days-old.css';
import './styles/stamps.css';
import './styles/parents.css';
import './styles/readers.css';
import { onSavedChange, savedCopyStorage } from './storage/localStore';
import { startActiveProfile } from './storage/profiles';
import { loadPreferences } from './storage/preferences';
import { applyTheme } from './content/themes';
import { matchSystemBars } from './platform/systemBars';
import {
  notebookCopyPages,
  onNotebookPageChange,
} from './storage/notebookPages';
import { isNativeSqliteAvailable, openNativeDb } from './storage/sqliteBridge';

const container = document.getElementById('root');
if (!container) {
  throw new Error('WonderBook root container is missing from index.html');
}
const rootElement = container;

const COPY_MARKER_KEY = 'wonderbook.copy.v1';
const COPY_START_TIMEOUT_MS = 4000;

let rendered = false;

type CopyEngineLike = {
  queue: (key: string) => void;
  queuePage: (id: string, action: 'put' | 'delete') => void;
  flush: () => Promise<void>;
  syncPages: () => Promise<void>;
};

function renderApp(): void {
  if (rendered) return;
  rendered = true;
  // T10a: pick the kid after a restore and before anything saved is read.
  startActiveProfile();
  // T10b-2: paint the saved theme before the first React render, so Kid Mode
  // never flashes parchment before Space has a chance to load.
  const savedTheme = loadPreferences().theme;
  applyTheme(savedTheme);
  void matchSystemBars(savedTheme);
  createRoot(rootElement).render(
    <ErrorBoundary variant="app">
      <App />
    </ErrorBoundary>,
  );
  schedulePageSync();
}

let copyAttached = false;
let copyEngine: CopyEngineLike | null = null;
let pageSyncStarted = false;

function schedulePageSync(): void {
  if (pageSyncStarted || !rendered || !copyEngine) return;
  pageSyncStarted = true;
  const engine = copyEngine;
  // T4c: compare drawings after the first render, in the background.
  window.setTimeout(() => {
    void engine.syncPages().catch(() => undefined);
  }, 0);
}

function attachCopy(engine: CopyEngineLike): void {
  if (copyAttached) return;
  copyAttached = true;
  copyEngine = engine;
  onSavedChange((key) => engine.queue(key));
  onNotebookPageChange((change) =>
    engine.queuePage(change.id, change.type),
  );
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      void engine.flush().catch(() => undefined);
    }
  });
  schedulePageSync();
}

async function startCopyNative(deadline?: number): Promise<boolean> {
  const db = await openNativeDb();
  if (!db) return false;
  if (deadline !== undefined && Date.now() >= deadline) return false;
  const { startSavedCopy } = await import('./storage/savedCopy');
  if (deadline !== undefined && Date.now() >= deadline) return false;
  const timeoutMs =
    deadline === undefined ? undefined : Math.max(0, deadline - Date.now());
  const result = await startSavedCopy(
    db,
    savedCopyStorage,
    timeoutMs === undefined
      ? { pages: notebookCopyPages }
      : { timeoutMs, pages: notebookCopyPages },
  );
  if (result.status !== 'active') return false;
  attachCopy(result.engine);
  return true;
}

function boot(): void {
  if (!isNativeSqliteAvailable()) {
    renderApp();
    return;
  }

  let marker: string | null = null;
  try {
    marker = savedCopyStorage.getItem(COPY_MARKER_KEY);
  } catch {
    marker = null;
  }

  if (marker === '1') {
    renderApp();
    void startCopyNative().catch(() => undefined);
    return;
  }

  const deadline = Date.now() + COPY_START_TIMEOUT_MS;
  let done = false;
  const finish = (): void => {
    if (done) return;
    done = true;
    renderApp();
  };
  const timer = window.setTimeout(finish, COPY_START_TIMEOUT_MS);
  void (async () => {
    try {
      await startCopyNative(deadline);
    } catch {
      // A SQLite problem never blocks the app or shows a message.
    } finally {
      window.clearTimeout(timer);
      finish();
    }
  })();
}

boot();
