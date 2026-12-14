import { copy } from '../i18n';
import { TAB_IDS, type TabId } from '../tabs';
import { TabIcon } from './TabIcon';

type TabBarProps = {
  activeTab: TabId;
  onChange: (tab: TabId) => void;
};

export function TabBar({ activeTab, onChange }: TabBarProps) {
  return (
    <nav className="tabbar" aria-label={copy.tabs.label}>
      {TAB_IDS.map((tabId) => {
        const tab = copy.tabs[tabId];
        const isActive = tabId === activeTab;
        return (
          <button
            key={tabId}
            type="button"
            className={`tabbar__button${isActive ? ' is-active' : ''}`}
            data-tab={tabId}
            aria-current={isActive ? 'page' : undefined}
            onClick={() => onChange(tabId)}
          >
            <TabIcon tab={tabId} />
            <span className="tabbar__label">{tab.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
