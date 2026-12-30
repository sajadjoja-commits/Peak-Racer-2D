import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSimulation } from './physics';
import { BIOME_ORDER, createDefaultUpgrades } from './progression';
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

test('computeVictoryCamera pulls back smoothly and advances vehicle toward horizon', () => {
  const start = computeVictoryCamera(0);
  const mid = computeVictoryCamera(0.5);
  const end = computeVictoryCamera(1);

  assert.equal(start.progress, 0);
  assert.equal(end.progress, 1);
  assert.ok(mid.pullback > start.pullback && end.pullback >= mid.pullback);
  assert.ok(mid.vehicleDepth > start.vehicleDepth && end.vehicleDepth > mid.vehicleDepth);
  assert.ok(mid.letterboxRatio > 0.05, 'letterbox bars should be visible mid-cutscene');
  assert.equal(start.letterboxRatio, 0, 'letterbox should ease in from 0');
  assert.equal(end.letterboxRatio, 0, 'letterbox should ease out cleanly at end');
});

test('renderVictoryCutscene renders cleanly across all 7 stage biomes and quality levels', () => {
  const ctx = createMockCanvasContext();

  for (const biomeId of BIOME_ORDER) {
    const sim = new GameSimulation(biomeId, 'desert_beast', createDefaultUpgrades(), 'nitro', {
      nitro: 1,
      magnet: 1,
      glider: 1,
    });
    for (const quality of ['low', 'medium', 'high'] as const) {
      assert.doesNotThrow(() => {
        renderVictoryCutscene(ctx, sim, 800, 400, 0.45, 2.2, quality);
      }, `cutscene failed for biome=${biomeId} quality=${quality}`);
    }
  }
});
