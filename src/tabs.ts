export const TAB_IDS = ['explore', 'sounds', 'top10', 'notebook'] as const;

export type TabId = (typeof TAB_IDS)[number];
