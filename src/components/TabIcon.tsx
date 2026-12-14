import { Compass, Notebook, Trophy, Waveform } from '@phosphor-icons/react';
import type { TabId } from '../tabs';

const ICONS = {
  explore: Compass,
  sounds: Waveform,
  top10: Trophy,
  notebook: Notebook,
} as const;

export function TabIcon({ tab }: { tab: TabId }) {
  const Icon = ICONS[tab];

  return (
    <span className="wb-medallion" aria-hidden="true">
      <Icon weight="duotone" focusable="false" />
    </span>
  );
}
