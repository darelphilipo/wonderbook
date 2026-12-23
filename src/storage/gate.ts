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

/**
 * Parent PIN storage (T-PIN1a). Stored under its own versioned key as a salted
 * SHA-256 hash, never plain digits. Missing, malformed or unreadable data means
 * no PIN, so the math gate shows and nobody is ever locked out.
 */
export const PIN_STORAGE_KEY = 'wonderbook.pin.v1';

export type PinRecord = {
  salt: string;
  hash: string;
};

const SALT_HEX_RE = /^[0-9a-f]{32}$/;
const HASH_HEX_RE = /^[0-9a-f]{64}$/;
const PIN_RE = /^\d{4}$/;

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (const byte of bytes) out += byte.toString(16).padStart(2, '0');
  return out;
}

async function hashPin(salt: string, pin: string): Promise<string | null> {
  try {
    const subtle = window.crypto?.subtle;
    if (!subtle || typeof subtle.digest !== 'function') return null;
    const data = new TextEncoder().encode(`${salt}:${pin}`);
    const digest = await subtle.digest('SHA-256', data);
    return bytesToHex(new Uint8Array(digest));
  } catch {
    return null;
  }
}

function isValidPinRecord(value: unknown): value is PinRecord {
  if (!value || typeof value !== 'object') return false;
  const record = value as Partial<PinRecord>;
  return (
    typeof record.salt === 'string' &&
    SALT_HEX_RE.test(record.salt) &&
    typeof record.hash === 'string' &&
    HASH_HEX_RE.test(record.hash)
  );
}

export function loadPinState(): PinRecord | null {
  try {
    const raw = window.localStorage.getItem(PIN_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isValidPinRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function hasPin(): boolean {
  return loadPinState() !== null;
}

export async function savePin(pin: string): Promise<boolean> {
  if (!PIN_RE.test(pin)) return false;
  try {
    const subtle = window.crypto?.subtle;
    if (!subtle || typeof subtle.digest !== 'function') return false;
    const saltBytes = new Uint8Array(16);
    window.crypto.getRandomValues(saltBytes);
    const salt = bytesToHex(saltBytes);
    const hash = await hashPin(salt, pin);
    if (!hash) return false;
    const record: PinRecord = { salt, hash };
    window.localStorage.setItem(PIN_STORAGE_KEY, JSON.stringify(record));
    return true;
  } catch {
    return false;
  }
}

function sameHash(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function verifyPin(pin: string): Promise<boolean> {
  if (!PIN_RE.test(pin)) return false;
  const record = loadPinState();
  if (!record) return false;
  const hash = await hashPin(record.salt, pin);
  return hash !== null && sameHash(hash, record.hash);
}

export function clearPin(): void {
  try {
    window.localStorage.removeItem(PIN_STORAGE_KEY);
  } catch {
    // Storage unavailable: nothing to clear.
  }
}
