import { useCallback, useState } from 'react';
import { ParentsGate } from './components/ParentsGate';
import { TabBar } from './components/TabBar';
import { copy } from './i18n';
import type { TabId } from './tabs';

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('explore');
  const [parentsOpen, setParentsOpen] = useState(false);
  const closeParents = useCallback(() => setParentsOpen(false), []);

  const tab = copy.tabs[activeTab];

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main">
        {copy.app.skipToContent}
      </a>

      <header className="topbar">
        <div className="wordmark">
          <svg
            className="wordmark__mark"
            viewBox="0 0 32 32"
            aria-hidden="true"
            focusable="false"
          >
            <circle
              cx="16"
              cy="16"
              r="14"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            />
            <path d="M21.5 10.5l-2.8 7.9-7.9 2.8 2.8-7.9z" fill="currentColor" />
          </svg>
          <span className="wordmark__text">
            <span className="wordmark__name">{copy.app.name}</span>
            <span className="wordmark__tagline">{copy.app.tagline}</span>
          </span>
        </div>

        <button
          type="button"
          className="parents-trigger"
          data-parents-trigger
          aria-haspopup="dialog"
          aria-label={copy.parents.open}
          onClick={() => setParentsOpen(true)}
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            focusable="false"
          >
            <rect x="5" y="10" width="14" height="10" rx="2" />
            <path d="M8 10V7a4 4 0 0 1 8 0v3" />
          </svg>
        </button>
      </header>

      <main id="main" className="content" tabIndex={-1}>
        <section
          className="panel"
          data-tab={activeTab}
          aria-labelledby={`tab-title-${activeTab}`}
        >
          <div className="panel__meta">
            <p className="panel__eyebrow">{copy.panel.eyebrow}</p>
            <p className="panel__pill">{copy.app.offlinePill}</p>
          </div>

          <h1 className="panel__title" id={`tab-title-${activeTab}`}>
            {tab.title}
          </h1>
          <p className="panel__blurb">{tab.blurb}</p>

          <ul className="panel__chips">
            {tab.chips.map((chip) => (
              <li key={chip} className="chip">
                {chip}
              </li>
            ))}
          </ul>

          <div className="panel__card">
            <p className="panel__card-badge">{copy.panel.comingSoon}</p>
            <p className="panel__card-note">{copy.panel.comingSoonNote}</p>
          </div>
        </section>
      </main>

      <TabBar activeTab={activeTab} onChange={setActiveTab} />

      {parentsOpen && <ParentsGate onClose={closeParents} />}
    </div>
  );
}
