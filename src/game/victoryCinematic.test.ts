import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSimulation } from './physics';
import { BIOME_ORDER, createDefaultUpgrades, VEHICLES } from './progression';
import type { VehicleId } from './types';
import {
  computeVictoryCamera,
  renderVictoryCutscene,
  VICTORY_CUTSCENE_DURATION,
} from './victoryCinematic';

function createMockCanvasContext(): CanvasRenderingContext2D {
  const noop = () => {};
  const gradStub = { addColorStop: noop };
  const mock: Record<string, unknown> = {
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    globalAlpha: 1,
    font: '12px sans-serif',
    textAlign: 'center',
    textBaseline: 'middle',
    lineCap: 'butt',
    lineJoin: 'miter',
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
    createLinearGradient: () => gradStub,
    createRadialGradient: () => gradStub,
  };
  return mock as unknown as CanvasRenderingContext2D;
}

test('victory cutscene duration stays within 3.5s - 4.5s cinematic window', () => {
  assert.ok(
    VICTORY_CUTSCENE_DURATION >= 3.5 && VICTORY_CUTSCENE_DURATION <= 4.5,
    `expected 3.5s..4.5s duration, got ${VICTORY_CUTSCENE_DURATION}`
  );
});

test('computeVictoryCamera choreographs 3 cinematic acts with sweeping orbit, crane lift, and drift', () => {
  const start = computeVictoryCamera(0);
  const act1 = computeVictoryCamera(0.15);
  const mid = computeVictoryCamera(0.5);
  const end = computeVictoryCamera(1);

  assert.equal(start.progress, 0);
  assert.equal(end.progress, 1);
  assert.equal(act1.act, 1);
  assert.equal(mid.act, 2);
  assert.equal(end.act, 3);

  assert.ok(mid.pullback > start.pullback && end.pullback >= mid.pullback);
  assert.ok(mid.vehicleDepth > start.vehicleDepth && end.vehicleDepth > mid.vehicleDepth);
  assert.ok(mid.cameraHeight > start.cameraHeight && end.cameraHeight > mid.cameraHeight);
  assert.ok(start.orbitX < 0 && mid.orbitX > 0, 'camera should orbit laterally across the highway');
  assert.ok(Math.abs(mid.driftYaw) > 0.05 || Math.abs(computeVictoryCamera(0.38).driftYaw) > 0.1, 'vehicle should carve celebratory power-slide drift');
  assert.ok(mid.letterboxRatio > 0.05, 'letterbox bars should be visible mid-cutscene');
  assert.equal(start.letterboxRatio, 0, 'letterbox should ease in from 0');
  assert.equal(end.letterboxRatio, 0, 'letterbox should ease out cleanly at end');
});

test('renderVictoryCutscene renders cleanly across all 7 stage biomes, vehicles, acts, and quality levels', () => {
  const ctx = createMockCanvasContext();
  const vehicleIds = Object.keys(VEHICLES) as VehicleId[];
  const progressBeats = [0.05, 0.22, 0.52, 0.86];

  for (const biomeId of BIOME_ORDER) {
    const vehicleId = vehicleIds[BIOME_ORDER.indexOf(biomeId) % vehicleIds.length];
    const sim = new GameSimulation(biomeId, vehicleId, createDefaultUpgrades(), 'nitro', {
      nitro: 1,
      magnet: 1,
      glider: 1,
    });
    for (const quality of ['low', 'medium', 'high'] as const) {
      for (const p of progressBeats) {
        assert.doesNotThrow(() => {
          renderVictoryCutscene(ctx, sim, 1280, 720, p, p * VICTORY_CUTSCENE_DURATION, quality);
        }, `cutscene failed for biome=${biomeId} vehicle=${vehicleId} quality=${quality} p=${p}`);
      }
    }
  }
});
