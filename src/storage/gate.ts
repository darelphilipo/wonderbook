/**
 * Parental gate rest state (wrong tries + cooldown end time), stored locally so
 * closing the gate or restarting the app cannot skip the 30-second rest.
 *
 * Versioned key so T4 can migrate it into SQLite later. Every access is guarded
 * because private-mode WebViews can throw on localStorage.
 */
const STORAGE_KEY = 'wonderbook.gate.v1';

/** How long the gate rests after too many wrong answers. */
export const LOCKOUT_MS = 30_000;

export type GateState = {
  wrongAttempts: number;
  lockedUntil: number;
};

export const EMPTY_GATE_STATE: GateState = {
  wrongAttempts: 0,
  lockedUntil: 0,
};

function isNonNegativeNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

export function loadGateState(): GateState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...EMPTY_GATE_STATE };

    const parsed = JSON.parse(raw) as Partial<GateState> | null;
    if (!parsed || typeof parsed !== 'object') return { ...EMPTY_GATE_STATE };

    return {
      wrongAttempts: isNonNegativeNumber(parsed.wrongAttempts)
        ? Math.floor(parsed.wrongAttempts)
        : 0,
      // A rest can never end more than LOCKOUT_MS from now. If the device clock
      // moved back after saving, cap it so the grown-up is not locked out for days.
      lockedUntil: isNonNegativeNumber(parsed.lockedUntil)
        ? Math.min(parsed.lockedUntil, Date.now() + LOCKOUT_MS)
        : 0,
    };
  } catch {
    return { ...EMPTY_GATE_STATE };
  }
}

export function saveGateState(state: GateState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage unavailable: keep this session usable, just don't persist.
  }
}

export function clearGateState(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage unavailable: nothing to clear.
  }
}
