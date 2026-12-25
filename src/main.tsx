// Deliberately no <StrictMode>: its dev-only double effect mount would push
// duplicate history entries for overlays (see useOverlayHistory), which breaks
// Android Back handling while developing.
import '@fontsource/atkinson-hyperlegible/latin-400.css';
import '@fontsource/atkinson-hyperlegible/latin-700.css';
import { createRoot } from 'react-dom/client';
import App from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import './styles/theme.css';
import './styles/shell.css';
import './styles/setup.css';
import './styles/explore.css';
import './styles/reader.css';
import './styles/quiz.css';
import './styles/lightbox.css';
import './styles/notebook.css';
import './styles/trophies.css';
import './styles/parents.css';
import { onSavedChange, savedCopyStorage } from './storage/localStore';
import { isNativeSqliteAvailable, openNativeDb } from './storage/sqliteBridge';

const container = document.getElementById('root');
if (!container) {
  throw new Error('WonderBook root container is missing from index.html');
}
const rootElement = container;

const COPY_MARKER_KEY = 'wonderbook.copy.v1';
const COPY_START_TIMEOUT_MS = 4000;

let rendered = false;

function renderApp(): void {
  if (rendered) return;
  rendered = true;
  createRoot(rootElement).render(
    <ErrorBoundary variant="app">
      <App />
    </ErrorBoundary>,
  );
}

let copyAttached = false;

function attachCopy(engine: {
  queue: (key: string) => void;
  flush: () => Promise<void>;
}): void {
  if (copyAttached) return;
  copyAttached = true;
  onSavedChange((key) => engine.queue(key));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      void engine.flush().catch(() => undefined);
    }
  });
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
    timeoutMs === undefined ? {} : { timeoutMs },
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
