export interface AppPage {
  run<T = unknown>(code: string): Promise<T>;
}
export interface Start {
  theme?: string;
  textSize?: string;
  setup?: boolean;
  keepCards?: boolean;
  save?: Record<string, unknown>;
  pause?: number;
}
type Open = (app: AppPage) => Promise<unknown>;
export const SCREENS: Record<string, Open>;
export const MORE_SCREENS: Record<string, Open>;
export const START: Record<string, Start | undefined>;
export const TURNING: Record<string, { open: Open; keeps: string }>;
export const AREAS: Record<string, RegExp>;
export const CHECK: string;
export const REAL_BARS: string;
export function pretendBars(top: number, bottom: number): string;
export function home(app: AppPage, start?: Start): Promise<void>;
export function wait(ms: number): Promise<void>;
export function until(
  what: string,
  check: () => unknown,
  ms?: number,
): Promise<unknown>;
