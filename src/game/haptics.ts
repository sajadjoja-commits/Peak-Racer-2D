/**
 * Tactile haptics helper for mobile driving feedback (Android WebView + modern browsers).
 * Gracefully no-ops on desktop or when disabled by user settings.
 */

class HapticsEngine {
  private enabled = true;
  private lastTriggerAt = 0;

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  private pulse(pattern: number | number[], minIntervalMs = 45): boolean {
    if (!this.enabled) return false;
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
      return false;
    }
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - this.lastTriggerAt < minIntervalMs) {
      return false;
    }
    this.lastTriggerAt = now;
    try {
      return Boolean(navigator.vibrate(pattern));
    } catch {
      return false;
    }
  }

  /** Crisp subtle click on UI taps & tab switches */
  uiTap(): void {
    this.pulse(12, 35);
  }

  /** Thump scaled by landing impact velocity (0..1) */
  landing(intensity: number): void {
    const clamped = Math.max(0.15, Math.min(1, intensity));
    const ms = Math.round(16 + clamped * 34);
    this.pulse(ms, 90);
  }

  /** Celebratory double-pulse when completing a frontflip or backflip */
  flip(): void {
    this.pulse([24, 38, 36], 180);
  }

  /** Sharp ignition kick when nitro engages */
  nitro(): void {
    this.pulse([28, 22, 18], 240);
  }

  /** Heavy impact rumble on crash/flip-over */
  crash(): void {
    this.pulse([65, 45, 95], 250);
  }

  /** Triumphant rhythm when crossing the finish line */
  victory(): void {
    this.pulse([26, 36, 30, 36, 65], 250);
  }

  /** Quick reward feedback when claiming a mission or milestone */
  reward(): void {
    this.pulse([18, 28, 28], 100);
  }
}

export const haptics = new HapticsEngine();
