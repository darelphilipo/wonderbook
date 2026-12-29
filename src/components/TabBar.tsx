import type { ReactNode } from 'react';
import { useBarTint } from '../hooks/barTint';
import { copy } from '../i18n';
import { VISIBLE_TAB_IDS, type TabId } from '../tabs';
import { TabIcon } from './TabIcon';

type TabBarProps = {
  activeTab: TabId;
  onChange: (tab: TabId) => void;
  /** T-NEW21a: tablets put the reader's picture at the top of the rail. */
  topAction?: ReactNode;
};

export function TabBar({ activeTab, onChange, topAction }: TabBarProps) {
  const tint = useBarTint();
  return (
    <nav
      className="tabbar"
      aria-label={copy.tabs.label}
      data-tab-count={VISIBLE_TAB_IDS.length}
      data-repaint={tint}
    >
      {topAction}
      {VISIBLE_TAB_IDS.map((tabId) => {
        const tab = copy.tabs[tabId];
        const isActive = tabId === activeTab;
        return (
          <button
            key={tabId}
            type="button"
            className={`tabbar__button${isActive ? ' is-active' : ''}`}
            data-tab={tabId}
            aria-label={tab.label}
            aria-current={isActive ? 'page' : undefined}
            onClick={() => onChange(tabId)}
          >
            <TabIcon tab={tabId} active={isActive} />
            <span className="tabbar__label">{tab.shortLabel}</span>
          </button>
        );
      })}
    </nav>
  );
}
