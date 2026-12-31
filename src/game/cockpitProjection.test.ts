import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCockpitHorizonY,
  computeCockpitSuspensionImpulse,
  computeCoinCockpitLaneOffset,
  computeSteeringWheelPose,
  projectForwardSample,
} from './cockpitProjection';

test('cockpit horizon shifts down when climbing (nose up, negative pitch) and up when descending', () => {
  const level = computeCockpitHorizonY(900, 0);
  const climbing = computeCockpitHorizonY(900, -0.45);
  const descending = computeCockpitHorizonY(900, 0.45);

  assert.ok(climbing > level + 80, 'nose-up climb should drop horizon lower on screen');
  assert.ok(descending < level - 80, 'nose-down descent should raise horizon higher on screen');
});

test('pseudo-3D forward projection foreshortens distance and raises upcoming hills', () => {
  const horizonY = computeCockpitHorizonY(900, 0);
  const nearFlat = projectForwardSample(80, 60, 0, 540, 1440, horizonY);
  const farFlat = projectForwardSample(600, 60, 0, 540, 1440, horizonY);
  const farHillCrest = projectForwardSample(600, -90, 0, 540, 1440, horizonY);

  assert.equal(nearFlat.visible, true);
  assert.equal(farFlat.visible, true);
  assert.ok(nearFlat.scale > farFlat.scale * 4, 'near slice should project much larger than far slice');
  assert.ok(nearFlat.roadHalfWidth > farFlat.roadHalfWidth * 4, 'road should widen toward foreground');
  assert.ok(nearFlat.screenY > farFlat.screenY, 'flat ground should recede upward toward horizon');
  assert.ok(farHillCrest.screenY < farFlat.screenY, 'higher upcoming hill crest should project higher on screen');
});

test('steering wheel pose stays bounded and responds to nitro tremor and braking grip', () => {
  const idle = computeSteeringWheelPose({
    carPitchAngle: 0,
    angularVel: 0,
    speedKmh: 0,
    throttle: 0,
    braking: false,
    nitroActive: false,
    airborne: false,
    rearSuspensionExt: 22,
    frontSuspensionExt: 22,
    elapsedTime: 1.0,
  });

  const nitroRun = computeSteeringWheelPose({
    carPitchAngle: -0.35,
    angularVel: -2.2,
    speedKmh: 110,
    throttle: 1,
    braking: false,
    nitroActive: true,
    airborne: false,
    rearSuspensionExt: 12,
    frontSuspensionExt: 16,
    elapsedTime: 1.0,
  });

  assert.ok(Math.abs(idle.rotationRad) < 0.2);
  assert.ok(Math.abs(nitroRun.rotationRad) <= 0.58, 'wheel rotation should clamp to ergonomic range');
  assert.ok(nitroRun.gripTension > idle.gripTension + 0.5, 'nitro should increase driver grip tension');
});

test('cockpit coin lane offsets stay within inner road bounds and vary across consecutive coins', () => {
  const roadHalfW = 180;
  const offsets = [0, 1, 2, 3, 4, 5].map((id) =>
    computeCoinCockpitLaneOffset(id, id * 0.35, roadHalfW)
  );
  for (const ox of offsets) {
    assert.ok(Math.abs(ox) <= roadHalfW * 0.46, 'coin offset should stay comfortably on the road');
  }
  const uniqueRounded = new Set(offsets.map((o) => Math.round(o)));
  assert.ok(uniqueRounded.size >= 4, 'consecutive coins should spread gently instead of stacking vertically');
});

test('cockpit suspension impulse responds to compression and clamps cleanly on heavy landings', () => {
  const smooth = computeCockpitSuspensionImpulse({
    rearExtension: 24,
    frontExtension: 24,
    restExtension: 24,
    vy: 0,
    airborne: false,
  });
  const heavyLanding = computeCockpitSuspensionImpulse({
    rearExtension: 8,
    frontExtension: 12,
    restExtension: 24,
    vy: 520,
    airborne: false,
  });

  assert.equal(smooth.targetBounceY, 0);
  assert.equal(smooth.targetRollRad, 0);
  assert.ok(heavyLanding.targetBounceY > 10 && heavyLanding.targetBounceY <= 20);
  assert.ok(Math.abs(heavyLanding.targetRollRad) > 0 && Math.abs(heavyLanding.targetRollRad) <= 0.045);
});

test('CockpitRenderer renders cleanly without throwing across all 10 biomes and 7 vehicles at 640x360', async () => {
  const { CockpitRenderer } = await import('./cockpitRenderer');
  const { GameSimulation } = await import('./physics');
  const { BIOME_ORDER, VEHICLE_ORDER, createDefaultUpgrades } = await import('./progression');

  const noop = () => {};
  const gradStub = { addColorStop: noop };
  const mockCtx = {
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    globalAlpha: 1,
    font: '12px sans-serif',
    textAlign: 'center',
    textBaseline: 'middle',
    lineCap: 'butt',
    lineJoin: 'miter',
    shadowColor: 'transparent',
    shadowBlur: 0,
    shadowOffsetX: 0,
    shadowOffsetY: 0,
    globalCompositeOperation: 'source-over',
    save: noop,
    restore: noop,
    translate: noop,
    rotate: noop,
    scale: noop,
    transform: noop,
    setTransform: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    quadraticCurveTo: noop,
    bezierCurveTo: noop,
    arc: noop,
    ellipse: noop,
    rect: noop,
    roundRect: noop,
    fill: noop,
    stroke: noop,
    fillRect: noop,
    strokeRect: noop,
    clearRect: noop,
    fillText: noop,
    strokeText: noop,
    clip: noop,
    setLineDash: noop,
    createPattern: () => null,
    createLinearGradient: () => gradStub,
    createRadialGradient: () => gradStub,
  } as unknown as CanvasRenderingContext2D;

  const cockpit = new CockpitRenderer();
  for (const biomeId of BIOME_ORDER) {
    const vehicleId = VEHICLE_ORDER[BIOME_ORDER.indexOf(biomeId) % VEHICLE_ORDER.length];
    const sim = new GameSimulation(biomeId, vehicleId, createDefaultUpgrades(), 'nitro', {
      nitro: 1,
      magnet: 1,
      glider: 1,
    });
    sim.step(1 / 60, { gas: true, brake: false, nitro: false });
    assert.doesNotThrow(() => {
      cockpit.render(mockCtx, sim, 640, 360, 1 / 60, {
        graphicsQuality: 'high',
        screenShake: true,
      });
    }, `cockpit render threw for biome=${biomeId}, vehicle=${vehicleId}`);
  }
});

