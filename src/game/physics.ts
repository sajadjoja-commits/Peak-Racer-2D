import { applyVehicleSkin, BIOMES, computeEffectiveStats, VEHICLES } from './progression';
import { PIXELS_PER_METER, TerrainWorld, VEHICLE_START_X } from './terrain';
import { createStuntTracker, StuntTrackerState, updateStuntTracker } from './stunts';
import type {
  BiomeConfig,
  BiomeId,
  BreakableCrate,
  FloatingPopup,
  GadgetId,
  GameMode,
  GameOverReason,
  GhostRecording,
  GhostSample,
  InputState,
  Particle,
  RivalState,
  SkidMarkSegment,
  StuntEvent,
  UpgradeLevels,
  VehicleBody,
  VehicleConfig,
  VehicleId,
  VehiclePerkId,
  VehicleSkinId,
  WeatherKind,
  WheelState,
} from './types';

export const GRAVITY = 880; // px/s^2
export const INITIAL_TIME_ATTACK_SECONDS = 28;
export const COMBO_DURATION = 5.5;
const PARTICLE_POOL_SIZE = 320;
const SKID_POOL_SIZE = 110;
const ENDLESS_WEATHER_CYCLE: WeatherKind[] = ['clear', 'dust', 'rain', 'snow'];
const WEATHER_ARABIC_NAMES: Record<WeatherKind, string> = {
  clear: 'سماء صافية',
  dust: 'رياح رملية',
  rain: 'أمطار غزيرة',
  snow: 'عاصفة ثلجية',
};

export interface PhysicsCallbacks {
  onCoinPickup?: (value: number, x: number, y: number, streak: number) => void;
  onGemPickup?: (x: number, y: number) => void;
  onFuelPickup?: (x: number, y: number) => void;
  onCheckpointPassed?: (bonusSeconds: number, index: number) => void;
  onBoostRamp?: () => void;
  onCrateSmash?: (rewardCoins: number, kind: BreakableCrate['kind']) => void;
  onHazardImpact?: (kind: 'bridge' | 'river' | 'boulder' | 'lava') => void;
  onHardLanding?: (intensity: number) => void;
  onStuntLanded?: (events: StuntEvent[], x: number, y: number) => void;
  onNewBestPassed?: () => void;
  onStageVictory?: () => void;
  onPerkTriggered?: (perkId: VehiclePerkId, label: string, sublabel: string) => void;
  onSlowMoStart?: (label: string, isBackFlip: boolean) => void;
  onSlowMoEnd?: () => void;
  onCrash?: (x: number, y: number) => void;
  onOutOfFuel?: () => void;
  onTimeExpired?: () => void;
}

export const FLIP_SLOWMO_DURATION = 0.95; // seconds (0.8s - 1.2s)
export const FLIP_SLOWMO_COOLDOWN = 4.2; // seconds between slow-mo triggers

export class GameSimulation {
  readonly terrain: TerrainWorld;
  readonly biomeConfig: BiomeConfig;
  readonly gameMode: GameMode;
  readonly vehicleId: VehicleId;
  readonly skinId: VehicleSkinId;
  readonly vehicleConfig: VehicleConfig;
  readonly equippedGadget: GadgetId;
  readonly stats: ReturnType<typeof computeEffectiveStats>;
  readonly previousBestMeters: number;
  readonly ghostRecording: GhostRecording | null;

  body: VehicleBody;
  stunts: StuntTrackerState;

  fuel: number;
  maxFuel: number;
  outOfFuelTimer = 0;
  outOfFuelTriggered = false;

  // Time Attack & Endless dynamic state
  timeRemaining = INITIAL_TIME_ATTACK_SECONDS;
  timeExpiredTriggered = false;
  checkpointsPassed = 0;
  activeWeather: WeatherKind;
  private weatherStageIndex = 0;

  // Rare Gems, Mid-Stage Revive Shield & Vehicle Special Perk state
  runGems = 0;
  revivesUsed = 0;
  shieldTimer = 0;
  rollcageShieldActive = false;
  rollcageChargesRemaining = 0;
  perkFlashTimer = 0;
  private landingBoostCooldown = 0;

  // Dynamic Slow-Motion Flip Action Cam state
  flipSlowMoTimer = 0;
  flipSlowMoCooldown = 0;
  flipSlowMoIntensity = 0; // 0..1 smooth envelope
  flipSlowMoLabel: string | null = null;
  flipSlowMoIsBackFlip = true;
  currentTimeScale = 1.0;
  private airborneFlipSlowMoTriggered = false;

  // Stunt & Destruction Combo Multiplier (x1..x5) + Ghost Telemetry Recorder
  comboCount = 0;
  comboMultiplier = 1;
  comboTimer = 0;
  cratesSmashed = 0;
  boostRampsHit = 0;
  recordedGhostSamples: GhostSample[] = [];
  private ghostSampleTimer = 0;

  // Live AI Rival Racer + Extreme Hazard HUD Warning
  rival: RivalState;
  hazardAlert: string | null = null;
  private hazardAlertTimer = 0;
  private waterSplashTimer = 0;

  // Anime Squash & Stretch spring + Impact Flash + Tire Skid Marks
  squashX = 1;
  squashY = 1;
  private squashOffset = 0; // >0 stretches horizontally / squashes vertically
  private squashVel = 0;
  impactFlash = 0; // 0..1 short anime impact frame highlight
  impactFlashColor = '#FACC15';
  private wasNitroActive = false;
  skidMarks: SkidMarkSegment[] = [];
  private skidCursor = 0;
  private prevRearSkidX = NaN;
  private prevRearSkidY = NaN;
  private prevFrontSkidX = NaN;
  private prevFrontSkidY = NaN;

  distanceMeters = 0;
  maxX = VEHICLE_START_X;
  runCoins = 0;
  fuelCansCollected = 0;
  passedBestFlag = false;
  victoryReached = false;
  victoryCelebrationTimer = 0;

  coinStreak = 0;
  coinStreakTimer = 0;

  // Juice, camera & pooled particles
  particles: Particle[] = [];
  private particleCursor = 0;
  popups: FloatingPopup[] = [];
  cameraX = 0;
  cameraY = 0;
  cameraZoom = 1;
  trauma = 0;
  hitstop = 0;
  crashSlowMoTimer = 0;
  gameOverReason: GameOverReason | null = null;
  elapsedTime = 0;
  private exhaustTimer = 0;
  private dirtTimer = 0;

  constructor(
    biomeId: BiomeId,
    vehicleId: VehicleId,
    upgrades: UpgradeLevels,
    equippedGadget: GadgetId,
    gadgetLevels: Record<GadgetId, number>,
    seed?: number,
    previousBestMeters = 0,
    gameMode: GameMode = 'stages',
    skinId: VehicleSkinId = 'stock',
    ghostRecording: GhostRecording | null = null
  ) {
    this.gameMode = gameMode;
    this.terrain = new TerrainWorld(biomeId, seed, gameMode);
    this.biomeConfig = BIOMES[biomeId];
    this.activeWeather = this.biomeConfig.weatherType;
    this.vehicleId = vehicleId;
    this.skinId = skinId;
    this.vehicleConfig = applyVehicleSkin(VEHICLES[vehicleId], skinId);
    this.equippedGadget = equippedGadget;
    this.stats = computeEffectiveStats(vehicleId, upgrades, equippedGadget, gadgetLevels);
    this.previousBestMeters = Math.max(0, Math.floor(previousBestMeters));
    this.ghostRecording = ghostRecording && ghostRecording.samples.length >= 2 ? ghostRecording : null;

    this.maxFuel = this.stats.fuelDuration;
    this.fuel = this.maxFuel;
    this.rollcageChargesRemaining = this.stats.rollcageCharges;

    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 4,
        endSize: 0,
        alpha: 1,
        color: '#fff',
        life: 0,
        maxLife: 1,
        gravity: 300,
        kind: 'dirt',
      });
    }

    for (let i = 0; i < SKID_POOL_SIZE; i++) {
      this.skidMarks.push({
        active: false,
        x1: 0,
        y1: 0,
        x2: 0,
        y2: 0,
        width: 4,
        color: 'rgba(15, 23, 42, 0.5)',
        alpha: 0,
      });
    }

    this.body = this.createInitialBody();
    const rivalPool: VehicleId[] = ['rally', 'cyber_gt', 'desert_beast', 'titan_6x6', 'monster'];
    const rivalVeh = rivalPool.find((v) => v !== vehicleId) ?? 'rally';
    const rivalStartX = VEHICLE_START_X + 75;
    this.rival = {
      active: gameMode === 'stages' || gameMode === 'hazards',
      vehicleId: rivalVeh,
      x: rivalStartX,
      y: this.terrain.getSurfaceHeight(rivalStartX) - 34,
      vx: 0,
      angle: 0,
      wheelSpin: 0,
      beatBonusAwarded: false,
    };
    this.stunts = createStuntTracker(this.body.angle);
    this.cameraX = this.body.x + 140;
    this.cameraY = this.body.y - 30;
  }

  /**
   * Mid-Stage Revive: resets vehicle upright in-place with temporary shield, fuel refill, and time boost.
   */
  revive(): void {
    const cfg = this.vehicleConfig;
    const x = this.body.x;
    const groundY = this.terrain.getSurfaceHeight(x);
    const wheelR = Math.max(cfg.rearWheelRadius, cfg.frontWheelRadius);

    this.body.y = groundY - wheelR - cfg.mountOffsetY - cfg.restSuspension - 18;
    this.body.vx = 0;
    this.body.vy = 0;
    this.body.angle = 0;
    this.body.omega = 0;
    this.body.crashed = false;
    this.body.upsideDownTimer = 0;
    this.body.rearWheel.extension = cfg.restSuspension;
    this.body.frontWheel.extension = cfg.restSuspension;
    this.body.rearWheel.angularVel = 0;
    this.body.frontWheel.angularVel = 0;
    this.syncWheelAndHeadWorldPositions(this.body);

    this.fuel = Math.max(this.fuel, this.maxFuel * 0.68);
    this.outOfFuelTimer = 0;
    this.outOfFuelTriggered = false;
    this.crashSlowMoTimer = 0;
    this.flipSlowMoTimer = 0;
    this.flipSlowMoIntensity = 0;
    this.flipSlowMoLabel = null;
    this.currentTimeScale = 1.0;
    this.airborneFlipSlowMoTriggered = false;
    this.gameOverReason = null;
    this.shieldTimer = 2.8;
    this.rollcageShieldActive = false;
    this.rollcageChargesRemaining = Math.max(
      this.rollcageChargesRemaining,
      this.stats.rollcageCharges
    );
    this.revivesUsed += 1;

    if (this.gameMode === 'time_attack') {
      this.timeRemaining = Math.max(this.timeRemaining, 14);
      this.timeExpiredTriggered = false;
    }

    this.stunts = createStuntTracker(0);
    this.addPopup(x, this.body.y - 78, 'إكمال السباق!', '#38BDF8', 'درع حماية مفعل', 1.25);

    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const sp = 110 + Math.random() * 140;
      this.spawnParticle(
        x,
        this.body.y,
        Math.cos(a) * sp,
        Math.sin(a) * sp - 40,
        5,
        1,
        i % 2 === 0 ? '#22D3EE' : '#FDE047',
        0.75,
        120,
        'gem'
      );
    }
  }

  getNextCheckpointMeters(): number {
    for (let i = 0; i < this.terrain.checkpoints.length; i++) {
      const cp = this.terrain.checkpoints[i];
      if (!cp.passed) {
        return Math.max(0, Math.round((cp.x - this.body.x) / PIXELS_PER_METER));
      }
    }
    return 165;
  }

  private createInitialBody(): VehicleBody {
    const cfg = this.vehicleConfig;
    const startX = 40;
    const groundY = this.terrain.getSurfaceHeight(startX);
    const wheelR = Math.max(cfg.rearWheelRadius, cfg.frontWheelRadius);
    // Spawn gently settled onto suspension rest height
    const chassisY = groundY - wheelR - cfg.mountOffsetY - cfg.restSuspension + 2;

    const makeWheel = (id: 'rear' | 'front'): WheelState => ({
      id,
      localMountX: id === 'rear' ? -cfg.wheelBaseHalf : cfg.wheelBaseHalf,
      localMountY: cfg.mountOffsetY,
      radius: id === 'rear' ? cfg.rearWheelRadius : cfg.frontWheelRadius,
      extension: cfg.restSuspension - 2,
      extensionVel: 0,
      worldX: startX + (id === 'rear' ? -cfg.wheelBaseHalf : cfg.wheelBaseHalf),
      worldY: groundY - (id === 'rear' ? cfg.rearWheelRadius : cfg.frontWheelRadius),
      spinAngle: 0,
      angularVel: 0,
      grounded: true,
      normalX: 0,
      normalY: -1,
      skid: 0,
    });

    const body: VehicleBody = {
      x: startX,
      y: chassisY,
      vx: 0,
      vy: 0,
      angle: 0,
      omega: 0,
      rearWheel: makeWheel('rear'),
      frontWheel: makeWheel('front'),
      headWorldX: startX + cfg.driverHeadLocalX,
      headWorldY: chassisY + cfg.driverHeadLocalY,
      headBobAngle: 0,
      headBobVel: 0,
      rpm: 0.14,
      speedKmh: 0,
      throttleSmooth: 0,
      airborne: false,
      nitroActive: false,
      nitroCharge: 1,
      gliderDeploy: 0,
      upsideDownTimer: 0,
      crashed: false,
    };
    this.syncWheelAndHeadWorldPositions(body);
    return body;
  }

  private syncWheelAndHeadWorldPositions(b: VehicleBody): void {
    const cfg = this.vehicleConfig;
    const cos = Math.cos(b.angle);
    const sin = Math.sin(b.angle);
    // Strut down direction in world space (local (0, +1) rotated by angle)
    const downX = -sin;
    const downY = cos;

    const updateWheelPos = (w: WheelState) => {
      const mountX = b.x + w.localMountX * cos - w.localMountY * sin;
      const mountY = b.y + w.localMountX * sin + w.localMountY * cos;
      w.worldX = mountX + downX * w.extension;
      w.worldY = mountY + downY * w.extension;
    };

    updateWheelPos(b.rearWheel);
    updateWheelPos(b.frontWheel);

    // Driver head with subtle inertia bob
    const headBaseX = b.x + cfg.driverHeadLocalX * cos - cfg.driverHeadLocalY * sin;
    const headBaseY = b.y + cfg.driverHeadLocalX * sin + cfg.driverHeadLocalY * cos;
    const bobOffset = Math.sin(b.headBobAngle) * 5;
    b.headWorldX = headBaseX + cos * bobOffset;
    b.headWorldY = headBaseY + sin * bobOffset;
  }

  spawnParticle(
    x: number,
    y: number,
    vx: number,
    vy: number,
    size: number,
    endSize: number,
    color: string,
    maxLife: number,
    gravity: number,
    kind: Particle['kind']
  ): void {
    const p = this.particles[this.particleCursor];
    this.particleCursor = (this.particleCursor + 1) % PARTICLE_POOL_SIZE;
    p.active = true;
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.size = size;
    p.endSize = endSize;
    p.alpha = 1;
    p.color = color;
    p.life = 0;
    p.maxLife = maxLife;
    p.gravity = gravity;
    p.kind = kind;
  }

  addPopup(x: number, y: number, text: string, color: string, subtext?: string, scale = 1): void {
    this.popups.push({
      x,
      y,
      vy: -56,
      text,
      subtext,
      color,
      life: 0,
      maxLife: 1.15,
      scale,
    });
    if (this.popups.length > 18) {
      this.popups.shift();
    }
  }

  /**
   * Idle visual update for the Title Screen (keeps car gently breathing on the hillside)
   */
  stepIdle(rawDt: number): void {
    const dt = Math.min(rawDt, 0.05);
    this.elapsedTime += dt;
    this.terrain.ensureGenerated(this.body.x + 1600);
    // Gentle spring settle
    this.stepPhysicsSubsteps(dt, { gas: false, brake: false, nitro: false }, true);
    this.body.rpm = 0.14 + Math.sin(this.elapsedTime * 11) * 0.02;

    this.exhaustTimer += dt;
    if (this.exhaustTimer > 0.24) {
      this.exhaustTimer = 0;
      const cos = Math.cos(this.body.angle);
      const sin = Math.sin(this.body.angle);
      const exX = this.body.x - (this.vehicleConfig.chassisWidth * 0.48) * cos;
      const exY = this.body.y - (this.vehicleConfig.chassisWidth * 0.48) * sin + 4;
      this.spawnParticle(
        exX,
        exY,
        -35 - Math.random() * 25,
        -22 - Math.random() * 18,
        5,
        15,
        'rgba(220, 228, 236, 0.45)',
        0.75,
        -25,
        'smoke'
      );
    }

    this.updateParticlesAndPopups(dt);
    // Title camera frames the car nicely in lower-right / center-right so upper-left sky holds Title Lockup cleanly
    const targetCamX = this.body.x - 120;
    const targetCamY = this.body.y - 75;
    const camBlend = 1 - Math.exp(-5 * dt);
    this.cameraX += (targetCamX - this.cameraX) * camBlend;
    this.cameraY += (targetCamY - this.cameraY) * camBlend;
    this.cameraZoom += (1.06 - this.cameraZoom) * camBlend;
  }

  /**
   * Main active gameplay step (supports slow-motion crash beat & finish-line celebration!)
   */
  step(rawDt: number, input: InputState, callbacks: PhysicsCallbacks = {}): {
    finishedCrashSlowMo: boolean;
    outOfFuelEnded: boolean;
    timeExpiredEnded: boolean;
    finishedVictory: boolean;
  } {
    const dt = Math.min(rawDt, 0.05);
    this.elapsedTime += dt;

    if (this.shieldTimer > 0) {
      this.shieldTimer = Math.max(0, this.shieldTimer - dt);
      if (this.shieldTimer === 0) {
        this.rollcageShieldActive = false;
      }
    }
    if (this.perkFlashTimer > 0) {
      this.perkFlashTimer = Math.max(0, this.perkFlashTimer - dt);
    }
    if (this.landingBoostCooldown > 0) {
      this.landingBoostCooldown = Math.max(0, this.landingBoostCooldown - dt);
    }
    if (this.flipSlowMoCooldown > 0) {
      this.flipSlowMoCooldown = Math.max(0, this.flipSlowMoCooldown - dt);
    }

    // Decay screen shake & hitstop in real time
    this.trauma = Math.max(0, this.trauma - dt * 1.9);
    if (this.hitstop > 0) {
      this.hitstop = Math.max(0, this.hitstop - dt);
      this.updateParticlesAndPopups(dt * 0.25);
      return {
        finishedCrashSlowMo: false,
        outOfFuelEnded: false,
        timeExpiredEnded: false,
        finishedVictory: false,
      };
    }

    // Smooth Slow-Motion Flip Action Cam envelope (dips to ~0.35x for 0.95s real-time)
    if (this.flipSlowMoTimer > 0 && !this.body.crashed && !this.victoryReached) {
      this.flipSlowMoTimer = Math.max(0, this.flipSlowMoTimer - dt);
      const frac = 1 - this.flipSlowMoTimer / FLIP_SLOWMO_DURATION; // 0 -> 1
      const rampIn = Math.min(1, frac / 0.14);
      const rampOut = Math.min(1, (1 - frac) / 0.24);
      this.flipSlowMoIntensity = Math.max(0, Math.min(rampIn, rampOut));
      if (this.flipSlowMoTimer <= 0) {
        this.flipSlowMoIntensity = 0;
        this.flipSlowMoLabel = null;
        callbacks.onSlowMoEnd?.();
      }
    } else {
      this.flipSlowMoTimer = 0;
      this.flipSlowMoIntensity = 0;
      this.flipSlowMoLabel = null;
    }

    const timeScale = this.body.crashed
      ? 0.24
      : this.flipSlowMoIntensity > 0
        ? 1.0 - 0.65 * this.flipSlowMoIntensity
        : 1.0;
    this.currentTimeScale = timeScale;
    const simDt = dt * timeScale;

    if (this.body.crashed) {
      this.crashSlowMoTimer += dt;
    }
    if (this.victoryReached) {
      this.victoryCelebrationTimer += dt;
    }

    // Coin combo streak decay
    if (this.coinStreakTimer > 0) {
      this.coinStreakTimer = Math.max(0, this.coinStreakTimer - dt);
      if (this.coinStreakTimer === 0) this.coinStreak = 0;
    }

    const wasAirborneBefore = this.body.airborne;
    const preLandingVy = this.body.vy;
    const preLandingAirTime = this.stunts.airTime;

    // Expand terrain ahead of vehicle
    this.terrain.ensureGenerated(this.body.x + 1200);
    this.terrain.decayBridgeSag(simDt);

    // Fuel consumption (scaled by vehicle Eco Climber fuelBurnScale)
    const hasFuel = this.fuel > 0;
    if (!this.body.crashed && !this.victoryReached) {
      const gasDrain = input.gas ? 1.0 : input.brake ? 0.58 : 0.14;
      const nitroExtra = this.body.nitroActive ? 0.35 : 0;
      this.fuel = Math.max(
        0,
        this.fuel - (gasDrain + nitroExtra) * this.stats.fuelBurnScale * simDt
      );
    }

    const effectiveInput: InputState =
      this.victoryReached
        ? { gas: false, brake: this.body.vx > 80, nitro: false }
        : !hasFuel || this.body.crashed
          ? { gas: false, brake: input.brake && !this.body.crashed, nitro: false }
          : input;

    // Run high-precision spring-damper substeps
    const justCrashed = this.stepPhysicsSubsteps(simDt, effectiveInput, false);

    if (justCrashed && !this.victoryReached) {
      // Desert Beast PRO Special Perk: Gold Rollcage Auto-Recover Shield!
      if (this.rollcageChargesRemaining > 0) {
        this.rollcageChargesRemaining -= 1;
        const cfg = this.vehicleConfig;
        const groundY = this.terrain.getSurfaceHeight(this.body.x);
        const wheelR = Math.max(cfg.rearWheelRadius, cfg.frontWheelRadius);
        this.body.crashed = false;
        this.body.upsideDownTimer = 0;
        this.body.angle = 0;
        this.body.omega = 0;
        this.body.y = Math.min(
          this.body.y - 16,
          groundY - wheelR - cfg.mountOffsetY - cfg.restSuspension - 18
        );
        this.body.vy = -195;
        this.body.vx = Math.max(this.body.vx * 0.65, 110);
        this.body.rearWheel.extension = cfg.restSuspension;
        this.body.frontWheel.extension = cfg.restSuspension;
        this.syncWheelAndHeadWorldPositions(this.body);

        this.shieldTimer = 2.2;
        this.rollcageShieldActive = true;
        this.perkFlashTimer = 1.6;
        this.trauma = Math.max(this.trauma, 0.45);
        this.stunts = createStuntTracker(0);
        this.addPopup(
          this.body.x,
          this.body.y - 78,
          'درع القفص الذهبي!',
          '#FACC15',
          'إنقاذ تلقائي',
          1.28
        );
        for (let i = 0; i < 24; i++) {
          const a = (i / 24) * Math.PI * 2;
          const sp = 110 + Math.random() * 155;
          this.spawnParticle(
            this.body.x,
            this.body.y - 10,
            Math.cos(a) * sp,
            Math.sin(a) * sp - 60,
            5.5,
            1,
            i % 2 === 0 ? '#FACC15' : '#FEF08A',
            0.7,
            180,
            'spark'
          );
        }
        callbacks.onPerkTriggered?.(
          'gold_rollcage',
          'درع القفص الذهبي!',
          'إنقاذ تلقائي من الانقلاب'
        );
      } else {
        this.gameOverReason = 'flipped';
        this.hitstop = 0.055;
        this.trauma = 0.85;
        this.addPopup(
          this.body.x,
          this.body.y - 68,
          'انقلاب المركبة!',
          '#F87171',
          'سقوط السائق',
          1.25
        );
        // Crash dust & spark burst
        for (let i = 0; i < 20; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = 70 + Math.random() * 210;
          this.spawnParticle(
            this.body.headWorldX,
            this.body.headWorldY,
            Math.cos(a) * sp,
            Math.sin(a) * sp - 90,
            i % 3 === 0 ? 4 : 7,
            1,
            i % 3 === 0 ? '#FDE047' : '#A88263',
            0.5 + Math.random() * 0.45,
            460,
            i % 3 === 0 ? 'spark' : 'dirt'
          );
        }
        callbacks.onCrash?.(this.body.headWorldX, this.body.headWorldY);
      }
    }

    // Hard landing feedback (Monster Truck absorbs 35% of impact trauma)
    if (wasAirborneBefore && !this.body.airborne && preLandingVy > 230 && !this.body.crashed) {
      const intensity = Math.min(1, (preLandingVy - 200) / 480);
      const shockScale = 1 - this.stats.landingShockReduction;
      this.trauma = Math.max(this.trauma, intensity * 0.52 * shockScale);
      if (this.stats.landingShockReduction > 0 && intensity > 0.45) {
        this.perkFlashTimer = Math.max(this.perkFlashTimer, 0.75);
      }
      callbacks.onHardLanding?.(intensity * shockScale);
      // Anime Squash & Stretch impact impulse + brief impact flash on heavy drops
      this.squashOffset = Math.min(0.18, this.squashOffset + (0.065 + intensity * 0.11) * shockScale);
      this.squashVel += (1.1 + intensity * 1.4) * shockScale;
      if (intensity > 0.55) {
        this.impactFlash = Math.max(this.impactFlash, 0.72);
        this.impactFlashColor = '#FDE047';
      }
      for (let i = 0; i < Math.round(6 + intensity * 12); i++) {
        const w = i % 2 === 0 ? this.body.rearWheel : this.body.frontWheel;
        this.spawnParticle(
          w.worldX + (Math.random() - 0.5) * 20,
          w.worldY + w.radius * 0.8,
          (Math.random() - 0.5) * 180 - this.body.vx * 0.15,
          -40 - Math.random() * 140 * intensity,
          4 + Math.random() * 4,
          1,
          this.getBiomeDirtColor(),
          0.42 + Math.random() * 0.3,
          520,
          'dirt'
        );
      }
      // Crisp billowing anime impact dust puffs + sharp wheel sparks
      for (let i = 0; i < 4; i++) {
        const w = i < 2 ? this.body.rearWheel : this.body.frontWheel;
        const dir = i % 2 === 0 ? -1 : 1;
        this.spawnParticle(
          w.worldX + dir * 8,
          w.worldY + w.radius * 0.82,
          dir * (55 + Math.random() * 65),
          -18 - Math.random() * 28,
          7 + intensity * 5,
          17 + intensity * 8,
          this.terrain.biomeId === 'snow' ? '#F8FAFC' : '#E7D8C5',
          0.44 + Math.random() * 0.14,
          -22,
          'smoke'
        );
      }
      if (intensity > 0.42) {
        for (let i = 0; i < 6; i++) {
          const w = i % 2 === 0 ? this.body.rearWheel : this.body.frontWheel;
          this.spawnParticle(
            w.worldX,
            w.worldY + w.radius * 0.75,
            (Math.random() - 0.5) * 290 - this.body.vx * 0.2,
            -90 - Math.random() * 165,
            4.5 + Math.random() * 2.5,
            0.8,
            i % 2 === 0 ? '#FEF08A' : '#FB923C',
            0.24 + Math.random() * 0.12,
            420,
            'spark'
          );
        }
      }
    }

    // Rally Special Perk: Automatic Turbo Landing Boost on clean slope-aligned jump landings
    if (
      wasAirborneBefore &&
      !this.body.airborne &&
      !this.body.crashed &&
      !this.victoryReached &&
      this.stats.landingBoostSpeed > 0 &&
      preLandingAirTime >= 0.4 &&
      this.landingBoostCooldown <= 0
    ) {
      const landNorm = this.terrain.getSurfaceNormal(this.body.x);
      const slopeAngle = Math.atan2(landNorm.nx, -landNorm.ny);
      const angleDiff = Math.abs(
        Math.atan2(Math.sin(this.body.angle - slopeAngle), Math.cos(this.body.angle - slopeAngle))
      );
      if (angleDiff <= 0.52) {
        const boostVx = Math.cos(this.body.angle) * this.stats.landingBoostSpeed;
        const maxBoostedVx = this.stats.maxSpeed * 1.25;
        this.body.vx = Math.min(maxBoostedVx, Math.max(this.body.vx + boostVx, 240));
        if (this.equippedGadget === 'nitro') {
          this.body.nitroCharge = Math.min(1, this.body.nitroCharge + 0.18);
        }
        this.perkFlashTimer = 1.25;
        this.landingBoostCooldown = 0.85;
        this.addPopup(
          this.body.x,
          this.body.y - 76,
          'دفعة هبوط!',
          '#38BDF8',
          'توربو الرالي',
          1.18
        );
        for (let i = 0; i < 16; i++) {
          this.spawnParticle(
            this.body.rearWheel.worldX,
            this.body.rearWheel.worldY,
            -140 - Math.random() * 180,
            -35 - Math.random() * 90,
            6,
            1,
            i % 2 === 0 ? '#38BDF8' : '#7DD3FC',
            0.42,
            180,
            'nitro'
          );
        }
        callbacks.onPerkTriggered?.('turbo_landing', 'دفعة هبوط!', 'توربو الرالي +18% نيترو');
      }
    }

    // Stunt detection (Buggy Eco Climber adds +20% stunt coin bonus)
    const stuntEvents = updateStuntTracker(
      this.stunts,
      this.body.airborne,
      this.body.angle,
      simDt,
      this.body.crashed
    );

    // Trigger Slow-Motion Flip Moment mid-air upon completing a full frontflip or backflip
    if (!this.body.airborne) {
      this.airborneFlipSlowMoTriggered = false;
    } else if (
      !this.body.crashed &&
      !this.victoryReached &&
      !this.airborneFlipSlowMoTriggered &&
      this.flipSlowMoCooldown <= 0 &&
      Math.abs(this.stunts.cumulativeRotation) >= Math.PI * 1.68
    ) {
      this.airborneFlipSlowMoTriggered = true;
      this.flipSlowMoTimer = FLIP_SLOWMO_DURATION;
      this.flipSlowMoCooldown = FLIP_SLOWMO_COOLDOWN;
      this.flipSlowMoIntensity = 0.35;
      this.flipSlowMoIsBackFlip = this.stunts.cumulativeRotation < 0;
      this.flipSlowMoLabel = this.flipSlowMoIsBackFlip ? 'شقلبة خلفية!' : 'شقلبة أمامية!';
      this.impactFlash = 0.95;
      this.impactFlashColor = this.flipSlowMoIsBackFlip ? '#FACC15' : '#38BDF8';
      callbacks.onSlowMoStart?.(this.flipSlowMoLabel, this.flipSlowMoIsBackFlip);
    }

    // Glowing anime motion trail sparks while in Slow-Motion Flip window
    if (this.flipSlowMoIntensity > 0.15 && !this.body.crashed) {
      const trailColor = this.flipSlowMoIsBackFlip ? '#FACC15' : '#38BDF8';
      this.spawnParticle(
        this.body.x + (Math.random() - 0.5) * 32,
        this.body.y + (Math.random() - 0.5) * 20,
        -this.body.vx * 0.18 + (Math.random() - 0.5) * 35,
        -this.body.vy * 0.18 + (Math.random() - 0.5) * 35,
        5.5,
        1,
        trailColor,
        0.38,
        0,
        'spark'
      );
    }
    if (stuntEvents.length > 0) {
      this.registerComboAction(stuntEvents.length);
      let totalBonus = 0;
      const scaledEvents: StuntEvent[] = stuntEvents.map((ev) => {
        const perkScaled =
          this.stats.stuntBonusMultiplier > 1
            ? Math.round(ev.bonusCoins * this.stats.stuntBonusMultiplier)
            : ev.bonusCoins;
        const scaledCoins = perkScaled * this.comboMultiplier;
        return { ...ev, bonusCoins: scaledCoins };
      });
      if (this.stats.stuntBonusMultiplier > 1) {
        this.perkFlashTimer = Math.max(this.perkFlashTimer, 1.15);
      }
      if (this.equippedGadget === 'nitro') {
        this.body.nitroCharge = Math.min(1, this.body.nitroCharge + 0.14 * this.comboMultiplier);
      }
      for (const ev of scaledEvents) {
        totalBonus += ev.bonusCoins;
        this.addPopup(
          this.body.x,
          this.body.y - 84,
          this.comboMultiplier > 1 ? `${ev.label} ×${this.comboMultiplier}` : ev.label,
          '#FBBF24',
          `+${ev.bonusCoins} عملة`,
          1.15 + Math.min(0.25, (this.comboMultiplier - 1) * 0.06)
        );
      }
      this.runCoins += totalBonus;
      for (let i = 0; i < 16; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 90 + Math.random() * 180;
        this.spawnParticle(
          this.body.x,
          this.body.y - 25,
          Math.cos(a) * sp,
          Math.sin(a) * sp - 80,
          5,
          1,
          i % 2 === 0 ? '#FDE047' : '#F59E0B',
          0.65,
          360,
          'coin'
        );
      }
      callbacks.onStuntLanded?.(scaledEvents, this.body.x, this.body.y);
    }

    // Collect coins, fuel cans, Boost Ramps, Breakable Crates, Extreme Hazards & AI Rival
    if (!this.body.crashed) {
      this.updateCollectibles(simDt, callbacks);
      this.updateRoadInteractions(simDt, callbacks);
      this.updateHazards(simDt, callbacks);
      this.recordGhostSample(dt);
    } else {
      this.comboCount = 0;
      this.comboMultiplier = 1;
      this.comboTimer = 0;
    }
    this.updateRival(simDt);
    if (this.hazardAlertTimer > 0) {
      this.hazardAlertTimer = Math.max(0, this.hazardAlertTimer - dt);
      if (this.hazardAlertTimer <= 0) this.hazardAlert = null;
    }

    // Decay active Stunt Combo timer & grant bonus nitro recharge while combo is hot
    if (this.comboTimer > 0 && !this.body.crashed) {
      this.comboTimer = Math.max(0, this.comboTimer - dt);
      if (this.comboMultiplier >= 2 && this.equippedGadget === 'nitro' && !this.body.nitroActive) {
        this.body.nitroCharge = Math.min(
          1,
          this.body.nitroCharge + dt * 0.035 * (this.comboMultiplier - 1)
        );
      }
      if (this.comboTimer <= 0) {
        this.comboCount = 0;
        this.comboMultiplier = 1;
      }
    }

    // Track distance
    if (this.body.x > this.maxX) {
      this.maxX = this.body.x;
      this.distanceMeters = Math.max(0, Math.floor((this.maxX - VEHICLE_START_X) / PIXELS_PER_METER));
    }

    // Best distance ghost flag surpassed celebration
    if (
      this.previousBestMeters >= 15 &&
      !this.passedBestFlag &&
      !this.body.crashed &&
      this.distanceMeters > this.previousBestMeters
    ) {
      this.passedBestFlag = true;
      this.addPopup(
        this.body.x,
        this.body.y - 95,
        'رقم قياسي جديد!',
        '#34D399',
        `تجاوزت ${this.previousBestMeters}m`,
        1.2
      );
      callbacks.onNewBestPassed?.();
    }

    // Endless mode: dynamic weather transitions every 320m
    if (this.gameMode === 'endless' && !this.body.crashed) {
      const stageIdx = Math.floor(this.distanceMeters / 320);
      if (stageIdx > this.weatherStageIndex) {
        this.weatherStageIndex = stageIdx;
        const startOffset = ENDLESS_WEATHER_CYCLE.indexOf(this.biomeConfig.weatherType);
        const nextWeather =
          ENDLESS_WEATHER_CYCLE[((startOffset >= 0 ? startOffset : 0) + stageIdx) % ENDLESS_WEATHER_CYCLE.length];
        if (nextWeather !== this.activeWeather) {
          this.activeWeather = nextWeather;
          this.addPopup(
            this.body.x,
            this.body.y - 98,
            WEATHER_ARABIC_NAMES[nextWeather],
            '#7DD3FC',
            'تغيّر الطقس',
            1.15
          );
        }
      }
    }

    // Time Attack: countdown timer & glowing Checkpoint Gates (+10s)
    let timeExpiredEnded = false;
    if (this.gameMode === 'time_attack' && !this.body.crashed && !this.victoryReached) {
      for (let i = 0; i < this.terrain.checkpoints.length; i++) {
        const cp = this.terrain.checkpoints[i];
        if (!cp.passed && this.body.x >= cp.x) {
          cp.passed = true;
          this.checkpointsPassed += 1;
          this.timeRemaining = Math.min(45, this.timeRemaining + cp.bonusSeconds);
          this.addPopup(
            cp.x,
            this.body.y - 92,
            `+${cp.bonusSeconds} ثوانٍ!`,
            '#34D399',
            `بوابة #${cp.index}`,
            1.28
          );
          for (let k = 0; k < 18; k++) {
            const a = (k / 18) * Math.PI * 2;
            const sp = 95 + Math.random() * 145;
            this.spawnParticle(
              cp.x,
              this.body.y - 25,
              Math.cos(a) * sp,
              Math.sin(a) * sp - 70,
              5,
              1,
              k % 2 === 0 ? '#34D399' : '#38BDF8',
              0.65,
              220,
              'gem'
            );
          }
          callbacks.onCheckpointPassed?.(cp.bonusSeconds, cp.index);
        }
      }

      this.timeRemaining = Math.max(0, this.timeRemaining - dt);
      if (this.timeRemaining <= 0 && !this.timeExpiredTriggered) {
        this.timeExpiredTriggered = true;
        this.gameOverReason = 'time';
        timeExpiredEnded = true;
        callbacks.onTimeExpired?.();
      }
    }

    // Check stage checkered finish line victory (Stages mode only)
    if (
      this.terrain.hasFinishLine &&
      !this.victoryReached &&
      !this.body.crashed &&
      this.body.x >= this.terrain.finishX
    ) {
      this.victoryReached = true;
      this.gameOverReason = 'victory';
      this.trauma = Math.max(this.trauma, 0.35);
      const beatRival = this.rival.active && !this.rival.beatBonusAwarded && this.body.x >= this.rival.x;
      if (beatRival) {
        this.rival.beatBonusAwarded = true;
        this.runCoins += 250;
      }
      this.addPopup(
        this.terrain.finishX,
        this.body.y - 98,
        beatRival ? 'انتصار على المنافس! +250' : 'خط النهاية!',
        '#FBBF24',
        beatRival ? 'هزمت المنافس وأكملت المرحلة' : 'اكتملت المرحلة بنجاح',
        1.32
      );
      const confettiColors = ['#F59E0B', '#22C55E', '#38BDF8', '#F43F5E', '#FDE047', '#A855F7'];
      for (let i = 0; i < 46; i++) {
        const angle = -Math.PI * 0.15 - Math.random() * Math.PI * 0.7;
        const speed = 150 + Math.random() * 290;
        this.spawnParticle(
          this.terrain.finishX + (Math.random() - 0.5) * 44,
          this.body.y - 30 - Math.random() * 45,
          Math.cos(angle) * speed,
          Math.sin(angle) * speed - 90,
          6 + Math.random() * 4,
          3,
          confettiColors[i % confettiColors.length],
          1.35 + Math.random() * 0.65,
          290,
          'confetti'
        );
      }
      callbacks.onStageVictory?.();
    }

    // Out-of-fuel coasting countdown
    let outOfFuelEnded = false;
    if (!this.body.crashed && !this.victoryReached && !this.timeExpiredTriggered && this.fuel <= 0) {
      const slowCoast = Math.abs(this.body.vx) < 65;
      this.outOfFuelTimer += slowCoast ? dt : dt * 0.42;
      if (this.outOfFuelTimer >= 3.2 && !this.outOfFuelTriggered) {
        this.outOfFuelTriggered = true;
        this.gameOverReason = 'fuel';
        outOfFuelEnded = true;
        callbacks.onOutOfFuel?.();
      }
    } else {
      this.outOfFuelTimer = 0;
    }

    // Tire dirt roost, exhaust flames & smoke, nitro jet, squash-stretch spring & tire skid marks
    this.updateAnimeJuiceAndSkids(dt, effectiveInput);
    this.emitDrivingParticles(simDt, effectiveInput);
    this.updateParticlesAndPopups(dt);

    // Smooth predictive camera framing (with smart airborne landing sightline)
    const groundUnderCar = this.terrain.getSurfaceHeight(this.body.x);
    const airAltitude = this.body.airborne ? Math.max(0, groundUnderCar - this.body.y - 68) : 0;
    const airFactor = Math.min(1, airAltitude / 260);
    const speedLookAhead = Math.max(85, Math.min(250, 115 + this.body.vx * 0.25));
    const targetCamX = this.body.x + speedLookAhead;
    const targetCamY =
      this.body.y - 42 + airFactor * 54 + Math.max(-50, Math.min(62, this.body.vy * 0.085));
    const speedRatio = Math.min(1, Math.hypot(this.body.vx, this.body.vy) / 760);
    const baseZoom =
      this.body.crashed || this.victoryReached
        ? 1.12
        : 1.0 - speedRatio * 0.13 - airFactor * 0.11;
    const targetZoom = Math.max(0.76, baseZoom + this.flipSlowMoIntensity * 0.14);

    const camRate = 1 - Math.exp(-6.5 * dt);
    this.cameraX += (targetCamX - this.cameraX) * camRate;
    this.cameraY += (targetCamY - this.cameraY) * camRate;
    this.cameraZoom += (targetZoom - this.cameraZoom) * (1 - Math.exp(-(3.2 + this.flipSlowMoIntensity * 3.5) * dt));

    return {
      finishedCrashSlowMo: this.body.crashed && this.crashSlowMoTimer >= 1.15,
      outOfFuelEnded,
      timeExpiredEnded,
      finishedVictory: this.victoryReached && this.victoryCelebrationTimer >= 1.2,
    };
  }

  private stepPhysicsSubsteps(dt: number, input: InputState, isIdle: boolean): boolean {
    const b = this.body;
    const SUBSTEPS = Math.hypot(b.vx, b.vy) > 450 ? 8 : 6;
    const h = dt / SUBSTEPS;
    const cfg = this.vehicleConfig;
    let crashedThisStep = false;

    // Smooth throttle response
    const targetThrottle = input.gas ? 1 : input.brake ? -0.7 : 0;
    b.throttleSmooth += (targetThrottle - b.throttleSmooth) * Math.min(1, dt * 10);

    // Nitro state
    const wantsNitro =
      !isIdle &&
      !b.crashed &&
      this.equippedGadget === 'nitro' &&
      input.nitro &&
      this.fuel > 0 &&
      b.nitroCharge > 0.04;
    b.nitroActive = wantsNitro;
    if (wantsNitro) {
      b.nitroCharge = Math.max(0, b.nitroCharge - dt * 0.42 * this.stats.nitroBurnScale);
    } else if (this.equippedGadget === 'nitro') {
      b.nitroCharge = Math.min(1, b.nitroCharge + dt * this.stats.nitroRechargeRate);
    }

    for (let s = 0; s < SUBSTEPS; s++) {
      // Gravity (reduced by Glider Wings OR Peak Rocket built-in Aero Lift when airborne!)
      const gliderActive =
        (this.equippedGadget === 'glider' || this.stats.passiveAeroGlide) &&
        b.airborne &&
        !b.crashed;
      const targetGlider = gliderActive ? 1 : 0;
      b.gliderDeploy += (targetGlider - b.gliderDeploy) * Math.min(1, h * 9);
      const gravScale = gliderActive ? this.stats.gliderGravityScale : 1.0;

      let fx = 0;
      let fy = cfg.mass * GRAVITY * gravScale;
      let torque = 0;

      // Air drag
      fx -= b.vx * 0.14 * cfg.mass;
      fy -= b.vy * 0.08 * cfg.mass;

      // Nitro jet thrust along chassis forward vector
      if (b.nitroActive) {
        const cos = Math.cos(b.angle);
        const sin = Math.sin(b.angle);
        const thrust = this.stats.nitroThrust * cfg.mass;
        fx += cos * thrust;
        fy += sin * thrust;
      }

      // Sync wheel mounts before contact tests
      this.syncWheelAndHeadWorldPositions(b);

      const cos = Math.cos(b.angle);
      const sin = Math.sin(b.angle);
      const downX = -sin;
      const downY = cos;

      const wheels: WheelState[] = [b.rearWheel, b.frontWheel];
      let groundedCount = 0;

      for (let wi = 0; wi < 2; wi++) {
        const w = wheels[wi];
        const mountX = b.x + w.localMountX * cos - w.localMountY * sin;
        const mountY = b.y + w.localMountX * sin + w.localMountY * cos;

        // Wheel hub if fully extended at rest
        const restHubX = mountX + downX * cfg.restSuspension;
        const restHubY = mountY + downY * cfg.restSuspension;

        // Multi-point terrain sample beneath wheel width for smooth bump response
        const sampleSpread = w.radius * 0.42;
        const hC = this.terrain.getSurfaceHeight(restHubX);
        const hL = this.terrain.getSurfaceHeight(restHubX - sampleSpread);
        const hR = this.terrain.getSurfaceHeight(restHubX + sampleSpread);
        const effectiveGroundY = Math.min(hC, (hL + hC + hR) / 3);
        const norm = this.terrain.getSurfaceNormal(restHubX);

        // Bridge weight sag interaction
        const bridge = this.terrain.getBridgeAt(restHubX);

        // Vertical projection of strut down axis
        const strutDownY = Math.max(0.22, downY);
        const maxHubYAtRest = mountY + downY * cfg.restSuspension;
        const pen = maxHubYAtRest + w.radius - effectiveGroundY;

        if (pen > 0 && downY > -0.15) {
          groundedCount++;
          w.grounded = true;
          w.normalX = norm.nx;
          w.normalY = norm.ny;

          // Compress strut length to sit tire cleanly on terrain
          const neededExtension = cfg.restSuspension - pen / strutDownY;
          const clampedExt = Math.max(cfg.minSuspension, Math.min(cfg.maxSuspension, neededExtension));
          w.extensionVel = (clampedExt - w.extension) / h;
          w.extension = clampedExt;

          const compression = Math.max(0, cfg.restSuspension - clampedExt);

          // Velocity of wheel attachment point on chassis
          const rx = w.worldX - b.x;
          const ry = w.worldY - b.y;
          const vxPt = b.vx - b.omega * ry;
          const vyPt = b.vy + b.omega * rx;

          // Velocity along upward surface normal (positive = separating, negative = compressing)
          const vn = vxPt * norm.nx + vyPt * norm.ny;

          // Spring + asymmetric damper (firmer on compression bump, smooth on rebound)
          const dampCoeff = vn < 0 ? this.stats.damperC * 1.18 : this.stats.damperC * 0.82;
          let fn = Math.max(0, this.stats.springK * compression - dampCoeff * vn);

          // Hard bump-stop protection if wheel fully compresses past minSuspension
          const bottomOut = cfg.minSuspension - neededExtension;
          if (bottomOut > 0) {
            fn += bottomOut * this.stats.springK * 4.5 + Math.max(0, -vn) * this.stats.damperC * 2.2;
            // Positional projection safeguard so wheel never clips under steep hills
            const corr = Math.min(bottomOut * 0.52, 8);
            b.x += norm.nx * corr;
            b.y += norm.ny * corr;
            if (vn < 0) {
              b.vx -= norm.nx * vn * 0.55;
              b.vy -= norm.ny * vn * 0.55;
            }
          }

          // Apply bridge elastic sag under tire load
          if (bridge) {
            bridge.sagOffset = Math.min(18, bridge.sagOffset + fn * h * 0.0045);
          }

          // Apply normal suspension force to chassis + rotational torque
          const fnX = norm.nx * fn;
          const fnY = norm.ny * fn;
          fx += fnX;
          fy += fnY;
          torque += rx * fnY - ry * fnX;

          // Tangent vector along slope pointing right (+x)
          const tx = -norm.ny;
          const ty = norm.nx;
          const vt = vxPt * tx + vyPt * ty;

          // Wheel drive distribution (Rear vs Front based on 4WD upgrade)
          const driveShare =
            w.id === 'rear'
              ? 1 - this.stats.frontDriveRatio
              : this.stats.frontDriveRatio;

          const rawBiomeGrip = this.biomeConfig.gripMultiplier;
          const adjustedBiomeGrip =
            rawBiomeGrip < 1
              ? 1 - (1 - rawBiomeGrip) * (1 - this.stats.terrainPenaltyResistance)
              : rawBiomeGrip;
          const effectiveGrip = this.stats.grip * adjustedBiomeGrip;

          let driveForce = 0;
          if (!isIdle && !b.crashed) {
            if (input.gas) {
              const speedFactor = Math.max(0, 1 - vt / (this.stats.maxSpeed * 1.06));
              // Extra climbing punch at low speeds
              const lowEndBoost = vt < 180 ? 1.38 : 1.0;
              driveForce =
                this.stats.torque * driveShare * effectiveGrip * lowEndBoost * (0.25 + 0.75 * speedFactor);
              w.angularVel += (driveForce / Math.max(12, w.radius)) * h * 0.48;
            } else if (input.brake) {
              if (vt > 32) {
                // Strong braking force
                driveForce = -Math.min(vt * 16, this.stats.torque * 0.95 * effectiveGrip) * 0.6;
              } else {
                // Controlled reverse gear
                const revFactor = Math.max(0, 1 - Math.abs(vt) / (this.stats.maxSpeed * 0.42));
                driveForce = -this.stats.torque * 0.55 * driveShare * effectiveGrip * revFactor;
              }
            } else {
              // Natural rolling resistance (gentle coasting, stops cleanly on idle)
              driveForce = -vt * (isIdle ? 4.5 : 0.48) * cfg.mass;
            }
          } else {
            // Parking brake on title screen or post-crash friction
            driveForce = -vt * (isIdle ? 7.5 : 2.2) * cfg.mass;
          }

          // Cap tangential traction by Coulomb friction proportional to load & tire grip
          const maxTraction = (fn * 1.15 + 260) * effectiveGrip;
          const clampedDrive = Math.max(-maxTraction, Math.min(maxTraction, driveForce));

          fx += tx * clampedDrive;
          fy += ty * clampedDrive;
          // Mild reaction torque at tire contact patch
          torque += (rx * (ty * clampedDrive) - ry * (tx * clampedDrive)) * 0.14;

          // Match wheel spin cleanly to ground speed + slight throttle slip for visual punch
          const targetAngVel = vt / w.radius + (input.gas && !b.crashed ? 3.5 * driveShare : 0);
          w.angularVel += (targetAngVel - w.angularVel) * Math.min(1, h * 26);
          w.skid = Math.abs(w.angularVel * w.radius - vt) / 200;
        } else {
          w.grounded = false;
          w.skid = 0;
          // Spring extends wheel smoothly back to rest length when airborne
          const extErr = cfg.restSuspension - w.extension;
          w.extensionVel += (extErr * 68 - w.extensionVel * 11) * h;
          w.extension = Math.max(
            cfg.minSuspension,
            Math.min(cfg.maxSuspension, w.extension + w.extensionVel * h)
          );

          // Freewheel spin in air under gas/brake
          if (!isIdle && !b.crashed) {
            if (input.gas) {
              w.angularVel = Math.min(48, w.angularVel + 45 * h);
            } else if (input.brake) {
              w.angularVel = Math.max(-28, w.angularVel - 45 * h);
            } else {
              w.angularVel *= Math.exp(-1.5 * h);
            }
          } else {
            w.angularVel *= Math.exp(-3 * h);
          }
        }

        w.spinAngle += w.angularVel * h;
      }

      b.airborne = groundedCount === 0;

      // Two-button pitch & wheelie torque (exact Hill Climb Racing feel!)
      if (!isIdle && !b.crashed) {
        if (b.airborne) {
          // Mid-air: Gas pitches nose UP / backward (counter-clockwise -> negative omega)
          // Brake pitches nose DOWN / forward (clockwise -> positive omega)
          if (input.gas) {
            torque -= cfg.airPitchStrength * cfg.inertia;
          }
          if (input.brake) {
            torque += cfg.airPitchStrength * cfg.inertia;
          }
        } else {
          // Grounded: Gas adds authentic wheelie nose-up pitch (progressive anti-backflip taper on steep hills)
          if (input.gas) {
            const wheelieTaper = b.angle < -0.58 ? 0 : b.angle < -0.42 ? 0.25 : 1.0;
            torque -= cfg.wheelieStrength * wheelieTaper * cfg.inertia;
          }
          if (input.brake) {
            torque += cfg.wheelieStrength * 0.72 * cfg.inertia;
          }
        }
      }

      // Angular damping (enhanced when Glider Wings are deployed in air!)
      const angDamp =
        (b.airborne ? 1.35 + (gliderActive ? this.stats.gliderDamping : 0) : 3.2) * cfg.inertia;
      torque -= b.omega * angDamp;

      // Integrate rigid body
      b.vx += (fx / cfg.mass) * h;
      b.vy += (fy / cfg.mass) * h;
      b.omega += (torque / cfg.inertia) * h;

      // Clamp extreme angular velocity for smooth playability
      b.omega = Math.max(-7.8, Math.min(7.8, b.omega));

      b.x += b.vx * h;
      b.y += b.vy * h;
      b.angle += b.omega * h;

      // Keep car from reversing behind starting hillside wall
      if (b.x < -75) {
        b.x = -75;
        if (b.vx < 0) b.vx = 0;
      }

      // Chassis bumper & belly protection (prevents clipping through sharp crests)
      const cos2 = Math.cos(b.angle);
      const sin2 = Math.sin(b.angle);
      const hullPoints = [
        { lx: -cfg.chassisWidth * 0.44, ly: 6 },
        { lx: 0, ly: 10 },
        { lx: cfg.chassisWidth * 0.44, ly: 6 },
      ];
      for (const pt of hullPoints) {
        const px = b.x + pt.lx * cos2 - pt.ly * sin2;
        const py = b.y + pt.lx * sin2 + pt.ly * cos2;
        const gy = this.terrain.getSurfaceHeight(px);
        if (py > gy) {
          const pen = py - gy;
          b.y -= pen * 0.85;
          if (b.vy > 0) b.vy *= 0.45;
          b.vx *= 0.92;
        }
      }

      // Driver head bob spring physics
      const headTargetAngle = Math.max(-0.5, Math.min(0.5, -b.omega * 0.14 - (b.vx * 0.00025)));
      b.headBobVel += ((headTargetAngle - b.headBobAngle) * 65 - b.headBobVel * 9) * h;
      b.headBobAngle += b.headBobVel * h;

      this.syncWheelAndHeadWorldPositions(b);

      // Driver Head / Roof Crash Detection (skipped while Revive Shield is active)
      if (!isIdle && !b.crashed && this.shieldTimer <= 0) {
        const headGroundY = this.terrain.getSurfaceHeight(b.headWorldX);
        const headRadius = 11;
        const headPen = b.headWorldY + headRadius - headGroundY;

        const roofX = b.x - cfg.roofLocalY * sin2;
        const roofY = b.y + cfg.roofLocalY * cos2;
        const roofGroundY = this.terrain.getSurfaceHeight(roofX);
        const roofPen = roofY + 6 - roofGroundY;

        const isInverted = Math.cos(b.angle) < -0.18;
        if (isInverted && groundedCount === 0 && Math.abs(b.vx) < 160) {
          b.upsideDownTimer += h;
        } else if (!isInverted) {
          b.upsideDownTimer = Math.max(0, b.upsideDownTimer - h * 2);
        }

        const headImpactValid =
          headPen > 2 &&
          (Math.cos(b.angle) < 0.35 || (Math.cos(b.angle) < 0.65 && b.vy > 180));
        if (headImpactValid || (roofPen > 4 && isInverted)) {
          // Bounce roof/head cleanly out of ground so it doesn't clip during crash slow-mo
          const push = Math.max(headPen, roofPen, 0);
          b.y -= push * 0.9;
          if (b.vy > 0) b.vy = -b.vy * 0.28;
          b.vx *= 0.55;
          b.omega *= 0.4;
          b.crashed = true;
          crashedThisStep = true;
        } else if (b.upsideDownTimer >= 1.55) {
          b.crashed = true;
          crashedThisStep = true;
        }
      } else if (b.crashed) {
        // Keep crashed chassis above ground during slow-motion tumble
        const headGroundY = this.terrain.getSurfaceHeight(b.headWorldX);
        if (b.headWorldY + 12 > headGroundY) {
          b.y -= b.headWorldY + 12 - headGroundY;
          if (b.vy > 0) b.vy = -b.vy * 0.2;
          b.vx *= 0.88;
        }
      }
    }

    // Update live Speed & RPM readouts (scaled to vehicle top-speed cap)
    const speedPx = Math.hypot(b.vx, b.vy);
    b.speedKmh = Math.min(this.stats.maxSpeedKmhCap, Math.round((speedPx / PIXELS_PER_METER) * 3.6));
    const wheelRpm =
      Math.max(Math.abs(b.rearWheel.angularVel), Math.abs(b.frontWheel.angularVel)) / 32;
    const targetRpm = b.crashed
      ? 0
      : Math.max(0.14, Math.min(1, 0.14 + wheelRpm * 0.65 + (input.gas ? 0.24 : 0) + (b.nitroActive ? 0.22 : 0)));
    b.rpm += (targetRpm - b.rpm) * Math.min(1, dt * 11);

    return crashedThisStep;
  }

  private updateCollectibles(dt: number, callbacks: PhysicsCallbacks): void {
    const b = this.body;
    const pickupRadius = this.vehicleConfig.chassisWidth * 0.52;
    const magnetRadius = this.stats.magnetRadius;

    // Coins
    for (let i = 0; i < this.terrain.coins.length; i++) {
      const c = this.terrain.coins[i];
      if (c.collected) continue;
      if (c.x < b.x - 420) continue;
      if (c.x > b.x + 480) break;

      const dx = b.x - c.x;
      const dy = b.y - c.y;
      const dist = Math.hypot(dx, dy);

      // Magnet gadget attraction
      if (magnetRadius > 0 && dist < magnetRadius) {
        c.magnetized = true;
      }
      if (c.magnetized && dist > 1) {
        const pullSpeed = 520 + (magnetRadius - Math.min(magnetRadius, dist)) * 1.4;
        c.x += (dx / dist) * pullSpeed * dt;
        c.y += (dy / dist) * pullSpeed * dt;
      }

      if (dist < pickupRadius) {
        c.collected = true;
        this.runCoins += c.value;
        this.coinStreak = Math.min(14, this.coinStreak + 1);
        this.coinStreakTimer = 0.85;
        this.addPopup(c.x, c.y - 14, `+${c.value}`, '#FDE047', undefined, c.value >= 100 ? 1.1 : 0.9);
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2 + Math.random() * 0.5;
          this.spawnParticle(
            c.x,
            c.y,
            Math.cos(a) * (65 + Math.random() * 70),
            Math.sin(a) * (65 + Math.random() * 70) - 45,
            3.5,
            0.5,
            '#FDE047',
            0.38,
            260,
            'coin'
          );
        }
        callbacks.onCoinPickup?.(c.value, c.x, c.y, this.coinStreak);
      }
    }

    // Fuel Cans
    for (let i = 0; i < this.terrain.fuelCans.length; i++) {
      const f = this.terrain.fuelCans[i];
      if (f.collected) continue;
      if (f.x < b.x - 320) continue;
      if (f.x > b.x + 320) break;

      const dist = Math.hypot(b.x - f.x, b.y - f.y);
      if (dist < pickupRadius + 14) {
        f.collected = true;
        this.fuel = this.maxFuel;
        this.outOfFuelTimer = 0;
        this.fuelCansCollected += 1;
        this.addPopup(f.x, f.y - 26, '+وقود', '#34D399', 'خزان ممتلئ', 1.15);
        for (let k = 0; k < 12; k++) {
          const a = (k / 12) * Math.PI * 2;
          this.spawnParticle(
            f.x,
            f.y,
            Math.cos(a) * (75 + Math.random() * 90),
            Math.sin(a) * (75 + Math.random() * 90) - 55,
            4.5,
            1,
            k % 2 === 0 ? '#34D399' : '#F87171',
            0.55,
            240,
            'fuel'
          );
        }
        callbacks.onFuelPickup?.(f.x, f.y);
      }
    }

    // Rare Gems
    for (let i = 0; i < this.terrain.gems.length; i++) {
      const g = this.terrain.gems[i];
      if (g.collected) continue;
      if (g.x < b.x - 360) continue;
      if (g.x > b.x + 360) break;

      const dist = Math.hypot(b.x - g.x, b.y - g.y);
      if (dist < pickupRadius + 16) {
        g.collected = true;
        this.runGems += 1;
        this.addPopup(g.x, g.y - 26, '+1 جوهرة', '#22D3EE', 'جوهرة نادرة!', 1.22);
        for (let k = 0; k < 16; k++) {
          const a = (k / 16) * Math.PI * 2;
          this.spawnParticle(
            g.x,
            g.y,
            Math.cos(a) * (85 + Math.random() * 110),
            Math.sin(a) * (85 + Math.random() * 110) - 65,
            4.5,
            1,
            k % 2 === 0 ? '#22D3EE' : '#E0F2FE',
            0.62,
            210,
            'gem'
          );
        }
        callbacks.onGemPickup?.(g.x, g.y);
      }
    }
  }

  private emitDrivingParticles(dt: number, input: InputState): void {
    const b = this.body;
    const cfg = this.vehicleConfig;
    const cos = Math.cos(b.angle);
    const sin = Math.sin(b.angle);

    // Exhaust smoke + high-RPM orange exhaust flame bursts
    this.exhaustTimer += dt * (input.gas ? 3.1 : 1.0);
    if (this.exhaustTimer > 0.12 && !b.crashed && this.fuel > 0) {
      this.exhaustTimer = 0;
      const exX = b.x - cfg.chassisWidth * 0.48 * cos - 6 * sin;
      const exY = b.y - cfg.chassisWidth * 0.48 * sin + 6 * cos;
      this.spawnParticle(
        exX,
        exY,
        b.vx * 0.25 - cos * (55 + Math.random() * 40),
        b.vy * 0.25 - sin * 35 - 18 - Math.random() * 20,
        4.5 + (input.gas ? 3 : 0),
        16,
        'rgba(215, 224, 232, 0.42)',
        0.58,
        -35,
        'smoke'
      );
      if (input.gas && b.rpm > 0.72 && !b.nitroActive) {
        const isRocket = cfg.id === 'peak_rocket';
        this.spawnParticle(
          exX,
          exY,
          b.vx * 0.2 - cos * (150 + Math.random() * 90),
          b.vy * 0.2 - sin * (150 + Math.random() * 90),
          isRocket ? 7.5 : 6.5,
          1,
          isRocket
            ? Math.random() > 0.45
              ? '#22D3EE'
              : '#7DD3FC'
            : Math.random() > 0.45
              ? '#F97316'
              : '#FDE047',
          0.16,
          0,
          'nitro'
        );
      }
    }

    // Nitro jet flame
    if (b.nitroActive) {
      const exX = b.x - cfg.chassisWidth * 0.52 * cos;
      const exY = b.y - cfg.chassisWidth * 0.52 * sin;
      for (let i = 0; i < 3; i++) {
        this.spawnParticle(
          exX + (Math.random() - 0.5) * 7,
          exY + (Math.random() - 0.5) * 7,
          b.vx * 0.2 - cos * (270 + Math.random() * 150),
          b.vy * 0.2 - sin * (270 + Math.random() * 150) + (Math.random() - 0.5) * 44,
          7.5 + Math.random() * 4.5,
          1,
          i === 0 ? '#38BDF8' : i === 1 ? '#7DD3FC' : '#FBBF24',
          0.22 + Math.random() * 0.1,
          0,
          'nitro'
        );
      }
    }

    // Wheel gravel/sand/snow/mud spray
    this.dirtTimer += dt;
    if (this.dirtTimer > 0.038) {
      this.dirtTimer = 0;
      const wheels = [b.rearWheel, b.frontWheel];
      for (const w of wheels) {
        if (w.grounded && (Math.abs(b.vx) > 85 || (input.gas && w.skid > 0.2))) {
          const kick = Math.min(1.2, Math.abs(b.vx) / 360 + w.skid * 0.45);
          if (Math.random() < 0.52 + kick * 0.35) {
            const kickPrimary =
              this.terrain.biomeId === 'desert' ||
              this.terrain.biomeId === 'baghdad' ||
              this.terrain.biomeId === 'cairo'
                ? '#E0A952'
                : this.terrain.biomeId === 'volcano'
                  ? '#382B2F'
                  : this.terrain.biomeId === 'tokyo'
                    ? '#38BDF8'
                    : this.terrain.biomeId === 'snow' || this.activeWeather === 'snow'
                      ? '#E8F4FD'
                      : this.terrain.biomeId === 'dubai'
                        ? '#64748B'
                        : this.terrain.biomeId === 'forest'
                          ? '#46352A'
                          : '#7C4D30';
            const kickSecondary =
              this.terrain.biomeId === 'desert' ||
              this.terrain.biomeId === 'baghdad' ||
              this.terrain.biomeId === 'cairo'
                ? '#C67B39'
                : this.terrain.biomeId === 'volcano'
                  ? '#FB923C'
                  : this.terrain.biomeId === 'tokyo'
                    ? '#F43F5E'
                    : this.terrain.biomeId === 'snow' || this.activeWeather === 'snow'
                      ? '#BFD9EC'
                      : this.terrain.biomeId === 'dubai'
                        ? '#D4A55B'
                        : this.terrain.biomeId === 'forest'
                          ? '#2F6846'
                          : '#588B38';
            this.spawnParticle(
              w.worldX - w.normalY * w.radius * 0.3,
              w.worldY + w.radius * 0.85,
              -b.vx * (0.3 + Math.random() * 0.22) + (Math.random() - 0.5) * 60,
              -52 - Math.random() * 105 * kick,
              3 + Math.random() * 3.5,
              0.8,
              Math.random() > 0.35 ? kickPrimary : kickSecondary,
              0.36 + Math.random() * 0.24,
              490,
              'dirt'
            );
          }
        }
      }
    }
  }

  registerComboAction(steps = 1): void {
    this.comboCount += Math.max(1, steps);
    this.comboMultiplier = Math.min(5, 1 + this.comboCount);
    this.comboTimer = COMBO_DURATION;
  }

  private recordGhostSample(dt: number): void {
    if (this.recordedGhostSamples.length >= 600) return;
    this.ghostSampleTimer += dt;
    if (this.recordedGhostSamples.length === 0 || this.ghostSampleTimer >= 0.12) {
      this.ghostSampleTimer = 0;
      this.recordedGhostSamples.push([
        Math.round(this.elapsedTime * 100) / 100,
        Math.round(this.body.x * 10) / 10,
        Math.round(this.body.y * 10) / 10,
        Math.round(this.body.angle * 1000) / 1000,
      ]);
    }
  }

  getGhostPose(): {
    x: number;
    y: number;
    angle: number;
    vehicleId: VehicleId;
    distance: number;
  } | null {
    const rec = this.ghostRecording;
    if (!rec || rec.samples.length < 2) return null;
    const samples = rec.samples;
    const t = this.elapsedTime;
    const last = samples[samples.length - 1];
    if (t >= last[0]) {
      return {
        x: last[1],
        y: last[2],
        angle: last[3],
        vehicleId: rec.vehicleId,
        distance: rec.distance,
      };
    }

    // Binary search for bracketing ghost samples
    let lo = 0;
    let hi = samples.length - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (samples[mid][0] <= t) lo = mid;
      else hi = mid;
    }
    const a = samples[lo];
    const b = samples[hi];
    const span = Math.max(0.0001, b[0] - a[0]);
    const frac = Math.max(0, Math.min(1, (t - a[0]) / span));
    // Shortest-angle interpolation so ghost flips smoothly
    let dAng = b[3] - a[3];
    while (dAng > Math.PI) dAng -= Math.PI * 2;
    while (dAng < -Math.PI) dAng += Math.PI * 2;

    return {
      x: a[1] + (b[1] - a[1]) * frac,
      y: a[2] + (b[2] - a[2]) * frac,
      angle: a[3] + dAng * frac,
      vehicleId: rec.vehicleId,
      distance: rec.distance,
    };
  }

  private updateRoadInteractions(dt: number, callbacks: PhysicsCallbacks): void {
    const b = this.body;
    const cfg = this.vehicleConfig;
    const wheelClearance =
      Math.max(cfg.rearWheelRadius, cfg.frontWheelRadius) + cfg.mountOffsetY + cfg.restSuspension * 0.5;
    const vehicleCenterY = b.y + wheelClearance * 0.35;

    // 1. Boost Ramps (Turbo Jump Pads)
    for (let i = 0; i < this.terrain.boostRamps.length; i++) {
      const ramp = this.terrain.boostRamps[i];
      if (ramp.cooldown > 0) ramp.cooldown = Math.max(0, ramp.cooldown - dt);
      if (ramp.flashTimer > 0) ramp.flashTimer = Math.max(0, ramp.flashTimer - dt);
      if (ramp.cooldown > 0) continue;

      if (Math.abs(b.x - ramp.x) < ramp.width * 0.58 && Math.abs(vehicleCenterY - (ramp.y - 24)) < 66) {
        ramp.cooldown = 1.6;
        ramp.flashTimer = 0.65;
        this.boostRampsHit += 1;
        this.registerComboAction(1);

        const cosR = Math.cos(ramp.angle);
        const sinR = Math.sin(ramp.angle);
        const launchBoost = 250 * this.stats.boostRampBonus;
        b.vx = Math.min(this.stats.maxSpeed * 1.4, Math.max(b.vx + cosR * launchBoost, 520 * this.stats.boostRampBonus));
        b.vy = Math.min(b.vy + sinR * launchBoost - 145, -185);
        b.omega -= 0.45; // slight heroic nose-up jump attitude
        if (this.equippedGadget === 'nitro') {
          b.nitroCharge = Math.min(1, b.nitroCharge + 0.22);
        }

        this.squashOffset = -0.1;
        this.squashVel = -1.1;
        this.impactFlash = Math.max(this.impactFlash, 0.9);
        this.impactFlashColor = '#22D3EE';
        this.trauma = Math.min(1, this.trauma + 0.34);

        this.addPopup(
          ramp.x,
          ramp.y - 72,
          this.comboMultiplier > 1 ? `منصة تسريع! ×${this.comboMultiplier}` : 'منصة تسريع! ⚡',
          '#22D3EE',
          '+22% نيترو',
          1.2
        );

        for (let p = 0; p < 16; p++) {
          this.spawnParticle(
            ramp.x + (Math.random() - 0.5) * ramp.width * 0.7,
            ramp.y - 6,
            -cosR * (120 + Math.random() * 190),
            -60 - Math.random() * 170,
            5.5 + Math.random() * 3,
            1,
            p % 2 === 0 ? '#22D3EE' : '#FDE047',
            0.34 + Math.random() * 0.14,
            260,
            'spark'
          );
        }
        callbacks.onBoostRamp?.();
      }
    }

    // 2. Breakable Crates & Nitro Barrels
    const hitHalfW = cfg.chassisWidth * 0.58;
    const hitHalfH = cfg.chassisHeight * 0.65 + wheelClearance * 0.65;
    for (let i = 0; i < this.terrain.crates.length; i++) {
      const crate = this.terrain.crates[i];
      if (crate.broken) continue;
      if (Math.abs(crate.x - b.x) > hitHalfW + crate.width * 0.55) continue;
      if (Math.abs(crate.y - vehicleCenterY) > hitHalfH + crate.height * 0.65) continue;

      crate.broken = true;
      this.cratesSmashed += 1;
      this.registerComboAction(1);

      const reward = crate.rewardCoins * this.comboMultiplier;
      this.runCoins += reward;
      if (this.equippedGadget === 'nitro') {
        b.nitroCharge = Math.min(1, b.nitroCharge + (crate.kind === 'barrel' ? 0.18 : 0.1));
      }

      this.trauma = Math.min(1, this.trauma + 0.24);
      this.hitstop = Math.max(this.hitstop, 0.018);
      this.squashOffset = Math.min(0.14, this.squashOffset + 0.055);
      if (crate.kind === 'barrel') {
        this.impactFlash = Math.max(this.impactFlash, 0.65);
        this.impactFlashColor = '#FB923C';
      }

      this.addPopup(
        crate.x,
        crate.y - 42,
        this.comboMultiplier > 1 ? `تحطيم ×${this.comboMultiplier}!` : 'تحطيم!',
        crate.kind === 'supply' ? '#FACC15' : crate.kind === 'barrel' ? '#FB923C' : '#FDE68A',
        `+${reward} عملة`,
        1.08
      );

      const debrisPrimary =
        crate.kind === 'barrel' ? '#EF4444' : crate.kind === 'supply' ? '#F59E0B' : '#B45309';
      const debrisSecondary =
        crate.kind === 'barrel' ? '#FDE047' : crate.kind === 'supply' ? '#FEF08A' : '#D97706';

      for (let p = 0; p < 12; p++) {
        this.spawnParticle(
          crate.x + (Math.random() - 0.5) * 18,
          crate.y + (Math.random() - 0.5) * 16,
          b.vx * 0.45 + (Math.random() - 0.2) * 260,
          -95 - Math.random() * 190,
          5.5 + Math.random() * 4,
          1.5,
          p % 2 === 0 ? debrisPrimary : debrisSecondary,
          0.48 + Math.random() * 0.22,
          540,
          p % 3 === 0 ? 'spark' : 'dirt'
        );
      }
      if (crate.kind === 'barrel') {
        for (let p = 0; p < 4; p++) {
          this.spawnParticle(
            crate.x + (Math.random() - 0.5) * 16,
            crate.y - 4,
            (Math.random() - 0.5) * 120,
            -45 - Math.random() * 75,
            8,
            20,
            '#FDBA74',
            0.38,
            -30,
            'smoke'
          );
        }
      }

      callbacks.onCrateSmash?.(reward, crate.kind);
    }
  }

  private getBiomeDirtColor(): string {
    const id = this.terrain.biomeId;
    if (id === 'desert' || id === 'baghdad' || id === 'cairo') return '#D99B43';
    if (id === 'snow' || this.activeWeather === 'snow') return '#E2F1FC';
    if (id === 'volcano') return '#3A2C30';
    if (id === 'tokyo') return '#38BDF8';
    if (id === 'dubai') return '#64748B';
    if (id === 'forest') return '#46352A';
    return '#8B5E3C';
  }

  private getSkidMarkColor(): string {
    const id = this.terrain.biomeId;
    if (id === 'snow' || this.activeWeather === 'snow') return 'rgba(148, 184, 214, 0.55)';
    if (id === 'desert' || id === 'baghdad' || id === 'cairo') return 'rgba(92, 52, 22, 0.48)';
    if (id === 'forest') return 'rgba(30, 22, 16, 0.58)';
    if (id === 'tokyo') return 'rgba(56, 189, 248, 0.34)';
    if (id === 'volcano') return 'rgba(249, 115, 22, 0.34)';
    return 'rgba(15, 23, 42, 0.52)';
  }

  private addSkidSegment(x1: number, y1: number, x2: number, y2: number, width: number): void {
    const seg = this.skidMarks[this.skidCursor];
    this.skidCursor = (this.skidCursor + 1) % SKID_POOL_SIZE;
    seg.active = true;
    seg.x1 = x1;
    seg.y1 = y1;
    seg.x2 = x2;
    seg.y2 = y2;
    seg.width = width;
    seg.color = this.getSkidMarkColor();
    seg.alpha = 0.85;
  }

  private updateAnimeJuiceAndSkids(dt: number, input: InputState): void {
    const b = this.body;

    // 1. Trigger crisp anime impact flash & horizontal stretch kick on Nitro rising edge
    if (b.nitroActive && !this.wasNitroActive && !b.crashed) {
      this.impactFlash = Math.max(this.impactFlash, 0.85);
      this.impactFlashColor = '#38BDF8';
      this.squashOffset = Math.min(0.16, this.squashOffset + 0.08);
      this.squashVel += 0.9;
    }
    this.wasNitroActive = b.nitroActive;

    // 2. Decay short 2-3 frame anime impact flash
    if (this.impactFlash > 0) {
      this.impactFlash = Math.max(0, this.impactFlash - dt * 6.8);
    }

    // 3. Spring-damped Squash & Stretch solver (preserves volume: X = 1 + s, Y = 1 - s)
    const targetOffset = b.nitroActive
      ? 0.055
      : b.airborne && b.vy < -180
        ? -0.045
        : 0;
    const springK = 165;
    const damping = 15;
    const force = (targetOffset - this.squashOffset) * springK - this.squashVel * damping;
    this.squashVel += force * dt;
    this.squashOffset = Math.max(-0.14, Math.min(0.2, this.squashOffset + this.squashVel * dt));
    this.squashX = 1 + this.squashOffset;
    this.squashY = 1 - this.squashOffset * 0.9;

    // 4. Record persistent tire skid marks on braking, high wheelspin, or nitro launch
    const skidActive =
      !b.crashed &&
      (b.nitroActive ||
        (input.brake && Math.abs(b.vx) > 95) ||
        (input.gas && b.rearWheel.skid > 0.25 && Math.abs(b.vx) > 70));

    const recordWheel = (
      w: WheelState,
      prevX: number,
      prevY: number
    ): [number, number] => {
      if (!w.grounded || !skidActive) {
        return [NaN, NaN];
      }
      const cx = w.worldX - w.normalX * (w.radius * 0.92);
      const cy = w.worldY - w.normalY * (w.radius * 0.92);
      if (Number.isFinite(prevX) && Number.isFinite(prevY)) {
        const dist = Math.hypot(cx - prevX, cy - prevY);
        if (dist >= 5 && dist <= 72) {
          this.addSkidSegment(prevX, prevY, cx, cy, Math.max(3.5, w.radius * 0.22));
          return [cx, cy];
        }
        if (dist > 72) {
          return [cx, cy];
        }
        return [prevX, prevY];
      }
      return [cx, cy];
    };

    [this.prevRearSkidX, this.prevRearSkidY] = recordWheel(
      b.rearWheel,
      this.prevRearSkidX,
      this.prevRearSkidY
    );
    [this.prevFrontSkidX, this.prevFrontSkidY] = recordWheel(
      b.frontWheel,
      this.prevFrontSkidX,
      this.prevFrontSkidY
    );

    // Gentle fade on old skid tracks so memory stays clean and natural
    for (let i = 0; i < SKID_POOL_SIZE; i++) {
      const seg = this.skidMarks[i];
      if (!seg.active) continue;
      seg.alpha -= dt * 0.085;
      if (seg.alpha <= 0.02) {
        seg.active = false;
      }
    }
  }

  private updateParticlesAndPopups(dt: number): void {
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.alpha = 1 - p.life / p.maxLife;
    }

    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.life += dt;
      pop.y += pop.vy * dt;
      pop.vy *= Math.exp(-2.2 * dt);
      if (pop.life >= pop.maxLife) {
        this.popups.splice(i, 1);
      }
    }
  }

  private setHazardAlert(msg: string, duration = 1.4): void {
    this.hazardAlert = msg;
    this.hazardAlertTimer = Math.max(this.hazardAlertTimer, duration);
  }

  /**
   * Simulates the 4 Extreme Environmental Hazards:
   * 1) Collapsing rickety bridges dropping plank-by-plank behind the player
   * 2) Flowing river crossings with water drag & animated cyan-white anime splashes
   * 3) Falling mountain boulders tumbling downhill when triggered
   * 4) Erupting volcano lava geysers cycling calm -> warning -> roaring molten plume
   */
  private updateHazards(dt: number, callbacks: PhysicsCallbacks): void {
    const b = this.body;
    const resist = this.stats.hazardResistance; // 0..0.7 (Titan 6x6 = 0.70!)

    // 1. Collapsing Bridges
    for (let i = 0; i < this.terrain.bridges.length; i++) {
      const br = this.terrain.bridges[i];
      if (!br.collapsing) continue;
      if (!br.collapseTriggered && b.x >= br.startX + 18 && b.x <= br.endX) {
        br.collapseTriggered = true;
        this.setHazardAlert('جسر ينهار! أسرع!', 1.8);
        this.addPopup(b.x + 60, b.y - 78, 'جسر ينهار!', '#FB923C', 'اضغط البنزين أو النيترو!', 1.15);
        callbacks.onHazardImpact?.('bridge');
      }
      if (br.collapseTriggered && (br.collapseProgress ?? 0) < 1.18) {
        br.collapseProgress = Math.min(1.18, (br.collapseProgress ?? 0) + dt * 0.44);
        br.sagOffset = Math.min(18, br.sagOffset + dt * 16);
        const edgeX = br.startX + (br.endX - br.startX) * Math.min(1, br.collapseProgress);
        if (Math.random() < 0.45 && edgeX < br.endX) {
          const edgeY = this.terrain.getSurfaceHeight(edgeX);
          this.spawnParticle(
            edgeX,
            edgeY + 4,
            (Math.random() - 0.5) * 90,
            60 + Math.random() * 110,
            5.5,
            2,
            '#92400E',
            0.55,
            520,
            'dirt'
          );
        }
      }
    }

    // 2. Flowing River Crossings (water drag + bright anime water plumes)
    const activeRiver = this.terrain.getRiverAt(b.x);
    if (activeRiver && b.y + 34 >= activeRiver.waterY) {
      const dragStrength = 0.72 * (1 - resist);
      if (Math.abs(b.vx) > 45) {
        b.vx *= Math.exp(-dragStrength * dt);
      }
      if (b.x < activeRiver.startX + 65) {
        this.setHazardAlert('عبور نهر جارٍ!', 1.0);
      }
      this.waterSplashTimer += dt;
      if (this.waterSplashTimer >= 0.045 && Math.abs(b.vx) > 55) {
        this.waterSplashTimer = 0;
        const splashCount = Math.abs(b.vx) > 220 ? 4 : 2;
        for (let k = 0; k < splashCount; k++) {
          this.spawnParticle(
            b.x + (Math.random() - 0.5) * 58,
            activeRiver.waterY,
            -b.vx * 0.28 + (Math.random() - 0.5) * 110,
            -110 - Math.random() * 165,
            5.5 + Math.random() * 3.5,
            1.5,
            k % 2 === 0 ? '#E0F2FE' : '#38BDF8',
            0.46 + Math.random() * 0.16,
            540,
            'water'
          );
        }
      }
    }

    // 3. Falling Mountain Boulders / Landslides
    for (let i = 0; i < this.terrain.boulders.length; i++) {
      const rock = this.terrain.boulders[i];
      if (!rock.triggered && b.x >= rock.triggerX) {
        rock.triggered = true;
        this.setHazardAlert('احذر! صخور متساقطة!', 1.7);
      }
      if (!rock.triggered) continue;
      if (rock.x < b.x - 900) continue;

      rock.vy += GRAVITY * 0.85 * dt;
      rock.x += rock.vx * dt;
      rock.y += rock.vy * dt;
      rock.rotation += (rock.vx / Math.max(12, rock.radius)) * dt;

      const groundY = this.terrain.getSurfaceHeight(rock.x);
      if (rock.y + rock.radius >= groundY) {
        rock.y = groundY - rock.radius;
        if (rock.vy > 110) {
          rock.vy = -rock.vy * 0.42;
          for (let k = 0; k < 4; k++) {
            this.spawnParticle(
              rock.x,
              groundY,
              (Math.random() - 0.5) * 110,
              -70 - Math.random() * 80,
              4.5,
              1,
              '#78716C',
              0.42,
              460,
              'dirt'
            );
          }
        } else {
          rock.vy = 0;
        }
        const norm = this.terrain.getSurfaceNormal(rock.x);
        rock.vx += norm.nx * 240 * dt;
        rock.vx = Math.max(-290, Math.min(-75, rock.vx));
      }

      if (!rock.hitPlayer && Math.hypot(rock.x - b.x, rock.y - b.y) < rock.radius + 36) {
        rock.hitPlayer = true;
        const knock = 1 - resist * 0.72;
        b.vx *= Math.max(0.42, 1 - 0.46 * knock);
        b.vy = Math.min(b.vy, -135 * knock);
        b.omega -= 1.6 * knock;
        this.trauma = Math.min(1, this.trauma + 0.52 * knock);
        this.hitstop = Math.max(this.hitstop, 0.024);
        this.impactFlash = Math.max(this.impactFlash, 0.72);
        this.impactFlashColor = '#F97316';
        this.addPopup(
          rock.x,
          rock.y - 42,
          resist > 0.5 ? 'درع تايتان صدّ الصخرة!' : 'اصطدام صخري!',
          resist > 0.5 ? '#38BDF8' : '#FB923C',
          undefined,
          1.12
        );
        for (let k = 0; k < 12; k++) {
          this.spawnParticle(
            rock.x,
            rock.y,
            (Math.random() - 0.5) * 240,
            -90 - Math.random() * 170,
            5.5,
            1.5,
            k % 2 === 0 ? '#78716C' : '#FACC15',
            0.48,
            520,
            k % 3 === 0 ? 'spark' : 'dirt'
          );
        }
        callbacks.onHazardImpact?.('boulder');
      }
    }

    // 4. Erupting Volcano Lava Geysers
    for (let i = 0; i < this.terrain.lavaGeysers.length; i++) {
      const g = this.terrain.lavaGeysers[i];
      if (g.hitCooldown > 0) g.hitCooldown = Math.max(0, g.hitCooldown - dt);
      if (Math.abs(g.x - b.x) > 1200) continue;

      const phase = (this.elapsedTime + g.cycleOffset) % 4.3;
      g.warning = phase >= 1.8 && phase < 2.9;
      g.active = phase >= 2.9;

      if (g.warning && g.x > b.x && g.x - b.x < 360) {
        this.setHazardAlert('احذر! فوّهة بركان تثور!', 1.0);
      }

      if (g.active && Math.random() < 0.42) {
        this.spawnParticle(
          g.x + (Math.random() - 0.5) * 26,
          g.y - Math.random() * g.eruptHeight * 0.85,
          (Math.random() - 0.5) * 75,
          -140 - Math.random() * 170,
          5.5,
          1.5,
          Math.random() > 0.4 ? '#FB923C' : '#FEF08A',
          0.42,
          260,
          'spark'
        );
      }

      if (
        g.active &&
        g.hitCooldown <= 0 &&
        Math.abs(b.x - g.x) < 42 &&
        b.y > g.y - g.eruptHeight &&
        b.y < g.y + 24
      ) {
        g.hitCooldown = 1.4;
        const knock = 1 - resist * 0.72;
        b.vy = Math.min(b.vy, -280 * knock);
        b.vx *= Math.max(0.55, 1 - 0.34 * knock);
        this.trauma = Math.min(1, this.trauma + 0.55 * knock);
        this.impactFlash = Math.max(this.impactFlash, 0.82);
        this.impactFlashColor = '#EF4444';
        this.addPopup(
          g.x,
          b.y - 68,
          resist > 0.5 ? 'درع تايتان قاوم الحمم!' : 'انفجار حمم بركانية!',
          resist > 0.5 ? '#38BDF8' : '#F87171',
          undefined,
          1.16
        );
        callbacks.onHazardImpact?.('lava');
      }
    }
  }

  /**
   * Simulates the live AI Rival Racer along the exact terrain surface with smooth
   * rubber-banded competitive speed so head-to-head races stay thrilling.
   */
  private updateRival(dt: number): void {
    const r = this.rival;
    if (!r.active) return;

    const deltaX = this.body.x - r.x; // positive = player ahead
    // Competitive rubber-band target speed matching player's upgrade tier
    const baseCruise = Math.min(this.stats.maxSpeed * 0.74, 480);
    const rubberBand = Math.max(-95, Math.min(155, deltaX * 0.28));
    const targetSpeed = this.victoryReached ? 0 : Math.max(140, baseCruise + rubberBand);

    r.vx += (targetSpeed - r.vx) * Math.min(1, dt * 2.6);
    if (this.terrain.hasFinishLine && r.x >= this.terrain.finishX + 90) {
      r.vx *= Math.exp(-3.5 * dt);
    }
    r.x += r.vx * dt;
    r.wheelSpin += (r.vx / 24) * dt;

    const groundY = this.terrain.getSurfaceHeight(r.x);
    const norm = this.terrain.getSurfaceNormal(r.x);
    const targetAngle = Math.atan2(norm.nx, -norm.ny);
    const targetY = groundY - 34;
    r.y += (targetY - r.y) * Math.min(1, dt * 14);
    r.angle += (targetAngle - r.angle) * Math.min(1, dt * 12);
  }
}
