/**
 * Native-only haptic feedback (T2).
 *
 * A tiny buzz makes chunky kid buttons feel real on an Android phone. It is a
 * nicety, never a requirement:
 *  - The plugin is dynamic-imported only after `isHapticsAvailable()` passes, so
 *    the web bundle never loads it and Playwright stays a clean no-op.
 *  - Nothing buzzes while the vibration switch in Parents' Corner is off.
 *  - Every call swallows its own errors: a device without a vibration motor (or
 *    with system haptics switched off) must never break a tap.
 */
import { Capacitor } from '@capacitor/core';
import { loadVibrationOff } from '../storage/vibration';

let hapticsModule:
  | Promise<typeof import('@capacitor/haptics') | null>
  | null = null;

/**
 * True only inside the Capacitor Android shell where the plugin is registered.
 * Web and Playwright always get `false`.
 */
export function isHapticsAvailable(): boolean {
  try {
    return (
      Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('Haptics')
    );
  } catch {
    return false;
  }
}

function loadHaptics(): Promise<typeof import('@capacitor/haptics') | null> {
  if (!hapticsModule) {
    hapticsModule = import('@capacitor/haptics').catch(() => null);
  }
  return hapticsModule;
}

/** One soft tap for a button press. Safe no-op on web. */
export async function hapticTap(): Promise<void> {
  if (!isHapticsAvailable() || loadVibrationOff()) return;
  try {
    const module = await loadHaptics();
    if (!module) return;
    await module.Haptics.impact({ style: module.ImpactStyle.Light });
  } catch {
    // Haptics are optional feedback; never surface an error to a kid.
  }
}

/** A short double bump for something that worked (a solved parent gate). */
export async function hapticSuccess(): Promise<void> {
  if (!isHapticsAvailable() || loadVibrationOff()) return;
  try {
    const module = await loadHaptics();
    if (!module) return;
    await module.Haptics.notification({
      type: module.NotificationType.Success,
    });
  } catch {
    // Same rule: feedback must never break the flow.
  }
}
