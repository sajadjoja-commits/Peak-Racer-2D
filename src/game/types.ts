export type GamePhase =
  | 'title'
  | 'playing'
  | 'paused'
  | 'crashing'
  | 'gameover';

export type BiomeId =
  | 'highlands'
  | 'desert'
  | 'baghdad'
  | 'forest'
  | 'dubai'
  | 'kurdistan'
  | 'snow'
  | 'cairo'
  | 'volcano'
  | 'tokyo';

export type GameMode = 'stages' | 'endless' | 'time_attack' | 'hazards';

export type VehicleId =
  | 'buggy'
  | 'rally'
  | 'monster'
  | 'cyber_gt'
  | 'titan_6x6'
  | 'desert_beast'
  | 'peak_rocket';

export type UpgradeKey = 'engine' | 'suspension' | 'tires' | 'fuel' | 'awd';

export type GadgetId = 'nitro' | 'magnet' | 'glider';

export type GameOverReason = 'flipped' | 'fuel' | 'time' | 'victory';

export type CameraViewMode = 'side' | 'cockpit';

export type GraphicsQuality = 'high' | 'medium' | 'low';

export type ControlSize = 'standard' | 'large';

export type VehicleSkinId =
  | 'stock'
  | 'crimson_drift'
  | 'cobalt_turbo'
  | 'midnight_neon'
  | 'desert_camo'
  | 'royal_gold'
  | 'tokyo_cyber';

export interface VehicleSkinConfig {
  id: VehicleSkinId;
  name: string;
  decalLabel: string;
  primaryColor: string | null;
  secondaryColor: string | null;
  accentColor: string | null;
  stripeStyle: 'none' | 'racing_stripe' | 'cyber_bolt' | 'camo_band' | 'gold_trim';
  costCoins: number;
  costGems: number;
}

export type DailyMissionKind =
  | 'flips'
  | 'coins'
  | 'distance'
  | 'fuel_cans'
  | 'baghdad_coins'
  | 'stage_clear';

export interface DailyMissionConfig {
  id: string;
  kind: DailyMissionKind;
  title: string;
  target: number;
  rewardCoins: number;
  rewardGems: number;
  accentColor: string;
}

export interface DailyMissionState {
  dateKey: string;
  progress: Record<string, number>;
  claimedIds: string[];
}

export interface GameSettings {
  sfxVolume: number; // 0..1
  musicVolume: number; // 0..1
  graphicsQuality: GraphicsQuality;
  screenShake: boolean;
  hapticsEnabled: boolean;
  controlSize: ControlSize;
  defaultCamera: CameraViewMode;
}

export interface RenderOptions {
  graphicsQuality: GraphicsQuality;
  screenShake: boolean;
}

export type WeatherKind = 'dust' | 'rain' | 'snow' | 'clear';

export interface BiomeConfig {
  id: BiomeId;
  stageNumber: number;
  name: string;
  subtitle: string;
  stageLengthMeters: number;
  completionBonus: number;
  completionGems: number;
  gripMultiplier: number;
  difficultyBias: number; // 0..0.45 extra slope/crest challenge for later cities
  skyTop: string;
  skyMid: string;
  skyHorizon: string;
  sunColor: string;
  sunGlow: string;
  sunYRatio: number;
  sunXRatio: number;
  farMountain: string;
  midMountain: string;
  nearRidge: string;
  fogColor: string;
  fogAlpha: number;
  grassTop: string;
  grassHighlight: string;
  grassShadow: string;
  dirtTop: string;
  dirtMid: string;
  dirtDeep: string;
  rockColor: string;
  treeFar: string;
  treeNear: string;
  weatherType: WeatherKind;
  headlightsOn: boolean;
  accentHex: string;
  bridgeStyle: 'wood' | 'stone' | 'highway';
  gemUnlockCost?: number;
  isNew?: boolean;
}

export interface MilestoneConfig {
  id: string;
  title: string;
  description: string;
  rewardCoins: number;
  rewardGems: number;
  targetType: 'distance' | 'stages';
  targetValue: number;
}

export type VehiclePerkId =
  | 'eco_climber'
  | 'turbo_landing'
  | 'terrain_crusher'
  | 'cyber_overdrive'
  | 'hazard_armor'
  | 'gold_rollcage'
  | 'aero_jet';

export interface VehiclePerkConfig {
  id: VehiclePerkId;
  name: string;
  shortLabel: string;
  description: string;
  accentColor: string;
}

export interface VehicleConfig {
  id: VehicleId;
  name: string;
  tagline: string;
  perk: VehiclePerkConfig;
  cost: number;
  gemCost: number;
  exclusiveTier?: 'pro_bundle' | 'pro_gems';
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  chassisWidth: number;
  chassisHeight: number;
  wheelBaseHalf: number;
  rearWheelRadius: number;
  frontWheelRadius: number;
  mountOffsetY: number;
  restSuspension: number;
  minSuspension: number;
  maxSuspension: number;
  mass: number;
  inertia: number;
  baseTorque: number;
  baseMaxSpeed: number;
  baseSpringK: number;
  baseDamperC: number;
  baseGrip: number;
  baseFuelSeconds: number;
  airPitchStrength: number;
  wheelieStrength: number;
  driverHeadLocalX: number;
  driverHeadLocalY: number;
  roofLocalY: number;
}

export interface UpgradeLevels {
  engine: number;
  suspension: number;
  tires: number;
  fuel: number;
  awd: number;
}

export interface GadgetConfig {
  id: GadgetId;
  name: string;
  shortLabel: string;
  description: string;
  unlockCost: number;
  maxLevel: number;
  accentColor: string;
}

export type GhostSample = [number, number, number, number]; // [t, x, y, angle]

export interface GhostRecording {
  distance: number;
  vehicleId: VehicleId;
  samples: GhostSample[];
}

export interface SaveData {
  coins: number;
  gems: number;
  bestDistance: number;
  bestEndlessDistance: number;
  bestTimeAttackDistance: number;
  bestByBiome: Record<BiomeId, number>;
  ghostsByBiome: Partial<Record<BiomeId, GhostRecording>>;
  selectedBiome: BiomeId;
  selectedMode: GameMode;
  unlockedBiomes: BiomeId[];
  completedBiomes: BiomeId[];
  selectedVehicle: VehicleId;
  unlockedVehicles: VehicleId[];
  unlockedSkins: VehicleSkinId[];
  equippedSkins: Record<VehicleId, VehicleSkinId>;
  upgrades: Record<VehicleId, UpgradeLevels>;
  equippedGadget: GadgetId;
  unlockedGadgets: GadgetId[];
  gadgetLevels: Record<GadgetId, number>;
  lastDailyClaimDate: string | null;
  dailyStreak: number;
  dailyMissions: DailyMissionState;
  claimedMilestones: string[];
  removeAdsOwned: boolean;
  muted: boolean;
  settings: GameSettings;
}

export interface InputState {
  gas: boolean;
  brake: boolean;
  nitro: boolean;
}

export interface WheelState {
  id: 'rear' | 'front';
  localMountX: number;
  localMountY: number;
  radius: number;
  extension: number;
  extensionVel: number;
  worldX: number;
  worldY: number;
  spinAngle: number;
  angularVel: number;
  grounded: boolean;
  normalX: number;
  normalY: number;
  skid: number;
}

export interface VehicleBody {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  omega: number;
  rearWheel: WheelState;
  frontWheel: WheelState;
  headWorldX: number;
  headWorldY: number;
  headBobAngle: number;
  headBobVel: number;
  rpm: number; // 0..1 normalized
  speedKmh: number;
  throttleSmooth: number;
  airborne: boolean;
  nitroActive: boolean;
  nitroCharge: number; // 0..1
  gliderDeploy: number; // 0..1
  upsideDownTimer: number;
  crashed: boolean;
}

export interface CoinEntity {
  id: number;
  x: number;
  y: number;
  baseY: number;
  value: 5 | 25 | 100 | 500;
  collected: boolean;
  magnetized: boolean;
  phase: number;
}

export interface GemEntity {
  id: number;
  x: number;
  y: number;
  baseY: number;
  collected: boolean;
  phase: number;
}

export interface CheckpointGate {
  id: number;
  index: number;
  x: number;
  meters: number;
  bonusSeconds: number;
  passed: boolean;
}

export interface FuelCanEntity {
  id: number;
  x: number;
  y: number;
  collected: boolean;
  bobPhase: number;
}

export interface BoostRamp {
  id: number;
  x: number;
  y: number;
  width: number;
  angle: number;
  cooldown: number;
  flashTimer: number;
}

export interface BreakableCrate {
  id: number;
  x: number;
  y: number;
  width: number;
  height: number;
  kind: 'wood' | 'supply' | 'barrel';
  broken: boolean;
  rewardCoins: number;
}

export interface BridgeSpan {
  id: number;
  startX: number;
  endX: number;
  startY: number;
  endY: number;
  valleyDepth: number;
  sagOffset: number;
  collapsing?: boolean;
  collapseTriggered?: boolean;
  collapseProgress?: number; // 0..1 collapses plank-by-plank behind the car
}

export interface RiverHazard {
  id: number;
  startX: number;
  endX: number;
  waterY: number;
  depth: number;
  flowSpeed: number;
}

export interface FallingBoulder {
  id: number;
  triggerX: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  rotation: number;
  triggered: boolean;
  hitPlayer: boolean;
}

export interface LavaGeyser {
  id: number;
  x: number;
  y: number;
  cycleOffset: number;
  eruptHeight: number;
  active: boolean;
  warning: boolean;
  hitCooldown: number;
}

export interface RivalState {
  active: boolean;
  vehicleId: VehicleId;
  x: number;
  y: number;
  vx: number;
  angle: number;
  wheelSpin: number;
  beatBonusAwarded: boolean;
}

export interface TerrainProp {
  x: number;
  type:
    | 'pine'
    | 'bush'
    | 'rock'
    | 'chevron'
    | 'flower'
    | 'cactus'
    | 'palm'
    | 'lamp'
    | 'arch'
    | 'obelisk'
    | 'lava_vent'
    | 'torii';
  scale: number;
  seed: number;
}

export interface FloatingPopup {
  x: number;
  y: number;
  vy: number;
  text: string;
  subtext?: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
  screenSpace?: boolean;
}

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  endSize: number;
  alpha: number;
  color: string;
  life: number;
  maxLife: number;
  gravity: number;
  kind: 'dirt' | 'smoke' | 'spark' | 'nitro' | 'coin' | 'fuel' | 'leaf' | 'confetti' | 'gem' | 'water';
}

export interface SkidMarkSegment {
  active: boolean;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  width: number;
  color: string;
  alpha: number;
}

export interface StuntEvent {
  type: 'frontflip' | 'backflip' | 'bigair';
  label: string;
  bonusCoins: number;
  count: number;
}

export interface RunSummary {
  reason: GameOverReason;
  gameMode: GameMode;
  distance: number;
  isNewBest: boolean;
  bestDistance: number;
  coinsEarned: number;
  gemsEarned: number;
  stuntBonusCoins: number;
  flipsCount: number;
  bigAirCount: number;
  fuelCansCollected: number;
  checkpointsPassed: number;
  vehicleId: VehicleId;
  biomeId: BiomeId;
  stageCleared: boolean;
  completionBonus: number;
  completionGems: number;
  unlockedNextBiome: BiomeId | null;
  revivesUsed: number;
  reviveGemCost: number;
}

export interface HudSnapshot {
  gameMode: GameMode;
  distance: number;
  bestDistance: number;
  previousBest: number;
  stageLength: number;
  stageName: string;
  runCoins: number;
  totalCoins: number;
  runGems: number;
  totalGems: number;
  fuelRatio: number; // 0..1
  lowFuel: boolean;
  outOfFuelCoasting: boolean;
  timeRemaining: number; // seconds (Time Attack)
  lowTime: boolean;
  nextCheckpointMeters: number;
  checkpointsPassed: number;
  shieldActive: boolean;
  activeWeather: WeatherKind;
  speedKmh: number;
  rpm: number; // 0..1
  nitroCharge: number; // 0..1
  nitroActive: boolean;
  airTime: number;
  vehiclePerkName: string;
  vehiclePerkAccent: string;
  vehiclePerkFlashing: boolean;
  vehiclePerkCharges: number | null;
  comboMultiplier: number; // 1..5
  comboTimerRatio: number; // 0..1
  hasGhost: boolean;
  rivalDeltaMeters: number | null; // positive = player ahead of AI rival
  rivalProgressRatio: number | null; // 0..1 progress along stage for live track pin
  hazardAlert: string | null;
  stuntBanner: { label: string; bonus: string; id: number } | null;
}
