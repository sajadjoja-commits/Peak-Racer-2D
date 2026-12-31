import { BIOMES } from './progression';
import type {
  BiomeId,
  BoostRamp,
  BreakableCrate,
  BridgeSpan,
  CheckpointGate,
  CoinEntity,
  FallingBoulder,
  FuelCanEntity,
  GameMode,
  GemEntity,
  LavaGeyser,
  RiverHazard,
  TerrainProp,
} from './types';

export const PIXELS_PER_METER = 26;
export const START_X = 0;
export const VEHICLE_START_X = 40;
export const TIME_ATTACK_CHECKPOINT_SPACING_METERS = 165;

function hash1D(n: number, seed: number): number {
  const s = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function valueNoise1D(x: number, seed: number): number {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  const a = hash1D(i, seed) * 2 - 1;
  const b = hash1D(i + 1, seed) * 2 - 1;
  return a + (b - a) * u;
}

export class TerrainWorld {
  readonly seed: number;
  readonly biomeId: BiomeId;
  readonly gameMode: GameMode;
  readonly hasFinishLine: boolean;
  readonly stageLengthMeters: number;
  readonly finishX: number;
  readonly bridges: BridgeSpan[] = [];
  readonly rivers: RiverHazard[] = [];
  readonly boulders: FallingBoulder[] = [];
  readonly lavaGeysers: LavaGeyser[] = [];
  readonly coins: CoinEntity[] = [];
  readonly gems: GemEntity[] = [];
  readonly checkpoints: CheckpointGate[] = [];
  readonly fuelCans: FuelCanEntity[] = [];
  readonly boostRamps: BoostRamp[] = [];
  readonly crates: BreakableCrate[] = [];
  readonly props: TerrainProp[] = [];

  private generatedUntilX = -600;
  private nextBridgeIndex = 0;
  private nextRiverMeter = 68;
  private nextBoulderMeter = 96;
  private nextLavaMeter = 138;
  private nextFuelMeter = 215;
  private nextCoinClusterMeter = 14;
  private nextGemMeter = 420;
  private nextBoostRampMeter = 72;
  private nextCrateMeter = 44;
  private nextCheckpointIndex = 1;
  private nextPropX = -320;
  private nextEntityId = 1;

  constructor(biomeId: BiomeId, seed?: number, gameMode: GameMode = 'stages') {
    this.biomeId = biomeId;
    this.gameMode = gameMode;
    this.hasFinishLine = gameMode === 'stages' || gameMode === 'hazards';
    const biomeCfg = BIOMES[biomeId];
    this.stageLengthMeters = biomeCfg.stageLengthMeters;
    this.finishX = this.hasFinishLine
      ? VEHICLE_START_X + this.stageLengthMeters * PIXELS_PER_METER
      : Number.POSITIVE_INFINITY;
    if (gameMode !== 'hazards') {
      this.nextRiverMeter = 155;
      this.nextBoulderMeter = 185;
      this.nextLavaMeter = biomeId === 'volcano' ? 105 : 999999;
    }

    const biomeSeeds: Record<BiomeId, number> = {
      highlands: 1047,
      desert: 4391,
      baghdad: 7213,
      forest: 2819,
      dubai: 8837,
      kurdistan: 5479,
      snow: 6151,
      cairo: 3347,
      volcano: 9127,
      tokyo: 5099,
    };
    this.seed = seed ?? biomeSeeds[biomeId];
    this.ensureGenerated(5200);
  }

  /**
   * Returns difficulty factor from 0 (gentle opening) to 1.25 (extreme endless/alpine climbs)
   */
  getDifficulty(x: number): number {
    const meters = Math.max(0, x / PIXELS_PER_METER);
    const biomeBias = BIOMES[this.biomeId].difficultyBias;
    const baseRamp = smoothstep(32, 720, meters);
    const endlessExtra =
      this.gameMode === 'endless' ? smoothstep(500, 1800, meters) * 0.28 : 0;
    const biased = baseRamp * (1 + biomeBias * 0.65) + biomeBias * smoothstep(25, 160, meters) * 0.32;
    return Math.min(1.25, biased + endlessExtra);
  }

  /**
   * Raw natural earth/rock height (includes carved ravines underneath bridges).
   * Screen Y-down convention: smaller/more negative Y = higher hill.
   */
  getGroundHeight(x: number): number {
    if (x <= -120) {
      const back = Math.min(400, -120 - x);
      return -back * 0.42;
    }

    const introBlend = smoothstep(200, 1180, x);
    if (introBlend <= 0.0001) {
      return Math.sin(x * 0.004) * 3;
    }

    const meters = Math.max(0, x / PIXELS_PER_METER);
    const diff = this.getDifficulty(x);

    const freqMap: Record<BiomeId, number> = {
      highlands: 1.0,
      desert: 0.88,
      baghdad: 0.96,
      forest: 1.08,
      dubai: 0.94,
      kurdistan: 1.12,
      snow: 0.94,
      cairo: 0.91,
      volcano: 1.16,
      tokyo: 0.97,
    };
    const ampMap: Record<BiomeId, number> = {
      highlands: 1.04,
      desert: 1.14,
      baghdad: 1.12,
      forest: 1.1,
      dubai: 1.18,
      kurdistan: 1.26,
      snow: 1.06,
      cairo: 1.16,
      volcano: 1.28,
      tokyo: 1.2,
    };
    const freqScale = freqMap[this.biomeId];
    const ampScale = ampMap[this.biomeId];

    // Macro elevation: deeper valleys and steeper summits that reward engine/AWD upgrades
    const macro =
      (Math.sin(x * 0.00098 * freqScale + this.seed * 0.13) * (66 + diff * 145) +
        valueNoise1D(x * 0.00074 * freqScale, this.seed + 11) * (62 + diff * 138)) *
      ampScale;

    // Mid-scale hills (core hill-climb rhythm & momentum tests)
    const mid =
      (Math.sin(x * 0.00295 * freqScale + this.seed * 0.37) * (30 + diff * 60) +
        valueNoise1D(x * 0.00235 * freqScale, this.seed + 31) * (26 + diff * 54)) *
      ampScale;

    // Rolling bumps & suspension ripples (softer snow/highway cushion on Snow & Tokyo)
    const bumpScale = this.biomeId === 'snow' ? 0.72 : this.biomeId === 'tokyo' ? 0.62 : 1.0;
    const bumps =
      (valueNoise1D(x * 0.0076 * freqScale, this.seed + 71) * (8 + diff * 23) +
        Math.sin(x * 0.0158 * freqScale + this.seed) * (2.8 + diff * 8.2)) *
      bumpScale;

    // Periodic sculpted launch ramps every ~148m after 80m
    let rampLift = 0;
    if (meters > 80) {
      const cycle = 148;
      const localM = ((meters - 80) % cycle + cycle) % cycle;
      if (localM > 38 && localM < 70) {
        const t = (localM - 38) / 32;
        const shape = t < 0.65 ? smoothstep(0, 0.65, t) : 1 - smoothstep(0.65, 1, t);
        rampLift = -shape * (28 + diff * 46);
      }
    }

    let h = (macro + mid + bumps + rampLift) * introBlend;

    // Smooth, celebratory level finish straight around the checkered archway (Stages mode only)
    if (this.hasFinishLine) {
      const distToFinish = Math.abs(x - this.finishX);
      if (distToFinish < 340) {
        const flatFactor = 1 - smoothstep(140, 340, distToFinish);
        const targetFinishY = -12;
        h = h * (1 - flatFactor) + targetFinishY * flatFactor;
      }
    }

    // Carve ravines under generated bridges
    for (let i = 0; i < this.bridges.length; i++) {
      const b = this.bridges[i];
      if (x > b.startX - 50 && x < b.endX + 50) {
        const t = (x - b.startX) / (b.endX - b.startX);
        if (t >= 0 && t <= 1) {
          const carve = Math.sin(t * Math.PI);
          h += carve * carve * b.valleyDepth;
        }
      }
    }

    // Carve shallow smooth river beds for flowing river crossings
    for (let i = 0; i < this.rivers.length; i++) {
      const r = this.rivers[i];
      if (x >= r.startX && x <= r.endX) {
        const t = (x - r.startX) / (r.endX - r.startX);
        const dip = Math.sin(t * Math.PI);
        h += dip * dip * r.depth;
      }
    }

    return h;
  }

  /**
   * Active drivable surface height (bridge deck if over an intact bridge plank, otherwise ground height).
   */
  getSurfaceHeight(x: number): number {
    for (let i = 0; i < this.bridges.length; i++) {
      const b = this.bridges[i];
      if (x >= b.startX && x <= b.endX) {
        const t = (x - b.startX) / (b.endX - b.startX);
        const collapseProg = b.collapseProgress ?? 0;
        // Once planks behind progress wave have collapsed, deck drops away into the canyon!
        if (b.collapsing && collapseProg > 0.04 && t < collapseProg - 0.1) {
          const fallDrop = Math.min(1, (collapseProg - 0.1 - t) * 5.2);
          const linearY = b.startY + (b.endY - b.startY) * t;
          const groundY = this.getGroundHeight(x);
          return linearY + (groundY - linearY) * fallDrop;
        }
        const linearY = b.startY + (b.endY - b.startY) * t;
        const style = BIOMES[this.biomeId].bridgeStyle;
        const baseCat = style === 'wood' ? 9 : style === 'stone' ? -4 : -2;
        const sag = Math.sin(t * Math.PI) * (baseCat + b.sagOffset * (style === 'wood' ? 1 : 0.35));
        return linearY + sag;
      }
    }
    return this.getGroundHeight(x);
  }

  getBridgeAt(x: number): BridgeSpan | null {
    for (let i = 0; i < this.bridges.length; i++) {
      const b = this.bridges[i];
      if (x >= b.startX && x <= b.endX) {
        return b;
      }
    }
    return null;
  }

  getRiverAt(x: number): RiverHazard | null {
    for (let i = 0; i < this.rivers.length; i++) {
      const r = this.rivers[i];
      if (x >= r.startX && x <= r.endX) {
        return r;
      }
    }
    return null;
  }

  getSurfaceNormal(x: number): { nx: number; ny: number; slope: number } {
    const eps = 4;
    const hL = this.getSurfaceHeight(x - eps);
    const hR = this.getSurfaceHeight(x + eps);
    const dx = eps * 2;
    const dy = hR - hL;
    const len = Math.hypot(dx, dy) || 1;
    return {
      nx: dy / len,
      ny: -dx / len,
      slope: dy / dx,
    };
  }

  ensureGenerated(targetX: number): void {
    const horizonX = Math.max(targetX + 2600, this.generatedUntilX);
    if (horizonX <= this.generatedUntilX) return;

    // 1. Bridges (collapsing rickety bridges in Hazards mode and alternating bridges in regular modes)
    const isHazardMode = this.gameMode === 'hazards';
    while (true) {
      const bridgeMeter = (isHazardMode ? 125 : 215) + this.nextBridgeIndex * (isHazardMode ? 195 : 285);
      const startX = bridgeMeter * PIXELS_PER_METER;
      if (startX > horizonX) break;
      const spanMeters = 12 + Math.floor(hash1D(this.nextBridgeIndex, this.seed + 501) * 5);
      const endX = startX + spanMeters * PIXELS_PER_METER;
      const overlapsFinish =
        this.hasFinishLine && endX > this.finishX - 240 && startX < this.finishX + 240;
      if (!overlapsFinish) {
        const startY = this.getGroundHeight(startX);
        const endY = this.getGroundHeight(endX);
        const collapsing = isHazardMode || this.nextBridgeIndex % 2 === 1;
        this.bridges.push({
          id: this.nextEntityId++,
          startX,
          endX,
          startY,
          endY,
          valleyDepth: 140 + hash1D(this.nextBridgeIndex, this.seed + 517) * 58,
          sagOffset: 0,
          collapsing,
          collapseTriggered: false,
          collapseProgress: 0,
        });
      }
      this.nextBridgeIndex++;
    }

    // 2. Fuel cans at reduced, strategic intervals (215m - 255m)
    while (this.nextFuelMeter * PIXELS_PER_METER <= horizonX) {
      const fx = this.nextFuelMeter * PIXELS_PER_METER;
      const fy = this.getSurfaceHeight(fx) - 28;
      this.fuelCans.push({
        id: this.nextEntityId++,
        x: fx,
        y: fy,
        collected: false,
        bobPhase: hash1D(this.nextFuelMeter, this.seed + 88) * Math.PI * 2,
      });
      const stepMeters =
        215 + Math.round(hash1D(this.nextFuelMeter, this.seed + 91) * 40);
      this.nextFuelMeter += stepMeters;
    }

    // 3. Rare Gems genuinely scarce above high crests & jumps (every 450m - 600m)
    while (this.nextGemMeter * PIXELS_PER_METER <= horizonX) {
      const gx = this.nextGemMeter * PIXELS_PER_METER;
      const nearFinish = this.hasFinishLine && Math.abs(gx - this.finishX) < 160;
      if (!nearFinish) {
        const surfaceY = this.getSurfaceHeight(gx);
        const gy = surfaceY - 82 - hash1D(this.nextGemMeter, this.seed + 911) * 34;
        this.gems.push({
          id: this.nextEntityId++,
          x: gx,
          y: gy,
          baseY: gy,
          collected: false,
          phase: hash1D(this.nextGemMeter, this.seed + 929) * Math.PI * 2,
        });
      }
      this.nextGemMeter += 450 + Math.round(hash1D(this.nextGemMeter, this.seed + 947) * 150);
    }

    // 4. Time Attack glowing Checkpoint Gates (every 165m)
    if (this.gameMode === 'time_attack') {
      while (
        VEHICLE_START_X +
          this.nextCheckpointIndex * TIME_ATTACK_CHECKPOINT_SPACING_METERS * PIXELS_PER_METER <=
        horizonX
      ) {
        const meters = this.nextCheckpointIndex * TIME_ATTACK_CHECKPOINT_SPACING_METERS;
        const cx = VEHICLE_START_X + meters * PIXELS_PER_METER;
        this.checkpoints.push({
          id: this.nextEntityId++,
          index: this.nextCheckpointIndex,
          x: cx,
          meters,
          bonusSeconds: 10,
          passed: false,
        });
        this.nextCheckpointIndex++;
      }
    }

    // 5. Coin arcs along hills, bridges, and jump trajectories
    while (this.nextCoinClusterMeter * PIXELS_PER_METER <= horizonX) {
      const clusterM = this.nextCoinClusterMeter;
      const startX = clusterM * PIXELS_PER_METER;
      const r = hash1D(clusterM, this.seed + 203);
      const count = 4 + Math.floor(r * 4);
      const spacing = 46;
      const isJumpArc = hash1D(clusterM, this.seed + 229) > 0.58;
      const arcBoost = isJumpArc ? 58 + hash1D(clusterM, this.seed + 241) * 44 : 10;

      let baseVal: 5 | 25 | 100 | 500 = 5;
      if (clusterM > 520) baseVal = 100;
      else if (clusterM > 200) baseVal = 25;

      for (let i = 0; i < count; i++) {
        const cx = startX + i * spacing;
        const t = count > 1 ? i / (count - 1) : 0.5;
        const arch = Math.sin(t * Math.PI) * arcBoost;
        const surfaceY = this.getSurfaceHeight(cx);
        const cy = surfaceY - 30 - arch;

        let val: 5 | 25 | 100 | 500 = baseVal;
        if (i === Math.floor(count / 2)) {
          if (clusterM > 420 && isJumpArc) val = 500;
          else if (clusterM > 140 && isJumpArc) val = 100;
          else if (clusterM > 40) val = 25;
        }

        const nearFuel = this.fuelCans.some((fc) => Math.abs(fc.x - cx) < 55);
        if (!nearFuel) {
          this.coins.push({
            id: this.nextEntityId++,
            x: cx,
            y: cy,
            baseY: cy,
            value: val,
            collected: false,
            magnetized: false,
            phase: i * 0.45 + clusterM * 0.1,
          });
        }
      }

      const gapMeters = 20 + Math.round(hash1D(clusterM, this.seed + 277) * 18);
      this.nextCoinClusterMeter += gapMeters;
    }

    // 6. Roadside environmental props (biome-specific: palms, streetlamps, arches, pines, cacti, rocks)
    while (this.nextPropX <= horizonX) {
      const px = this.nextPropX;
      const inBridge = this.getBridgeAt(px) !== null;
      const nearFinish = this.hasFinishLine && Math.abs(px - this.finishX) < 110;
      if (!inBridge && !nearFinish) {
        const h = hash1D(px * 0.01, this.seed + 701);
        const meters = px / PIXELS_PER_METER;
        let type: TerrainProp['type'] = 'bush';
        if (this.biomeId === 'desert') {
          if (h < 0.48) type = 'cactus';
          else if (h < 0.78) type = 'rock';
          else type = 'bush';
        } else if (this.biomeId === 'baghdad') {
          if (h < 0.48) type = 'palm';
          else if (h < 0.68) type = 'arch';
          else if (h < 0.86) type = 'bush';
          else type = 'rock';
        } else if (this.biomeId === 'dubai') {
          if (h < 0.48) type = 'lamp';
          else if (h < 0.82) type = 'palm';
          else type = 'rock';
        } else if (this.biomeId === 'kurdistan') {
          if (h < 0.42) type = 'pine';
          else if (h < 0.72) type = 'rock';
          else if (h < 0.9) type = 'bush';
          else type = 'flower';
        } else if (this.biomeId === 'cairo') {
          if (h < 0.38) type = 'obelisk';
          else if (h < 0.72) type = 'palm';
          else if (h < 0.88) type = 'arch';
          else type = 'rock';
        } else if (this.biomeId === 'volcano') {
          if (h < 0.56) type = 'lava_vent';
          else type = 'rock';
        } else if (this.biomeId === 'tokyo') {
          if (h < 0.46) type = 'torii';
          else if (h < 0.86) type = 'lamp';
          else type = 'rock';
        } else {
          if (h < 0.38) type = 'pine';
          else if (h < 0.65) type = 'bush';
          else if (h < 0.85) type = 'rock';
          else type = 'flower';
        }

        if (meters > 80) {
          const localM = ((meters - 80) % 148 + 148) % 148;
          if (localM > 34 && localM < 42) {
            type = 'chevron';
          }
        }

        this.props.push({
          x: px,
          type,
          scale: 0.72 + hash1D(px * 0.017, this.seed + 733) * 0.62,
          seed: hash1D(px * 0.023, this.seed + 757),
        });
      }
      this.nextPropX += 85 + hash1D(px * 0.013, this.seed + 787) * 125;
    }

    // 6b. Interactive Boost Ramps (neon turbo jump pads aligned along slopes)
    while (this.nextBoostRampMeter * PIXELS_PER_METER <= horizonX) {
      const rx = this.nextBoostRampMeter * PIXELS_PER_METER;
      const inBridge = this.getBridgeAt(rx) !== null;
      const nearFinish = this.hasFinishLine && Math.abs(rx - this.finishX) < 220;
      const nearFuel = this.fuelCans.some((fc) => Math.abs(fc.x - rx) < 85);
      if (!inBridge && !nearFinish && !nearFuel) {
        const ry = this.getSurfaceHeight(rx);
        const norm = this.getSurfaceNormal(rx);
        const slopeAngle = Math.atan2(norm.nx, -norm.ny);
        this.boostRamps.push({
          id: this.nextEntityId++,
          x: rx,
          y: ry,
          width: 92,
          angle: Math.max(-0.55, Math.min(0.45, slopeAngle - 0.06)),
          cooldown: 0,
          flashTimer: 0,
        });
      }
      const rampGap = 105 + Math.round(hash1D(this.nextBoostRampMeter, this.seed + 863) * 38);
      this.nextBoostRampMeter += rampGap;
    }

    // 6c. Breakable Wooden/Supply Crates & Nitro Barrels along the track
    while (this.nextCrateMeter * PIXELS_PER_METER <= horizonX) {
      const cx = this.nextCrateMeter * PIXELS_PER_METER;
      const inBridge = this.getBridgeAt(cx) !== null;
      const nearFinish = this.hasFinishLine && Math.abs(cx - this.finishX) < 160;
      const nearFuel = this.fuelCans.some((fc) => Math.abs(fc.x - cx) < 70);
      const nearRamp = this.boostRamps.some((rp) => Math.abs(rp.x - cx) < 110);
      if (!inBridge && !nearFinish && !nearFuel && !nearRamp) {
        const roll = hash1D(this.nextCrateMeter, this.seed + 911);
        const kind: BreakableCrate['kind'] =
          roll < 0.48 ? 'wood' : roll < 0.8 ? 'supply' : 'barrel';
        const w = kind === 'barrel' ? 24 : 30;
        const h = kind === 'barrel' ? 32 : 30;
        const rewardCoins = kind === 'supply' ? 45 : kind === 'barrel' ? 35 : 30;
        const cy = this.getSurfaceHeight(cx) - h * 0.5;
        this.crates.push({
          id: this.nextEntityId++,
          x: cx,
          y: cy,
          width: w,
          height: h,
          kind,
          broken: false,
          rewardCoins,
        });

        // 38% chance to spawn a second crate right beside it for satisfying double-smash!
        if (hash1D(this.nextCrateMeter + 19, this.seed + 947) < 0.38) {
          const cx2 = cx + w + 4;
          this.crates.push({
            id: this.nextEntityId++,
            x: cx2,
            y: this.getSurfaceHeight(cx2) - h * 0.5,
            width: w,
            height: h,
            kind,
            broken: false,
            rewardCoins,
          });
        }
      }
      const crateGap = 64 + Math.round(hash1D(this.nextCrateMeter, this.seed + 971) * 34);
      this.nextCrateMeter += crateGap;
    }

    // 6d. Flowing River Crossings (hazards mode + river/valley worlds)
    const allowRivers =
      isHazardMode ||
      this.biomeId === 'highlands' ||
      this.biomeId === 'baghdad' ||
      this.biomeId === 'forest' ||
      this.biomeId === 'kurdistan';
    if (allowRivers) {
      while (this.nextRiverMeter * PIXELS_PER_METER <= horizonX) {
        const rxStart = this.nextRiverMeter * PIXELS_PER_METER;
        const widthPx = (6 + Math.floor(hash1D(this.nextRiverMeter, this.seed + 1103) * 4)) * PIXELS_PER_METER;
        const rxEnd = rxStart + widthPx;
        const overlapsBridge = this.bridges.some(
          (b) => rxEnd > b.startX - 90 && rxStart < b.endX + 90
        );
        const nearFinish = this.hasFinishLine && rxEnd > this.finishX - 240 && rxStart < this.finishX + 240;
        if (!overlapsBridge && !nearFinish) {
          const bankY = Math.max(this.getGroundHeight(rxStart), this.getGroundHeight(rxEnd));
          this.rivers.push({
            id: this.nextEntityId++,
            startX: rxStart,
            endX: rxEnd,
            waterY: bankY + 8,
            depth: 26 + hash1D(this.nextRiverMeter, this.seed + 1117) * 12,
            flowSpeed: 1.4 + hash1D(this.nextRiverMeter, this.seed + 1129) * 0.9,
          });
        }
        const riverGap = isHazardMode
          ? 122 + Math.round(hash1D(this.nextRiverMeter, this.seed + 1151) * 42)
          : 265 + Math.round(hash1D(this.nextRiverMeter, this.seed + 1151) * 75);
        this.nextRiverMeter += riverGap;
      }
    }

    // 6e. Falling Mountain Boulders / Landslides
    const allowBoulders =
      isHazardMode ||
      this.biomeId === 'kurdistan' ||
      this.biomeId === 'volcano' ||
      this.biomeId === 'snow' ||
      this.biomeId === 'desert';
    if (allowBoulders) {
      while (this.nextBoulderMeter * PIXELS_PER_METER <= horizonX) {
        const bx = this.nextBoulderMeter * PIXELS_PER_METER;
        const inBridge = this.getBridgeAt(bx) !== null;
        const nearFinish = this.hasFinishLine && Math.abs(bx - this.finishX) < 220;
        if (!inBridge && !nearFinish) {
          const groundY = this.getSurfaceHeight(bx);
          this.boulders.push({
            id: this.nextEntityId++,
            triggerX: bx - 360,
            x: bx + 85,
            y: groundY - 260,
            vx: -115 - hash1D(this.nextBoulderMeter, this.seed + 1213) * 65,
            vy: 0,
            radius: 19 + hash1D(this.nextBoulderMeter, this.seed + 1223) * 8,
            rotation: 0,
            triggered: false,
            hitPlayer: false,
          });
        }
        const bGap = isHazardMode
          ? 116 + Math.round(hash1D(this.nextBoulderMeter, this.seed + 1237) * 42)
          : 250 + Math.round(hash1D(this.nextBoulderMeter, this.seed + 1237) * 70);
        this.nextBoulderMeter += bGap;
      }
    }

    // 6f. Erupting Volcano Lava Geysers (hazards mode + volcano world)
    const allowLava = isHazardMode || this.biomeId === 'volcano';
    if (allowLava) {
      while (this.nextLavaMeter * PIXELS_PER_METER <= horizonX) {
        const lx = this.nextLavaMeter * PIXELS_PER_METER;
        const inBridge = this.getBridgeAt(lx) !== null;
        const inRiver = this.getRiverAt(lx) !== null;
        const nearFinish = this.hasFinishLine && Math.abs(lx - this.finishX) < 200;
        if (!inBridge && !inRiver && !nearFinish) {
          this.lavaGeysers.push({
            id: this.nextEntityId++,
            x: lx,
            y: this.getSurfaceHeight(lx),
            cycleOffset: hash1D(this.nextLavaMeter, this.seed + 1301) * 4.3,
            eruptHeight: 118 + hash1D(this.nextLavaMeter, this.seed + 1319) * 34,
            active: false,
            warning: false,
            hitCooldown: 0,
          });
        }
        const lGap = isHazardMode
          ? 135 + Math.round(hash1D(this.nextLavaMeter, this.seed + 1361) * 42)
          : 175 + Math.round(hash1D(this.nextLavaMeter, this.seed + 1361) * 50);
        this.nextLavaMeter += lGap;
      }
    }

    this.generatedUntilX = horizonX;
  }

  decayBridgeSag(dt: number): void {
    const decay = Math.exp(-8 * dt);
    for (let i = 0; i < this.bridges.length; i++) {
      this.bridges[i].sagOffset *= decay;
    }
  }
}
