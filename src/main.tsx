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

const container = document.getElementById('root');
if (!container) {
  throw new Error('WonderBook root container is missing from index.html');
}

createRoot(container).render(
  <ErrorBoundary variant="app">
    <App />
  </ErrorBoundary>,
);
