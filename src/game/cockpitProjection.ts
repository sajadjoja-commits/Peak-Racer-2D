export interface ProjectedPoint {
  screenY: number;
  scale: number;
  roadHalfWidth: number;
  visible: boolean;
}

export interface SteeringWheelPose {
  /** Wheel rotation angle in radians (tilts with slope, bumps, and driving dynamics) */
  rotationRad: number;
  /** Vertical bounce offset in px driven by suspension compression & road roughness */
  bounceY: number;
  /** Subtle horizontal vibration in px at high speed / nitro */
  shakeX: number;
  /** 0..1 driver grip tension for subtle hand shift during nitro / hard braking */
  gripTension: number;
}

/**
 * Computes the screen-space Y coordinate of the cockpit horizon line.
 * In Y-down world coordinates:
 * - Negative carPitchAngle means nose pitched UP (climbing hill / wheelie) -> looking higher at the sky -> horizon drops LOWER (larger Y).
 * - Positive carPitchAngle means nose pitched DOWN (descending crest) -> looking down at the valley -> horizon rises HIGHER (smaller Y).
 */
export function computeCockpitHorizonY(
  viewHeight: number,
  carPitchAngle: number,
  suspensionBouncePx = 0
): number {
  const baseHorizon = viewHeight * 0.43;
  // Clamp pitch effect gracefully so flips remain readable without completely losing the road
  const clampedPitch = Math.max(-1.05, Math.min(1.05, carPitchAngle));
  const pitchShift = -Math.sin(clampedPitch) * (viewHeight * 0.34);
  return baseHorizon + pitchShift + suspensionBouncePx;
}

/**
 * Projects a world-space point ahead of the vehicle (`dz > 0` in world px) and at
 * vertical delta `worldDy` (`targetY - eyeWorldY`, in Y-down coordinates) into
 * cockpit pseudo-3D screen coordinates.
 */
export function projectForwardSample(
  dz: number,
  worldDy: number,
  carPitchAngle: number,
  focalLength: number,
  viewWidth: number,
  horizonY: number,
  baseRoadHalfWidthWorld = 185
): ProjectedPoint {
  if (dz <= 10) {
    return {
      screenY: horizonY + 1000,
      scale: 0,
      roadHalfWidth: 0,
      visible: false,
    };
  }

  // Rotate the forward ray by the car's pitch angle so climbing/descending aligns cleanly
  const clampedPitch = Math.max(-0.95, Math.min(0.95, carPitchAngle));
  const cosP = Math.cos(clampedPitch);
  const sinP = Math.sin(clampedPitch);

  // Forward depth along camera optical axis & vertical offset perpendicular to optical axis
  const camZ = Math.max(14, dz * cosP + worldDy * sinP);
  const camY = -dz * sinP + worldDy * cosP;

  const scale = focalLength / camZ;
  const screenY = horizonY + camY * scale;

  // Responsive road half-width scaled gracefully for both desktop landscape and mobile portrait
  const widthFactor = Math.min(1.22, Math.max(0.76, viewWidth / 960));
  const roadHalfWidth = baseRoadHalfWidthWorld * scale * widthFactor;

  return {
    screenY,
    scale,
    roadHalfWidth,
    visible: camZ > 14 && Number.isFinite(screenY),
  };
}

/**
 * Computes dynamic steering wheel & driver hands animation from live 2D vehicle physics.
 */
export function computeSteeringWheelPose(params: {
  carPitchAngle: number;
  angularVel: number;
  speedKmh: number;
  throttle: number;
  braking: boolean;
  nitroActive: boolean;
  airborne: boolean;
  rearSuspensionExt: number;
  frontSuspensionExt: number;
  elapsedTime: number;
}): SteeringWheelPose {
  const {
    carPitchAngle,
    angularVel,
    speedKmh,
    throttle,
    braking,
    nitroActive,
    airborne,
    rearSuspensionExt,
    frontSuspensionExt,
    elapsedTime,
  } = params;

  const speedFactor = Math.min(1, speedKmh / 95);
  const roadRipple = airborne
    ? Math.sin(elapsedTime * 4.5) * 0.045
    : (Math.sin(elapsedTime * 13.5) * 0.04 + Math.cos(elapsedTime * 23.0) * 0.028) *
      (0.25 + speedFactor * 0.95);

  // Subtle counter-steer feel responding to pitch velocity, hill slope, and throttle/brake load
  const slopeSway = Math.sin(carPitchAngle) * 0.14;
  const pitchCorrection = Math.max(-0.28, Math.min(0.28, -angularVel * 0.085));
  const accelPull = throttle > 0.2 ? Math.sin(elapsedTime * 7.2) * 0.055 * throttle : 0;
  const brakeTug = braking ? -0.075 : 0;
  const nitroTremor = nitroActive ? Math.sin(elapsedTime * 48) * 0.045 : 0;

  const rotationRad = Math.max(
    -0.58,
    Math.min(0.58, slopeSway + pitchCorrection + roadRipple + accelPull + brakeTug + nitroTremor)
  );

  // Vertical bounce reflects suspension compression differential + engine idle hum
  const avgSusp = (rearSuspensionExt + frontSuspensionExt) * 0.5;
  const suspOffset = (22 - avgSusp) * 0.38;
  const engineHum = Math.sin(elapsedTime * 26) * (0.6 + throttle * 1.1 + (nitroActive ? 1.8 : 0));
  const bounceY = Math.max(-14, Math.min(16, suspOffset + engineHum));

  const shakeMag = (nitroActive ? 2.4 : 0) + (braking && speedFactor > 0.2 ? 1.1 : 0) + speedFactor * 0.7;
  const shakeX = Math.sin(elapsedTime * 54) * shakeMag;

  const gripTension = Math.min(
    1,
    (nitroActive ? 0.85 : 0) + (braking ? 0.55 : 0) + throttle * 0.35 + (airborne ? 0.4 : 0)
  );

  return {
    rotationRad,
    bounceY,
    shakeX,
    gripTension,
  };
}

/**
 * Computes a gentle deterministic lateral lane offset (in screen px) for coins in
 * cockpit view so coins form an inviting racing line weave instead of stacking
 * vertically into a flat center wall blocking the player's view.
 */
export function computeCoinCockpitLaneOffset(
  coinId: number,
  coinPhase: number,
  roadHalfWidthPx: number
): number {
  const safeHalfW = Math.max(0, roadHalfWidthPx);
  // Smooth S-curve lane drift bounded comfortably inside the inner 46% of the road
  const wave = Math.sin(coinId * 0.58 + coinPhase * 0.65);
  return wave * safeHalfW * 0.44;
}

/**
 * Computes suspension-driven vertical bounce and subtle roll impulse from live
 * wheel compression & chassis vertical velocity so the cockpit feels physically
 * attached to the vehicle's suspension over bumps and landings.
 */
export function computeCockpitSuspensionImpulse(params: {
  rearExtension: number;
  frontExtension: number;
  restExtension: number;
  vy: number;
  airborne: boolean;
}): { targetBounceY: number; targetRollRad: number } {
  const { rearExtension, frontExtension, restExtension, vy, airborne } = params;
  const avgExt = (rearExtension + frontExtension) * 0.5;
  const compression = restExtension - avgExt; // positive when compressed
  const asym = frontExtension - rearExtension;

  // Vertical jolt responds to both suspension compression and vertical velocity
  const rawBounce = compression * 0.62 + Math.max(-18, Math.min(18, vy * 0.022));
  const targetBounceY = Math.max(-18, Math.min(20, airborne ? rawBounce * 0.45 : rawBounce));

  // Subtle cabin roll feel from front/rear axle height difference
  const targetRollRad = Math.max(-0.045, Math.min(0.045, asym * 0.0018));

  return { targetBounceY, targetRollRad };
}

