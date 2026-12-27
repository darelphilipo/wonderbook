import { Compass, Notebook, Trophy, Waveform } from '@phosphor-icons/react';
import type { TabId } from '../tabs';

const ICONS = {
  explore: Compass,
  sounds: Waveform,
  top10: Trophy,
  notebook: Notebook,
} as const;

export function TabIcon({
  tab,
  active = false,
}: {
  tab: TabId;
  active?: boolean;
}) {
  const Icon = ICONS[tab];

  return (
    <span
      className="wb-medallion tabbar__pill"
      data-weight={active ? 'fill' : 'bold'}
      aria-hidden="true"
    >
      <Icon weight={active ? 'fill' : 'bold'} focusable="false" />
    </span>
  );
}
