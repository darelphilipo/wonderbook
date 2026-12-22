import type { BarRepaint } from '../hooks/useBarRepaint';
import { copy } from '../i18n';
import { VISIBLE_TAB_IDS, type TabId } from '../tabs';
import { TabIcon } from './TabIcon';

type TabBarProps = {
  activeTab: TabId;
  onChange: (tab: TabId) => void;
  repaint: BarRepaint;
};

export function TabBar({ activeTab, onChange, repaint }: TabBarProps) {
  return (
    <nav
      className="tabbar"
      aria-label={copy.tabs.label}
      data-tab-count={VISIBLE_TAB_IDS.length}
      data-repaint={repaint}
    >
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
            <TabIcon tab={tabId} />
            <span className="tabbar__label">{tab.shortLabel}</span>
          </button>
        );
      })}
    </nav>
  );
}
