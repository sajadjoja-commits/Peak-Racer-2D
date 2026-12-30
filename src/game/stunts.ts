import type { StuntEvent } from './types';

export interface StuntTrackerState {
  airTime: number;
  cumulativeRotation: number;
  lastAngle: number;
  wasAirborne: boolean;
  totalFlips: number;
  totalBigAirs: number;
  totalStuntBonus: number;
}

export function createStuntTracker(initialAngle = 0): StuntTrackerState {
  return {
    airTime: 0,
    cumulativeRotation: 0,
    lastAngle: initialAngle,
    wasAirborne: false,
    totalFlips: 0,
    totalBigAirs: 0,
    totalStuntBonus: 0,
  };
}

function wrapAngleDelta(delta: number): number {
  let d = delta;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Updates stunt tracking each simulation frame.
 * Returns landed stunt events when the car touches down cleanly (not crashed).
 */
export function updateStuntTracker(
  tracker: StuntTrackerState,
  airborne: boolean,
  angle: number,
  dt: number,
  crashed: boolean
): StuntEvent[] {
  const events: StuntEvent[] = [];

  if (crashed) {
    tracker.airTime = 0;
    tracker.cumulativeRotation = 0;
    tracker.wasAirborne = false;
    tracker.lastAngle = angle;
    return events;
  }

  if (airborne) {
    if (!tracker.wasAirborne) {
      tracker.airTime = 0;
      tracker.cumulativeRotation = 0;
      tracker.lastAngle = angle;
      tracker.wasAirborne = true;
    }
    tracker.airTime += dt;
    tracker.cumulativeRotation += wrapAngleDelta(angle - tracker.lastAngle);
    tracker.lastAngle = angle;
    return events;
  }

  // Landed!
  if (tracker.wasAirborne) {
    const absRot = Math.abs(tracker.cumulativeRotation);
    // ~295 degrees threshold makes satisfying flips feel generous & responsive on landing
    const flipThreshold = Math.PI * 1.64;
    const flipCount = absRot >= flipThreshold ? Math.max(1, Math.round(absRot / (Math.PI * 2))) : 0;

    if (flipCount > 0) {
      // Negative rotation (counter-clockwise in Y-down) = nose pitched up/back = BACK FLIP
      const isBackFlip = tracker.cumulativeRotation < 0;
      const bonus = flipCount * 150 + (flipCount > 1 ? (flipCount - 1) * 100 : 0);
      const baseName = isBackFlip ? 'شقلبة خلفية' : 'شقلبة أمامية';
      const suffix =
        flipCount === 1
          ? ''
          : flipCount === 2
            ? ' مزدوجة'
            : flipCount === 3
              ? ' ثلاثية'
              : ` ×${flipCount}`;
      const label = `${baseName}${suffix}`;
      events.push({
        type: isBackFlip ? 'backflip' : 'frontflip',
        label,
        bonusCoins: bonus,
        count: flipCount,
      });
      tracker.totalFlips += flipCount;
      tracker.totalStuntBonus += bonus;
    }

    if (tracker.airTime >= 1.2) {
      const airBonus = Math.round(((tracker.airTime - 0.8) * 90) / 10) * 10;
      const bonus = Math.max(60, airBonus);
      events.push({
        type: 'bigair',
        label: `قفزة عالية ${tracker.airTime.toFixed(1)}s`,
        bonusCoins: bonus,
        count: 1,
      });
      tracker.totalBigAirs += 1;
      tracker.totalStuntBonus += bonus;
    }

    tracker.airTime = 0;
    tracker.cumulativeRotation = 0;
    tracker.wasAirborne = false;
  }

  tracker.lastAngle = angle;
  return events;
}
