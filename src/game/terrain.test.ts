import test from 'node:test';
import assert from 'node:assert/strict';
import { PIXELS_PER_METER, TerrainWorld, VEHICLE_START_X } from './terrain';

test('opening plateau is gentle and smooth near start', () => {
  const world = new TerrainWorld('highlands');
  const h0 = world.getSurfaceHeight(0);
  const h1 = world.getSurfaceHeight(100);
  const h2 = world.getSurfaceHeight(200);
  assert.ok(Math.abs(h1 - h0) < 12, 'opening 100px should be gentle');
  assert.ok(Math.abs(h2 - h1) < 12, 'opening 200px should be gentle');
  assert.ok(world.getDifficulty(0) < 0.05);
  assert.ok(world.getDifficulty(700 * PIXELS_PER_METER) > 0.85);
});

test('surface normal is unit-length and points upward (ny < 0 in Y-down space)', () => {
  const world = new TerrainWorld('forest');
  world.ensureGenerated(15000);
  for (let x = 0; x <= 12000; x += 350) {
    const n = world.getSurfaceNormal(x);
    const len = Math.hypot(n.nx, n.ny);
    assert.ok(Math.abs(len - 1) < 1e-4, `normal at x=${x} should be unit length`);
    assert.ok(n.ny < -0.2, `normal at x=${x} should point upward`);
  }
});

test('bridges span carved ravines cleanly and never overlap finish line', () => {
  const world = new TerrainWorld('desert');
  world.ensureGenerated(world.finishX + 1200);
  assert.ok(world.bridges.length >= 2, 'should generate multiple bridges');
  const firstBridge = world.bridges[0];
  const midX = (firstBridge.startX + firstBridge.endX) / 2;
  const deckY = world.getSurfaceHeight(midX);
  const ravineY = world.getGroundHeight(midX);
  assert.ok(ravineY > deckY + 60, 'ground below bridge should be carved deeper than bridge deck');

  for (const b of world.bridges) {
    const overlapsFinish =
      b.startX <= world.finishX + 360 && b.endX >= world.finishX - 360;
    assert.equal(overlapsFinish, false, 'bridges must stay clear of finish line straight');
  }
});

test('Arab cities (Baghdad, Dubai, Kurdistan) spawn iconic props, Rare Gems, and 1400m snow finish', () => {
  const baghdad = new TerrainWorld('baghdad');
  baghdad.ensureGenerated(24000);
  assert.equal(baghdad.stageLengthMeters, 900);
  assert.ok(
    baghdad.props.some((p) => p.type === 'palm'),
    'Baghdad should spawn date palm props'
  );
  assert.ok(
    baghdad.props.some((p) => p.type === 'arch'),
    'Baghdad should spawn heritage arch props'
  );
  assert.ok(baghdad.gems.length >= 1, 'track should still spawn Rare Gems along high crests');
  assert.ok(baghdad.gems.length <= 3, 'Rare Gems should remain scarce across a 900m track');

  const dubai = new TerrainWorld('dubai');
  dubai.ensureGenerated(16000);
  assert.equal(dubai.stageLengthMeters, 1100);
  assert.ok(
    dubai.props.some((p) => p.type === 'lamp'),
    'Dubai should spawn highway streetlamps'
  );

  const kurdistan = new TerrainWorld('kurdistan');
  kurdistan.ensureGenerated(16000);
  assert.equal(kurdistan.stageLengthMeters, 1250);
  assert.ok(
    kurdistan.props.some((p) => p.type === 'pine') && kurdistan.props.some((p) => p.type === 'rock'),
    'Kurdistan mountains should spawn pines and alpine boulders'
  );

  const snow = new TerrainWorld('snow');
  assert.equal(snow.stageLengthMeters, 1400);
  assert.equal(snow.finishX, VEHICLE_START_X + 1400 * PIXELS_PER_METER);
  const beforeFinish = snow.getSurfaceHeight(snow.finishX - 60);
  const atFinish = snow.getSurfaceHeight(snow.finishX);
  const afterFinish = snow.getSurfaceHeight(snow.finishX + 60);
  assert.ok(Math.abs(atFinish - beforeFinish) < 25, 'approach to finish line should be smooth');
  assert.ok(Math.abs(afterFinish - atFinish) < 25, 'runoff after finish line should be smooth');
});

test('Endless mode disables finish line and Time Attack spawns periodic +10s Checkpoint Gates', () => {
  const endless = new TerrainWorld('highlands', undefined, 'endless');
  endless.ensureGenerated(30000);
  assert.equal(endless.hasFinishLine, false, 'Endless mode must not have a finish line');
  assert.equal(endless.checkpoints.length, 0, 'Endless mode does not spawn Time Attack checkpoints');

  const timeAttack = new TerrainWorld('baghdad', undefined, 'time_attack');
  timeAttack.ensureGenerated(24000);
  assert.equal(timeAttack.hasFinishLine, false, 'Time Attack runs indefinitely across checkpoints');
  assert.ok(timeAttack.checkpoints.length >= 4, 'Time Attack should spawn periodic checkpoints');
  assert.equal(timeAttack.checkpoints[0].bonusSeconds, 10, 'checkpoints should award +10s');
});

test('fuel cans and rare gems spawn at reduced strategic intervals (~215-255m fuel, ~450-600m gems)', () => {
  const world = new TerrainWorld('highlands');
  world.ensureGenerated(36000);
  assert.ok(world.fuelCans.length >= 4, 'should generate fuel cans across track');
  for (let i = 1; i < world.fuelCans.length; i++) {
    const deltaMeters = (world.fuelCans[i].x - world.fuelCans[i - 1].x) / PIXELS_PER_METER;
    assert.ok(
      deltaMeters >= 210 && deltaMeters <= 260,
      `fuel spacing ${deltaMeters.toFixed(1)}m should be between 210m and 260m`
    );
  }
  assert.ok(world.gems.length >= 2, 'should spawn Rare Gems over long runs');
  for (let i = 1; i < world.gems.length; i++) {
    const deltaMeters = (world.gems[i].x - world.gems[i - 1].x) / PIXELS_PER_METER;
    assert.ok(
      deltaMeters >= 440 && deltaMeters <= 610,
      `gem spacing ${deltaMeters.toFixed(1)}m should be between 440m and 610m`
    );
  }
});

test('Snow stage slopes are smoothed for fair hill climbing', () => {
  const snow = new TerrainWorld('snow');
  snow.ensureGenerated(26000);
  let maxSlope = 0;
  for (let x = 200; x <= 20000; x += 60) {
    const { slope } = snow.getSurfaceNormal(x);
    maxSlope = Math.max(maxSlope, Math.abs(slope));
  }
  assert.ok(
    maxSlope < 1.15,
    `Snow stage max slope (${maxSlope.toFixed(2)}) should stay climbable without vertical walls`
  );
});

test('New worlds (Cairo, Volcano, Tokyo) spawn iconic props and smooth finish runoffs', () => {
  const cairo = new TerrainWorld('cairo');
  cairo.ensureGenerated(20000);
  assert.equal(cairo.stageLengthMeters, 1500);
  assert.ok(
    cairo.props.some((p) => p.type === 'obelisk'),
    'Cairo should spawn Egyptian obelisk props'
  );

  const volcano = new TerrainWorld('volcano');
  volcano.ensureGenerated(20000);
  assert.equal(volcano.stageLengthMeters, 1650);
  assert.ok(
    volcano.props.some((p) => p.type === 'lava_vent'),
    'Volcano should spawn lava vent props'
  );

  const tokyo = new TerrainWorld('tokyo');
  tokyo.ensureGenerated(22000);
  assert.equal(tokyo.stageLengthMeters, 1800);
  assert.ok(
    tokyo.props.some((p) => p.type === 'torii'),
    'Tokyo should spawn crimson Torii shrine gates'
  );
  const before = tokyo.getSurfaceHeight(tokyo.finishX - 60);
  const atFinish = tokyo.getSurfaceHeight(tokyo.finishX);
  assert.ok(Math.abs(atFinish - before) < 25, 'Tokyo finish line approach should be smooth');
});

