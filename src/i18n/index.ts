import en from './en.json' with { type: 'json' };

export type Copy = typeof en;

/** Single source of truth for UI copy — components never hardcode display strings. */
export const copy: Copy = en;

/** Fill `{token}` placeholders in an i18n template string. */
export function format(
  template: string,
  values: Record<string, string | number>,
): string {
  return template.replace(/\{(\w+)\}/g, (_match, key: string) =>
    key in values ? String(values[key]) : `{${key}}`,
  );
}
