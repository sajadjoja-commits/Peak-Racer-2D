import type {
  BiomeConfig,
  BiomeId,
  CameraViewMode,
  ControlSize,
  DailyMissionConfig,
  DailyMissionState,
  GadgetConfig,
  GadgetId,
  GameMode,
  GameSettings,
  GhostRecording,
  GhostSample,
  GraphicsQuality,
  MilestoneConfig,
  RunSummary,
  SaveData,
  UpgradeKey,
  UpgradeLevels,
  VehicleConfig,
  VehicleId,
  VehicleSkinConfig,
  VehicleSkinId,
} from './types';
import { hasRemoveAds } from './purchases';

export const SAVE_STORAGE_KEY = 'ridgeline_drive_save_v1';
export const MAX_UPGRADE_LEVEL = 10;

export const BIOMES: Record<BiomeId, BiomeConfig> = {
  highlands: {
    id: 'highlands',
    stageNumber: 1,
    name: 'المرتفعات الخضراء',
    subtitle: 'تلال مشمسة وأشجار صنوبر وجسور خشبية',
    stageLengthMeters: 600,
    completionBonus: 400,
    completionGems: 1,
    gripMultiplier: 1.0,
    difficultyBias: 0.0,
    skyTop: '#235B96',
    skyMid: '#6BB4DF',
    skyHorizon: '#F6E7C1',
    sunColor: '#FFF7D6',
    sunGlow: 'rgba(255, 224, 140, 0.38)',
    sunXRatio: 0.78,
    sunYRatio: 0.2,
    farMountain: '#5E85A8',
    midMountain: '#446B7D',
    nearRidge: '#2D5248',
    fogColor: '#DCEBF0',
    fogAlpha: 0.28,
    grassTop: '#4F9A3A',
    grassHighlight: '#79C455',
    grassShadow: '#2E6224',
    dirtTop: '#8A5635',
    dirtMid: '#6B3E26',
    dirtDeep: '#3E2216',
    rockColor: '#695C53',
    treeFar: '#2F5548',
    treeNear: '#214034',
    weatherType: 'dust',
    headlightsOn: false,
    accentHex: '#22C55E',
    bridgeStyle: 'wood',
  },
  desert: {
    id: 'desert',
    stageNumber: 2,
    name: 'صحراء الكثبان',
    subtitle: 'سماء ذهبية دافئة وكثبان رملية وصبار',
    stageLengthMeters: 800,
    completionBonus: 650,
    completionGems: 1,
    gripMultiplier: 0.94,
    difficultyBias: 0.08,
    skyTop: '#2D1E42',
    skyMid: '#C05A3E',
    skyHorizon: '#FBD38D',
    sunColor: '#FFF0B8',
    sunGlow: 'rgba(255, 168, 76, 0.5)',
    sunXRatio: 0.75,
    sunYRatio: 0.29,
    farMountain: '#9B4D42',
    midMountain: '#7C3A30',
    nearRidge: '#5A2A22',
    fogColor: '#F6B87A',
    fogAlpha: 0.26,
    grassTop: '#D99B43',
    grassHighlight: '#F4C571',
    grassShadow: '#9A6421',
    dirtTop: '#A45A2D',
    dirtMid: '#7B3C1D',
    dirtDeep: '#451E10',
    rockColor: '#8B5A3C',
    treeFar: '#6E3F2C',
    treeNear: '#512B1E',
    weatherType: 'dust',
    headlightsOn: false,
    accentHex: '#F59E0B',
    bridgeStyle: 'wood',
  },
  baghdad: {
    id: 'baghdad',
    stageNumber: 3,
    name: 'بغداد',
    subtitle: 'غروب دجلة الساحر ونخيل العراق والأقواس التراثية',
    stageLengthMeters: 900,
    completionBonus: 850,
    completionGems: 2,
    gripMultiplier: 0.95,
    difficultyBias: 0.14,
    skyTop: '#2A183B',
    skyMid: '#B84A39',
    skyHorizon: '#FCD089',
    sunColor: '#FFEAB0',
    sunGlow: 'rgba(255, 178, 86, 0.56)',
    sunXRatio: 0.68,
    sunYRatio: 0.3,
    farMountain: '#7D3B3E',
    midMountain: '#5E2B32',
    nearRidge: '#3E2125',
    fogColor: '#F4B47B',
    fogAlpha: 0.3,
    grassTop: '#B88940',
    grassHighlight: '#E3B462',
    grassShadow: '#7A5421',
    dirtTop: '#965A34',
    dirtMid: '#6E3D22',
    dirtDeep: '#3E2012',
    rockColor: '#8A674D',
    treeFar: '#3B4229',
    treeNear: '#29331B',
    weatherType: 'dust',
    headlightsOn: false,
    accentHex: '#F97316',
    bridgeStyle: 'stone',
  },
  forest: {
    id: 'forest',
    stageNumber: 4,
    name: 'الغابة الممطرة',
    subtitle: 'سماء عاصفة وأمطار غزيرة وطين زلق',
    stageLengthMeters: 1000,
    completionBonus: 980,
    completionGems: 2,
    gripMultiplier: 0.85,
    difficultyBias: 0.2,
    skyTop: '#132026',
    skyMid: '#2E4650',
    skyHorizon: '#708A92',
    sunColor: '#DCEBF0',
    sunGlow: 'rgba(186, 218, 226, 0.22)',
    sunXRatio: 0.72,
    sunYRatio: 0.24,
    farMountain: '#273D45',
    midMountain: '#1C3035',
    nearRidge: '#132423',
    fogColor: '#91ACB4',
    fogAlpha: 0.44,
    grassTop: '#2A6A47',
    grassHighlight: '#479264',
    grassShadow: '#163F29',
    dirtTop: '#46372E',
    dirtMid: '#312620',
    dirtDeep: '#1A1412',
    rockColor: '#48555B',
    treeFar: '#1A3132',
    treeNear: '#0F201F',
    weatherType: 'rain',
    headlightsOn: true,
    accentHex: '#34D399',
    bridgeStyle: 'wood',
  },
  dubai: {
    id: 'dubai',
    stageNumber: 5,
    name: 'دبي',
    subtitle: 'أفق ناطحات السحاب الذهبي ومنحدرات الطرق السريعة',
    stageLengthMeters: 1100,
    completionBonus: 1200,
    completionGems: 3,
    gripMultiplier: 0.96,
    difficultyBias: 0.26,
    skyTop: '#161B38',
    skyMid: '#4C3366',
    skyHorizon: '#F4A261',
    sunColor: '#FFE8B6',
    sunGlow: 'rgba(244, 162, 97, 0.46)',
    sunXRatio: 0.74,
    sunYRatio: 0.27,
    farMountain: '#2B2B52',
    midMountain: '#1F2344',
    nearRidge: '#181C36',
    fogColor: '#D98C6C',
    fogAlpha: 0.28,
    grassTop: '#CFA052',
    grassHighlight: '#ECC378',
    grassShadow: '#8B652B',
    dirtTop: '#4A5568',
    dirtMid: '#2D3748',
    dirtDeep: '#1A202C',
    rockColor: '#64748B',
    treeFar: '#26383B',
    treeNear: '#1A2B2E',
    weatherType: 'dust',
    headlightsOn: true,
    accentHex: '#38BDF8',
    bridgeStyle: 'highway',
  },
  kurdistan: {
    id: 'kurdistan',
    stageNumber: 6,
    name: 'جبال كردستان',
    subtitle: 'قمم أربيل الشاهقة والمنحدرات الصخرية والجسور الحجرية',
    stageLengthMeters: 1250,
    completionBonus: 1450,
    completionGems: 3,
    gripMultiplier: 0.9,
    difficultyBias: 0.34,
    skyTop: '#164B8A',
    skyMid: '#4998D6',
    skyHorizon: '#DDF1FA',
    sunColor: '#FFFBE0',
    sunGlow: 'rgba(255, 240, 175, 0.38)',
    sunXRatio: 0.8,
    sunYRatio: 0.18,
    farMountain: '#4B6F8C',
    midMountain: '#365B5E',
    nearRidge: '#25473A',
    fogColor: '#CFE8F2',
    fogAlpha: 0.25,
    grassTop: '#3E8E41',
    grassHighlight: '#6BC25E',
    grassShadow: '#235929',
    dirtTop: '#7B6958',
    dirtMid: '#594C41',
    dirtDeep: '#332C26',
    rockColor: '#757B80',
    treeFar: '#264A3B',
    treeNear: '#1A382B',
    weatherType: 'clear',
    headlightsOn: false,
    accentHex: '#10B981',
    bridgeStyle: 'stone',
  },
  snow: {
    id: 'snow',
    stageNumber: 7,
    name: 'قمم الجليد',
    subtitle: 'جبال ثلجية شاهقة وعواصف ثلجية وتماسك جليدي',
    stageLengthMeters: 1400,
    completionBonus: 1800,
    completionGems: 4,
    gripMultiplier: 0.9,
    difficultyBias: 0.22,
    skyTop: '#162845',
    skyMid: '#3C6694',
    skyHorizon: '#CFE4F7',
    sunColor: '#F0F9FF',
    sunGlow: 'rgba(186, 230, 253, 0.36)',
    sunXRatio: 0.76,
    sunYRatio: 0.21,
    farMountain: '#4B6B8C',
    midMountain: '#365170',
    nearRidge: '#243B55',
    fogColor: '#DCEEFB',
    fogAlpha: 0.34,
    grassTop: '#DCEBF7',
    grassHighlight: '#F8FCFF',
    grassShadow: '#93B6D4',
    dirtTop: '#566A80',
    dirtMid: '#3B4C5E',
    dirtDeep: '#202B38',
    rockColor: '#6C7D8F',
    treeFar: '#2C4959',
    treeNear: '#1E3645',
    weatherType: 'snow',
    headlightsOn: true,
    accentHex: '#60A5FA',
    bridgeStyle: 'stone',
    gemUnlockCost: 7,
  },
  cairo: {
    id: 'cairo',
    stageNumber: 8,
    name: 'أهرامات الجيزة',
    subtitle: 'القاهرة عند الغروب بين الأهرامات وأبو الهول وطريق الصحراء الملكي',
    stageLengthMeters: 1500,
    completionBonus: 2100,
    completionGems: 4,
    gripMultiplier: 0.99,
    difficultyBias: 0.25,
    skyTop: '#241438',
    skyMid: '#B94D2B',
    skyHorizon: '#F9CA7A',
    sunColor: '#FFF7D6',
    sunGlow: 'rgba(251, 191, 36, 0.56)',
    sunXRatio: 0.68,
    sunYRatio: 0.34,
    farMountain: '#7C3E2D',
    midMountain: '#9C5430',
    nearRidge: '#6E3722',
    fogColor: '#EAB676',
    fogAlpha: 0.26,
    grassTop: '#D9A05B',
    grassHighlight: '#F4C987',
    grassShadow: '#9B632E',
    dirtTop: '#9A5B2C',
    dirtMid: '#6D3B1D',
    dirtDeep: '#3E2010',
    rockColor: '#A9784B',
    treeFar: '#3E5E31',
    treeNear: '#294521',
    weatherType: 'dust',
    headlightsOn: false,
    accentHex: '#F59E0B',
    bridgeStyle: 'stone',
    gemUnlockCost: 6,
    isNew: true,
  },
  volcano: {
    id: 'volcano',
    stageNumber: 9,
    name: 'فوهة البركان',
    subtitle: 'جزيرة الحمم المشتعلة وجسور البازلت والمنحدرات البركانية الحارقة',
    stageLengthMeters: 1650,
    completionBonus: 2500,
    completionGems: 5,
    gripMultiplier: 1.03,
    difficultyBias: 0.32,
    skyTop: '#16090D',
    skyMid: '#4A1216',
    skyHorizon: '#C9441A',
    sunColor: '#FDBA74',
    sunGlow: 'rgba(249, 115, 22, 0.48)',
    sunXRatio: 0.72,
    sunYRatio: 0.28,
    farMountain: '#2B1115',
    midMountain: '#3C1618',
    nearRidge: '#240E11',
    fogColor: '#9E3318',
    fogAlpha: 0.3,
    grassTop: '#3E363B',
    grassHighlight: '#5A4D53',
    grassShadow: '#231D21',
    dirtTop: '#2B2226',
    dirtMid: '#1C1518',
    dirtDeep: '#100B0E',
    rockColor: '#4A3B40',
    treeFar: '#2E1E1D',
    treeNear: '#1D1212',
    weatherType: 'dust',
    headlightsOn: true,
    accentHex: '#FB923C',
    bridgeStyle: 'stone',
    gemUnlockCost: 8,
    isNew: true,
  },
  tokyo: {
    id: 'tokyo',
    stageNumber: 10,
    name: 'طوكيو الليلية',
    subtitle: 'طريق النيون السريع تحت المطر بإطلالة جبل فوجي وبرج طوكيو',
    stageLengthMeters: 1800,
    completionBonus: 3200,
    completionGems: 6,
    gripMultiplier: 0.96,
    difficultyBias: 0.36,
    skyTop: '#070B1E',
    skyMid: '#1A1744',
    skyHorizon: '#63286A',
    sunColor: '#FCE7F3',
    sunGlow: 'rgba(236, 72, 153, 0.42)',
    sunXRatio: 0.78,
    sunYRatio: 0.22,
    farMountain: '#1B1D42',
    midMountain: '#151836',
    nearRidge: '#0F132C',
    fogColor: '#3B235A',
    fogAlpha: 0.28,
    grassTop: '#2A3044',
    grassHighlight: '#475572',
    grassShadow: '#161A29',
    dirtTop: '#1B2032',
    dirtMid: '#121626',
    dirtDeep: '#090C18',
    rockColor: '#36415C',
    treeFar: '#1E2547',
    treeNear: '#141936',
    weatherType: 'rain',
    headlightsOn: true,
    accentHex: '#F43F5E',
    bridgeStyle: 'highway',
    gemUnlockCost: 10,
    isNew: true,
  },
};

export const BIOME_ORDER: BiomeId[] = [
  'highlands',
  'desert',
  'baghdad',
  'forest',
  'dubai',
  'kurdistan',
  'snow',
  'cairo',
  'volcano',
  'tokyo',
];

export const GAME_MODES: Record<
  GameMode,
  { id: GameMode; name: string; subtitle: string; accent: string }
> = {
  stages: {
    id: 'stages',
    name: 'المراحل',
    subtitle: 'اعبر خط النهاية وافتح المدن والعوالم',
    accent: '#F59E0B',
  },
  endless: {
    id: 'endless',
    name: 'اللعب المفتوح',
    subtitle: 'طريق لا نهائي وطقس متغير وأرقام قياسية',
    accent: '#38BDF8',
  },
  time_attack: {
    id: 'time_attack',
    name: 'سباق الوقت',
    subtitle: 'اعبر بوابات التوقيت قبل نفاد الثواني',
    accent: '#10B981',
  },
  hazards: {
    id: 'hazards',
    name: 'تحدي المخاطر',
    subtitle: 'جسور تنهار، صخور متساقطة، أنهار جارية، وبراكين ثائرة',
    accent: '#F43F5E',
  },
};

export const GAME_MODE_ORDER: GameMode[] = ['stages', 'hazards', 'endless', 'time_attack'];

export const DAILY_REWARD_SCHEDULE = [150, 250, 350, 500, 700, 950, 1400];

export const MILESTONES: MilestoneConfig[] = [
  {
    id: 'dist_300',
    title: 'المستكشف الأول',
    description: 'اقطع مسافة 300m في جولة واحدة',
    rewardCoins: 200,
    rewardGems: 1,
    targetType: 'distance',
    targetValue: 300,
  },
  {
    id: 'stage_1',
    title: 'بطل المرتفعات',
    description: 'أكمل المرحلة الأولى واعبر خط النهاية',
    rewardCoins: 350,
    rewardGems: 2,
    targetType: 'stages',
    targetValue: 1,
  },
  {
    id: 'dist_800',
    title: 'قاهر الكثبان',
    description: 'حقق أفضل مسافة 800m في أي عالم',
    rewardCoins: 500,
    rewardGems: 2,
    targetType: 'distance',
    targetValue: 800,
  },
  {
    id: 'stage_3',
    title: 'نجم بغداد',
    description: 'أكمل 3 مراحل بنجاح',
    rewardCoins: 900,
    rewardGems: 3,
    targetType: 'stages',
    targetValue: 3,
  },
  {
    id: 'stage_5',
    title: 'سيد السحاب في دبي',
    description: 'أكمل 5 مراحل بنجاح',
    rewardCoins: 1400,
    rewardGems: 4,
    targetType: 'stages',
    targetValue: 5,
  },
  {
    id: 'stage_7',
    title: 'أسطورة القمم العربية',
    description: 'أكمل 7 مراحل من المرتفعات حتى قمم الجليد',
    rewardCoins: 2500,
    rewardGems: 8,
    targetType: 'stages',
    targetValue: 7,
  },
  {
    id: 'dist_1500',
    title: 'عابر القارات',
    description: 'حقق أفضل مسافة 1500m في أي عالم',
    rewardCoins: 1800,
    rewardGems: 5,
    targetType: 'distance',
    targetValue: 1500,
  },
  {
    id: 'stage_10',
    title: 'ملك الطرق العالمية',
    description: 'أكمل جميع المراحل العشر حتى طوكيو الليلية',
    rewardCoins: 4500,
    rewardGems: 12,
    targetType: 'stages',
    targetValue: 10,
  },
];

export const VEHICLES: Record<VehicleId, VehicleConfig> = {
  buggy: {
    id: 'buggy',
    name: 'عربة الصحراء',
    tagline: 'متوازنة وخفيفة مع نظام تعليق مرن لتسلق المنحدرات',
    perk: {
      id: 'eco_climber',
      name: 'التوازن المرن',
      shortLabel: 'اقتصاد + حركات',
      description: 'استهلاك وقود أقل بـ 15% ومكافأة +20% على عملات الشقلبات والقفزات.',
      accentColor: '#F59E0B',
    },
    cost: 0,
    gemCost: 0,
    primaryColor: '#E56B24',
    secondaryColor: '#232B33',
    accentColor: '#FBBF24',
    chassisWidth: 112,
    chassisHeight: 34,
    wheelBaseHalf: 42,
    rearWheelRadius: 22,
    frontWheelRadius: 21,
    mountOffsetY: 12,
    restSuspension: 24,
    minSuspension: 7,
    maxSuspension: 36,
    mass: 1.0,
    inertia: 1450,
    baseTorque: 1260,
    baseMaxSpeed: 690,
    baseSpringK: 315,
    baseDamperC: 26,
    baseGrip: 1.08,
    baseFuelSeconds: 33,
    airPitchStrength: 7.5,
    wheelieStrength: 1.82,
    driverHeadLocalX: -6,
    driverHeadLocalY: -30,
    roofLocalY: -39,
  },
  rally: {
    id: 'rally',
    name: 'سيارة الرالي',
    tagline: 'سريعة ومزودة بشاحن توربو مثالية للقفزات وسباق الوقت',
    perk: {
      id: 'turbo_landing',
      name: 'دفعة التوربو',
      shortLabel: 'دفعة هبوط + شحن',
      description: 'انطلاقة توربو تلقائية عند الهبوط المتوازن من القفزات وشحن نيترو أسرع بـ 28%.',
      accentColor: '#38BDF8',
    },
    cost: 1200,
    gemCost: 8,
    primaryColor: '#2563EB',
    secondaryColor: '#F1F5F9',
    accentColor: '#F43F5E',
    chassisWidth: 124,
    chassisHeight: 32,
    wheelBaseHalf: 46,
    rearWheelRadius: 20,
    frontWheelRadius: 20,
    mountOffsetY: 12,
    restSuspension: 20,
    minSuspension: 6,
    maxSuspension: 30,
    mass: 0.92,
    inertia: 1320,
    baseTorque: 1460,
    baseMaxSpeed: 810,
    baseSpringK: 360,
    baseDamperC: 29,
    baseGrip: 1.16,
    baseFuelSeconds: 31,
    airPitchStrength: 8.7,
    wheelieStrength: 1.62,
    driverHeadLocalX: -4,
    driverHeadLocalY: -27,
    roofLocalY: -36,
  },
  monster: {
    id: 'monster',
    name: 'الشاحنة العملاقة',
    tagline: 'إطارات ضخمة وثبات استثنائي فوق جبال كردستان والثلوج',
    perk: {
      id: 'terrain_crusher',
      name: 'ساحقة القمم',
      shortLabel: 'ثبات طين وثلج',
      description: 'تقاوم 65% من انزلاق الطين والثلوج والرمال وتمتص صدمات الهبوط القاسي بـ 35%.',
      accentColor: '#EF4444',
    },
    cost: 3000,
    gemCost: 16,
    primaryColor: '#DC2626',
    secondaryColor: '#1E242B',
    accentColor: '#FACC15',
    chassisWidth: 126,
    chassisHeight: 40,
    wheelBaseHalf: 48,
    rearWheelRadius: 31,
    frontWheelRadius: 31,
    mountOffsetY: 18,
    restSuspension: 30,
    minSuspension: 10,
    maxSuspension: 46,
    mass: 1.38,
    inertia: 2150,
    baseTorque: 1720,
    baseMaxSpeed: 730,
    baseSpringK: 440,
    baseDamperC: 35,
    baseGrip: 1.32,
    baseFuelSeconds: 37,
    airPitchStrength: 6.5,
    wheelieStrength: 1.98,
    driverHeadLocalX: -2,
    driverHeadLocalY: -34,
    roofLocalY: -44,
  },
  cyber_gt: {
    id: 'cyber_gt',
    name: 'سايبر جي تي',
    tagline: 'هايبركار مستقبلية بإضاءة نيون وسرعة خاطفة فوق المنصات والقفزات',
    perk: {
      id: 'cyber_overdrive',
      name: 'دفعة السايبر',
      shortLabel: 'نيترو أطول + منصات +18%',
      description: 'يدوم النيترو لفترة أطول بـ 35% وتمنحك منصات التسريع دفعة أقوى بـ 18%.',
      accentColor: '#38BDF8',
    },
    cost: 6500,
    gemCost: 11,
    primaryColor: '#0EA5E9',
    secondaryColor: '#0F172A',
    accentColor: '#F472B6',
    chassisWidth: 124,
    chassisHeight: 28,
    wheelBaseHalf: 46,
    rearWheelRadius: 23,
    frontWheelRadius: 22,
    mountOffsetY: 12,
    restSuspension: 20,
    minSuspension: 7,
    maxSuspension: 32,
    mass: 0.9,
    inertia: 1280,
    baseTorque: 1710,
    baseMaxSpeed: 910,
    baseSpringK: 390,
    baseDamperC: 31,
    baseGrip: 1.28,
    baseFuelSeconds: 35,
    airPitchStrength: 9.2,
    wheelieStrength: 1.72,
    driverHeadLocalX: -4,
    driverHeadLocalY: -25,
    roofLocalY: -34,
  },
  titan_6x6: {
    id: 'titan_6x6',
    name: 'تايتان المدرّع',
    tagline: 'مدرّعة قمم جبارة تشق الأنهار والصخور المنهارة والحمم البركانية بثبات أسطوري',
    perk: {
      id: 'hazard_armor',
      name: 'درع المخاطر',
      shortLabel: 'مقاومة مخاطر + إنقاذ ×2',
      description: 'يقاوم 70% من بطء الأنهار والحمم والصخور مع شحنتين تلقائيتين للإنقاذ من الانقلاب.',
      accentColor: '#F97316',
    },
    cost: 11000,
    gemCost: 16,
    primaryColor: '#334155',
    secondaryColor: '#0F172A',
    accentColor: '#F97316',
    chassisWidth: 136,
    chassisHeight: 42,
    wheelBaseHalf: 52,
    rearWheelRadius: 31,
    frontWheelRadius: 30,
    mountOffsetY: 18,
    restSuspension: 31,
    minSuspension: 10,
    maxSuspension: 48,
    mass: 1.48,
    inertia: 2300,
    baseTorque: 1960,
    baseMaxSpeed: 825,
    baseSpringK: 480,
    baseDamperC: 38,
    baseGrip: 1.45,
    baseFuelSeconds: 44,
    airPitchStrength: 6.9,
    wheelieStrength: 2.04,
    driverHeadLocalX: -2,
    driverHeadLocalY: -35,
    roofLocalY: -46,
  },
  desert_beast: {
    id: 'desert_beast',
    name: 'الوحش الصحراوي PRO',
    tagline: 'شاحنة تروفي فائقة القوة بتعليق ذهبي وتوربو مزدوج لقهر كل القمم',
    perk: {
      id: 'gold_rollcage',
      name: 'درع القفص الذهبي',
      shortLabel: 'إنقاذ تلقائي + مغناطيس',
      description: 'ينقذك تلقائياً من أول انقلاب بدرع ذهبي واقٍ مع مغناطيس عملات مدمج دائم.',
      accentColor: '#FACC15',
    },
    cost: 0,
    gemCost: 0,
    exclusiveTier: 'pro_bundle',
    primaryColor: '#1E293B',
    secondaryColor: '#F59E0B',
    accentColor: '#FDE047',
    chassisWidth: 132,
    chassisHeight: 40,
    wheelBaseHalf: 50,
    rearWheelRadius: 30,
    frontWheelRadius: 29,
    mountOffsetY: 17,
    restSuspension: 30,
    minSuspension: 9,
    maxSuspension: 46,
    mass: 1.24,
    inertia: 1900,
    baseTorque: 1900,
    baseMaxSpeed: 860,
    baseSpringK: 465,
    baseDamperC: 36,
    baseGrip: 1.4,
    baseFuelSeconds: 41,
    airPitchStrength: 7.9,
    wheelieStrength: 2.02,
    driverHeadLocalX: -3,
    driverHeadLocalY: -33,
    roofLocalY: -43,
  },
  peak_rocket: {
    id: 'peak_rocket',
    name: 'صاروخ القمم',
    tagline: 'مركبة توربينية خفيفة بتصميم انسيابي وسرعة صاروخية فوق المنحدرات',
    perk: {
      id: 'aero_jet',
      name: 'أجنحة الصاروخ',
      shortLabel: 'انسيابية + نفاث فائق',
      description: 'رفع هوائي تلقائي في القفزات (جاذبية أقل 14%) ودفع نيترو أقوى بـ 22% وسرعة قصوى خارقة.',
      accentColor: '#22D3EE',
    },
    cost: 0,
    gemCost: 75,
    exclusiveTier: 'pro_gems',
    primaryColor: '#0F172A',
    secondaryColor: '#06B6D4',
    accentColor: '#38BDF8',
    chassisWidth: 130,
    chassisHeight: 30,
    wheelBaseHalf: 49,
    rearWheelRadius: 23,
    frontWheelRadius: 22,
    mountOffsetY: 12,
    restSuspension: 22,
    minSuspension: 7,
    maxSuspension: 34,
    mass: 0.88,
    inertia: 1260,
    baseTorque: 1780,
    baseMaxSpeed: 960,
    baseSpringK: 398,
    baseDamperC: 32,
    baseGrip: 1.34,
    baseFuelSeconds: 38,
    airPitchStrength: 9.5,
    wheelieStrength: 1.78,
    driverHeadLocalX: -2,
    driverHeadLocalY: -26,
    roofLocalY: -35,
  },
};

export const VEHICLE_ORDER: VehicleId[] = [
  'buggy',
  'rally',
  'monster',
  'cyber_gt',
  'titan_6x6',
  'desert_beast',
  'peak_rocket',
];

export const UPGRADE_META: Record<
  UpgradeKey,
  { label: string; shortDesc: string; baseCost: number; costGrowth: number }
> = {
  engine: {
    label: 'المحرك',
    shortDesc: 'عزم دوران أقوى وسرعة قصوى أعلى لتسلق القمم الصعبة',
    baseCost: 120,
    costGrowth: 1.52,
  },
  suspension: {
    label: 'نظام التعليق',
    shortDesc: 'امتصاص أفضل للصدمات وثبات عند الهبوط من القفزات',
    baseCost: 100,
    costGrowth: 1.48,
  },
  tires: {
    label: 'الإطارات',
    shortDesc: 'تماسك أقوى فوق الصخور والطين والثلوج والرمال',
    baseCost: 110,
    costGrowth: 1.5,
  },
  fuel: {
    label: 'خزان الوقود',
    shortDesc: 'سعة أكبر واستهلاك وقود أبطأ للمراحل الطويلة',
    baseCost: 100,
    costGrowth: 1.46,
  },
  awd: {
    label: 'الدفع الرباعي',
    shortDesc: 'توزيع القوة على العجلات الأربع للمرتفعات الحادة',
    baseCost: 130,
    costGrowth: 1.52,
  },
};

export const UPGRADE_ORDER: UpgradeKey[] = ['engine', 'suspension', 'tires', 'fuel', 'awd'];

export const GADGETS: Record<GadgetId, GadgetConfig> = {
  nitro: {
    id: 'nitro',
    name: 'دفعة النيترو',
    shortLabel: 'نيترو',
    description: 'اضغط مسافة أو زر النيترو لانطلاقة صاروخية يعاد شحنها تلقائياً.',
    unlockCost: 0,
    maxLevel: 5,
    accentColor: '#38BDF8',
  },
  magnet: {
    id: 'magnet',
    name: 'مغناطيس العملات',
    shortLabel: 'مغناطيس',
    description: 'يجذب العملات الذهبية القريبة تلقائياً نحو مركبتك أثناء القيادة.',
    unlockCost: 500,
    maxLevel: 5,
    accentColor: '#F59E0B',
  },
  glider: {
    id: 'glider',
    name: 'أجنحة التحليق',
    shortLabel: 'أجنحة',
    description: 'تفتح أجنحة تلقائياً في الهواء لتقليل الجاذبية وتثبيت التوازن.',
    unlockCost: 800,
    maxLevel: 5,
    accentColor: '#34D399',
  },
};

export const GADGET_ORDER: GadgetId[] = ['nitro', 'magnet', 'glider'];

export const VEHICLE_SKINS: Record<VehicleSkinId, VehicleSkinConfig> = {
  stock: {
    id: 'stock',
    name: 'الطلاء الأصلي',
    decalLabel: 'قياسي',
    primaryColor: null,
    secondaryColor: null,
    accentColor: null,
    stripeStyle: 'none',
    costCoins: 0,
    costGems: 0,
  },
  crimson_drift: {
    id: 'crimson_drift',
    name: 'لهب القرمز',
    decalLabel: 'خط سباق',
    primaryColor: '#E11D48',
    secondaryColor: '#4C0519',
    accentColor: '#FDE047',
    stripeStyle: 'racing_stripe',
    costCoins: 650,
    costGems: 2,
  },
  cobalt_turbo: {
    id: 'cobalt_turbo',
    name: 'توربو أزرق',
    decalLabel: 'خطوط GT',
    primaryColor: '#2563EB',
    secondaryColor: '#1E293B',
    accentColor: '#38BDF8',
    stripeStyle: 'racing_stripe',
    costCoins: 900,
    costGems: 2,
  },
  desert_camo: {
    id: 'desert_camo',
    name: 'تمويه الصحراء',
    decalLabel: 'عسكري',
    primaryColor: '#B48A5A',
    secondaryColor: '#4A3926',
    accentColor: '#F59E0B',
    stripeStyle: 'camo_band',
    costCoins: 1200,
    costGems: 3,
  },
  midnight_neon: {
    id: 'midnight_neon',
    name: 'نيون الليل',
    decalLabel: 'برق سايبر',
    primaryColor: '#1E1B4B',
    secondaryColor: '#09090B',
    accentColor: '#22D3EE',
    stripeStyle: 'cyber_bolt',
    costCoins: 1750,
    costGems: 4,
  },
  tokyo_cyber: {
    id: 'tokyo_cyber',
    name: 'طوكيو سايبر',
    decalLabel: 'أضواء نيون',
    primaryColor: '#EC4899',
    secondaryColor: '#1E1038',
    accentColor: '#38BDF8',
    stripeStyle: 'cyber_bolt',
    costCoins: 2400,
    costGems: 5,
  },
  royal_gold: {
    id: 'royal_gold',
    name: 'الذهب الملكي',
    decalLabel: 'نسخة فاخرة',
    primaryColor: '#F59E0B',
    secondaryColor: '#292014',
    accentColor: '#FEF08A',
    stripeStyle: 'gold_trim',
    costCoins: 3500,
    costGems: 6,
  },
};

export const VEHICLE_SKIN_ORDER: VehicleSkinId[] = [
  'stock',
  'crimson_drift',
  'cobalt_turbo',
  'desert_camo',
  'midnight_neon',
  'tokyo_cyber',
  'royal_gold',
];

export function applyVehicleSkin(
  base: VehicleConfig,
  skinId: VehicleSkinId = 'stock'
): VehicleConfig {
  const skin = VEHICLE_SKINS[skinId];
  if (!skin || skin.id === 'stock') return base;
  return {
    ...base,
    primaryColor: skin.primaryColor ?? base.primaryColor,
    secondaryColor: skin.secondaryColor ?? base.secondaryColor,
    accentColor: skin.accentColor ?? base.accentColor,
  };
}

export const DAILY_MISSION_POOL: DailyMissionConfig[] = [
  {
    id: 'daily_flips',
    kind: 'flips',
    title: 'قم بـ 3 شقلبات هوائية',
    target: 3,
    rewardCoins: 220,
    rewardGems: 2,
    accentColor: '#F43F5E',
  },
  {
    id: 'daily_baghdad_coins',
    kind: 'baghdad_coins',
    title: 'اجمع 400 عملة في بغداد',
    target: 400,
    rewardCoins: 260,
    rewardGems: 2,
    accentColor: '#F97316',
  },
  {
    id: 'daily_distance',
    kind: 'distance',
    title: 'اقطع 900م مجموعاً اليوم',
    target: 900,
    rewardCoins: 220,
    rewardGems: 1,
    accentColor: '#38BDF8',
  },
  {
    id: 'daily_coins',
    kind: 'coins',
    title: 'اجمع 650 عملة في السباق',
    target: 650,
    rewardCoins: 250,
    rewardGems: 2,
    accentColor: '#F59E0B',
  },
  {
    id: 'daily_fuel',
    kind: 'fuel_cans',
    title: 'التقط 4 عبوات وقود',
    target: 4,
    rewardCoins: 180,
    rewardGems: 1,
    accentColor: '#22C55E',
  },
  {
    id: 'daily_stage',
    kind: 'stage_clear',
    title: 'أكمل مرحلة حتى النهاية',
    target: 1,
    rewardCoins: 350,
    rewardGems: 3,
    accentColor: '#A855F7',
  },
];

export function createDefaultUpgrades(): UpgradeLevels {
  return { engine: 1, suspension: 1, tires: 1, fuel: 1, awd: 1 };
}

export function createDefaultEquippedSkins(): Record<VehicleId, VehicleSkinId> {
  return {
    buggy: 'stock',
    rally: 'stock',
    monster: 'stock',
    cyber_gt: 'stock',
    titan_6x6: 'stock',
    desert_beast: 'stock',
    peak_rocket: 'stock',
  };
}

export function createDefaultDailyMissions(dateKey = getTodayDateKey()): DailyMissionState {
  return {
    dateKey,
    progress: {},
    claimedIds: [],
  };
}

export function createDefaultSettings(): GameSettings {
  return {
    sfxVolume: 0.85,
    musicVolume: 0.45,
    graphicsQuality: 'high',
    screenShake: true,
    hapticsEnabled: true,
    controlSize: 'standard',
    defaultCamera: 'side',
  };
}

export function createDefaultSaveData(): SaveData {
  return {
    coins: 250,
    gems: 3,
    bestDistance: 0,
    bestEndlessDistance: 0,
    bestTimeAttackDistance: 0,
    bestByBiome: {
      highlands: 0,
      desert: 0,
      baghdad: 0,
      forest: 0,
      dubai: 0,
      kurdistan: 0,
      snow: 0,
      cairo: 0,
      volcano: 0,
      tokyo: 0,
    },
    ghostsByBiome: {},
    selectedBiome: 'highlands',
    selectedMode: 'stages',
    unlockedBiomes: ['highlands', 'baghdad'],
    completedBiomes: [],
    selectedVehicle: 'buggy',
    unlockedVehicles: ['buggy'],
    unlockedSkins: ['stock'],
    equippedSkins: createDefaultEquippedSkins(),
    upgrades: {
      buggy: createDefaultUpgrades(),
      rally: createDefaultUpgrades(),
      monster: createDefaultUpgrades(),
      cyber_gt: createDefaultUpgrades(),
      titan_6x6: createDefaultUpgrades(),
      desert_beast: createDefaultUpgrades(),
      peak_rocket: createDefaultUpgrades(),
    },
    equippedGadget: 'nitro',
    unlockedGadgets: ['nitro'],
    gadgetLevels: {
      nitro: 1,
      magnet: 1,
      glider: 1,
    },
    lastDailyClaimDate: null,
    dailyStreak: 0,
    dailyMissions: createDefaultDailyMissions(),
    claimedMilestones: [],
    removeAdsOwned: false,
    muted: false,
    settings: createDefaultSettings(),
  };
}

export interface PlayerLevelInfo {
  level: number;
  xp: number;
  currentLevelXp: number;
  nextLevelXp: number;
  progressPct: number;
  rankTitle: string;
}

export function computePlayerLevel(save: SaveData): PlayerLevelInfo {
  let upgradePoints = 0;
  for (const vid of VEHICLE_ORDER) {
    const u = save.upgrades[vid];
    if (!u) continue;
    upgradePoints +=
      (u.engine - 1) +
      (u.suspension - 1) +
      (u.tires - 1) +
      (u.fuel - 1) +
      (u.awd - 1);
  }

  const totalXp =
    save.completedBiomes.length * 220 +
    Math.floor(save.bestDistance * 0.45) +
    Math.floor(save.bestEndlessDistance * 0.25) +
    Math.floor(save.bestTimeAttackDistance * 0.25) +
    (save.unlockedVehicles.length - 1) * 180 +
    upgradePoints * 35 +
    save.claimedMilestones.length * 120 +
    save.dailyStreak * 40;

  // Smooth level curve: 250 XP per level initially, gently scaling up
  let level = 1;
  let remaining = totalXp;
  let needed = 250;
  while (remaining >= needed && level < 50) {
    remaining -= needed;
    level += 1;
    needed = 250 + (level - 1) * 85;
  }

  const rankTitle =
    level >= 15
      ? 'أسطورة القمم'
      : level >= 10
        ? 'بطل السباقات'
        : level >= 6
          ? 'متسابق محترف'
          : level >= 3
            ? 'متسلق طموح'
            : 'سائق مبتدئ';

  return {
    level,
    xp: totalXp,
    currentLevelXp: remaining,
    nextLevelXp: needed,
    progressPct: Math.min(100, Math.round((remaining / needed) * 100)),
    rankTitle,
  };
}

export function getStageStars(save: SaveData, biomeId: BiomeId): 0 | 1 | 2 | 3 {
  const b = BIOMES[biomeId];
  const best = save.bestByBiome[biomeId] ?? 0;
  if (save.completedBiomes.includes(biomeId) || best >= b.stageLengthMeters) {
    return 3;
  }
  if (best >= b.stageLengthMeters * 0.7) {
    return 2;
  }
  if (best >= b.stageLengthMeters * 0.35) {
    return 1;
  }
  return 0;
}

export function resetSaveData(): SaveData {
  const fresh: SaveData = {
    ...createDefaultSaveData(),
    removeAdsOwned: hasRemoveAds(),
  };
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(SAVE_STORAGE_KEY);
      window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(fresh));
    }
  } catch {
    // Ignore storage errors in restricted environments
  }
  return fresh;
}

export function getReviveGemCost(revivesUsedInRun: number): number {
  if (revivesUsedInRun <= 0) return 1;
  if (revivesUsedInRun === 1) return 2;
  if (revivesUsedInRun === 2) return 4;
  return 6;
}

export function spendGemsForRevive(save: SaveData, revivesUsedInRun: number): SaveData | null {
  const cost = getReviveGemCost(revivesUsedInRun);
  if (save.gems < cost) return null;
  return {
    ...save,
    gems: save.gems - cost,
  };
}

export function getUpgradeGemCost(currentLevel: number): number {
  if (currentLevel >= MAX_UPGRADE_LEVEL) return 0;
  return Math.max(1, Math.ceil(currentLevel * 0.65));
}

export function purchaseUpgradeWithGems(
  save: SaveData,
  vehicleId: VehicleId,
  key: UpgradeKey
): SaveData | null {
  const current = save.upgrades[vehicleId][key];
  if (current >= MAX_UPGRADE_LEVEL) return null;
  const gemCost = getUpgradeGemCost(current);
  if (save.gems < gemCost) return null;
  return {
    ...save,
    gems: save.gems - gemCost,
    upgrades: {
      ...save.upgrades,
      [vehicleId]: {
        ...save.upgrades[vehicleId],
        [key]: current + 1,
      },
    },
  };
}

export function unlockVehicleWithGems(save: SaveData, vehicleId: VehicleId): SaveData | null {
  if (save.unlockedVehicles.includes(vehicleId)) {
    return { ...save, selectedVehicle: vehicleId };
  }
  const cfg = VEHICLES[vehicleId];
  if (cfg.exclusiveTier === 'pro_bundle') return null;
  const gemCost = cfg.gemCost;
  if (gemCost <= 0 || save.gems < gemCost) return null;

  const currentUpgrades = save.upgrades[vehicleId] ?? createDefaultUpgrades();
  const boostedUpgrades: UpgradeLevels =
    cfg.exclusiveTier === 'pro_gems'
      ? {
          engine: Math.max(currentUpgrades.engine, 6),
          suspension: Math.max(currentUpgrades.suspension, 6),
          tires: Math.max(currentUpgrades.tires, 6),
          fuel: Math.max(currentUpgrades.fuel, 6),
          awd: Math.max(currentUpgrades.awd, 6),
        }
      : currentUpgrades;

  return {
    ...save,
    gems: save.gems - gemCost,
    selectedVehicle: vehicleId,
    unlockedVehicles: [...save.unlockedVehicles, vehicleId],
    upgrades: {
      ...save.upgrades,
      [vehicleId]: boostedUpgrades,
    },
  };
}

export function getNextBiome(biomeId: BiomeId): BiomeId | null {
  const idx = BIOME_ORDER.indexOf(biomeId);
  if (idx < 0 || idx >= BIOME_ORDER.length - 1) return null;
  return BIOME_ORDER[idx + 1];
}

export function completeStageAndUnlockNext(
  save: SaveData,
  biomeId: BiomeId
): {
  save: SaveData;
  unlockedNextBiome: BiomeId | null;
  completionBonus: number;
  completionGems: number;
} {
  const alreadyCompleted = save.completedBiomes.includes(biomeId);
  const completedBiomes = alreadyCompleted
    ? save.completedBiomes
    : [...save.completedBiomes, biomeId];

  const nextBiome = getNextBiome(biomeId);
  let unlockedNextBiome: BiomeId | null = null;
  let unlockedBiomes = save.unlockedBiomes;

  if (nextBiome && !save.unlockedBiomes.includes(nextBiome)) {
    unlockedBiomes = [...save.unlockedBiomes, nextBiome];
    unlockedNextBiome = nextBiome;
  }

  const baseBonus = BIOMES[biomeId].completionBonus;
  const completionBonus = alreadyCompleted ? Math.round(baseBonus * 0.4) : baseBonus;
  const completionGems = alreadyCompleted ? 0 : BIOMES[biomeId].completionGems;

  return {
    save: {
      ...save,
      coins: save.coins + completionBonus,
      gems: save.gems + completionGems,
      completedBiomes,
      unlockedBiomes,
    },
    unlockedNextBiome,
    completionBonus,
    completionGems,
  };
}

export function getBiomeGemUnlockCost(biomeId: BiomeId): number {
  const cfg = BIOMES[biomeId];
  if (typeof cfg.gemUnlockCost === 'number' && cfg.gemUnlockCost > 0) {
    return cfg.gemUnlockCost;
  }
  return Math.max(3, Math.min(10, cfg.stageNumber + 1));
}

export function unlockBiomeWithGems(save: SaveData, biomeId: BiomeId): SaveData | null {
  if (save.unlockedBiomes.includes(biomeId)) return null;
  const cost = getBiomeGemUnlockCost(biomeId);
  if (save.gems < cost) return null;
  return {
    ...save,
    gems: save.gems - cost,
    unlockedBiomes: [...save.unlockedBiomes, biomeId],
    selectedBiome: biomeId,
  };
}

export function getTodayDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function canClaimDailyReward(save: SaveData, todayKey = getTodayDateKey()): boolean {
  return save.lastDailyClaimDate !== todayKey;
}

export function getNextDailyRewardCoins(save: SaveData): number {
  const idx = save.dailyStreak % DAILY_REWARD_SCHEDULE.length;
  return DAILY_REWARD_SCHEDULE[idx];
}

export function claimDailyReward(
  save: SaveData,
  todayKey = getTodayDateKey()
): { save: SaveData; rewardCoins: number; rewardGems: number } | null {
  if (!canClaimDailyReward(save, todayKey)) return null;
  const rewardCoins = getNextDailyRewardCoins(save);
  const rewardGems = (save.dailyStreak + 1) % 3 === 0 ? 1 : 0;
  return {
    rewardCoins,
    rewardGems,
    save: {
      ...save,
      coins: save.coins + rewardCoins,
      gems: save.gems + rewardGems,
      lastDailyClaimDate: todayKey,
      dailyStreak: save.dailyStreak + 1,
    },
  };
}

export function getMilestoneProgress(save: SaveData, milestone: MilestoneConfig): number {
  if (milestone.targetType === 'distance') {
    return save.bestDistance;
  }
  return save.completedBiomes.length;
}

export function isMilestoneUnlocked(save: SaveData, milestone: MilestoneConfig): boolean {
  return getMilestoneProgress(save, milestone) >= milestone.targetValue;
}

export function claimMilestone(
  save: SaveData,
  milestoneId: string
): { save: SaveData; rewardCoins: number; rewardGems: number } | null {
  if (save.claimedMilestones.includes(milestoneId)) return null;
  const milestone = MILESTONES.find((m) => m.id === milestoneId);
  if (!milestone) return null;
  if (!isMilestoneUnlocked(save, milestone)) return null;

  return {
    rewardCoins: milestone.rewardCoins,
    rewardGems: milestone.rewardGems,
    save: {
      ...save,
      coins: save.coins + milestone.rewardCoins,
      gems: save.gems + milestone.rewardGems,
      claimedMilestones: [...save.claimedMilestones, milestoneId],
    },
  };
}

export function getDailyMissionsForDate(dateKey = getTodayDateKey()): DailyMissionConfig[] {
  // Deterministic daily rotation picking 3 distinct short quests every calendar day
  let hash = 0;
  for (let i = 0; i < dateKey.length; i++) {
    hash = (hash * 31 + dateKey.charCodeAt(i)) >>> 0;
  }
  const count = DAILY_MISSION_POOL.length;
  const start = hash % count;
  const selected: DailyMissionConfig[] = [];
  for (let i = 0; i < 3; i++) {
    selected.push(DAILY_MISSION_POOL[(start + i * 2) % count]);
  }
  return selected;
}

export function ensureDailyMissionState(
  save: SaveData,
  todayKey = getTodayDateKey()
): DailyMissionState {
  if (save.dailyMissions && save.dailyMissions.dateKey === todayKey) {
    return save.dailyMissions;
  }
  return createDefaultDailyMissions(todayKey);
}

export function getDailyMissionProgress(
  save: SaveData,
  mission: DailyMissionConfig,
  todayKey = getTodayDateKey()
): number {
  const state = ensureDailyMissionState(save, todayKey);
  return Math.min(mission.target, Math.max(0, Math.floor(state.progress[mission.id] ?? 0)));
}

export function isDailyMissionCompleted(
  save: SaveData,
  mission: DailyMissionConfig,
  todayKey = getTodayDateKey()
): boolean {
  return getDailyMissionProgress(save, mission, todayKey) >= mission.target;
}

export function isDailyMissionClaimed(
  save: SaveData,
  missionId: string,
  todayKey = getTodayDateKey()
): boolean {
  const state = ensureDailyMissionState(save, todayKey);
  return state.claimedIds.includes(missionId);
}

export function recordRunDailyMissionProgress(
  save: SaveData,
  summary: RunSummary,
  todayKey = getTodayDateKey()
): SaveData {
  const state = ensureDailyMissionState(save, todayKey);
  const missions = getDailyMissionsForDate(todayKey);
  const nextProgress: Record<string, number> = { ...state.progress };

  for (const m of missions) {
    let delta = 0;
    if (m.kind === 'flips') {
      delta = Math.max(0, summary.flipsCount);
    } else if (m.kind === 'coins') {
      delta = Math.max(0, summary.coinsEarned);
    } else if (m.kind === 'distance') {
      delta = Math.max(0, Math.floor(summary.distance));
    } else if (m.kind === 'fuel_cans') {
      delta = Math.max(0, summary.fuelCansCollected);
    } else if (m.kind === 'baghdad_coins') {
      delta = summary.biomeId === 'baghdad' ? Math.max(0, summary.coinsEarned) : 0;
    } else if (m.kind === 'stage_clear') {
      delta = summary.stageCleared ? 1 : 0;
    }
    if (delta > 0) {
      nextProgress[m.id] = Math.min(m.target, (nextProgress[m.id] ?? 0) + delta);
    }
  }

  return {
    ...save,
    dailyMissions: {
      dateKey: todayKey,
      progress: nextProgress,
      claimedIds: [...state.claimedIds],
    },
  };
}

export function claimDailyMission(
  save: SaveData,
  missionId: string,
  todayKey = getTodayDateKey()
): { save: SaveData; rewardCoins: number; rewardGems: number } | null {
  const state = ensureDailyMissionState(save, todayKey);
  if (state.claimedIds.includes(missionId)) return null;
  const missions = getDailyMissionsForDate(todayKey);
  const mission = missions.find((m) => m.id === missionId);
  if (!mission) return null;
  if ((state.progress[mission.id] ?? 0) < mission.target) return null;

  return {
    rewardCoins: mission.rewardCoins,
    rewardGems: mission.rewardGems,
    save: {
      ...save,
      coins: save.coins + mission.rewardCoins,
      gems: save.gems + mission.rewardGems,
      dailyMissions: {
        dateKey: todayKey,
        progress: { ...state.progress },
        claimedIds: [...state.claimedIds, missionId],
      },
    },
  };
}

export function countClaimableDailyMissions(save: SaveData, todayKey = getTodayDateKey()): number {
  const state = ensureDailyMissionState(save, todayKey);
  const missions = getDailyMissionsForDate(todayKey);
  let count = 0;
  for (const m of missions) {
    if (!state.claimedIds.includes(m.id) && (state.progress[m.id] ?? 0) >= m.target) {
      count += 1;
    }
  }
  return count;
}

export function getClaimableRewardsCount(save: SaveData, todayKey = getTodayDateKey()): number {
  let count = canClaimDailyReward(save, todayKey) ? 1 : 0;
  count += countClaimableDailyMissions(save, todayKey);
  for (const m of MILESTONES) {
    if (!save.claimedMilestones.includes(m.id) && isMilestoneUnlocked(save, m)) {
      count += 1;
    }
  }
  return count;
}

export function getUpgradeCost(key: UpgradeKey, currentLevel: number): number {
  if (currentLevel >= MAX_UPGRADE_LEVEL) return 0;
  const meta = UPGRADE_META[key];
  const raw = meta.baseCost * Math.pow(meta.costGrowth, currentLevel - 1);
  return Math.round(raw / 10) * 10;
}

export function getGadgetUpgradeCost(id: GadgetId, currentLevel: number): number {
  const cfg = GADGETS[id];
  if (currentLevel >= cfg.maxLevel) return 0;
  const base = Math.max(200, Math.round(cfg.unlockCost * 0.45));
  const raw = base * Math.pow(1.65, currentLevel - 1);
  return Math.round(raw / 25) * 25;
}

export interface EffectiveVehicleStats {
  torque: number;
  maxSpeed: number;
  springK: number;
  damperC: number;
  grip: number;
  fuelDuration: number;
  frontDriveRatio: number; // 0.14..0.50
  nitroThrust: number;
  nitroRechargeRate: number;
  magnetRadius: number;
  gliderGravityScale: number;
  gliderDamping: number;
  // Unique per-vehicle special ability modifiers
  fuelBurnScale: number;
  stuntBonusMultiplier: number;
  terrainPenaltyResistance: number; // 0..1 fraction of mud/ice/sand slip ignored
  landingShockReduction: number; // 0..1 fraction of landing trauma absorbed
  landingBoostSpeed: number; // px/s forward boost on clean jump landing
  rollcageCharges: number; // auto-recover saves per run
  maxSpeedKmhCap: number;
  passiveAeroGlide: boolean;
  hazardResistance: number; // 0..1 resistance to river/lava/boulder drag
  nitroBurnScale: number; // <1 means nitro lasts longer
  boostRampBonus: number; // extra boost multiplier on boost ramps
}

export interface VehicleDisplayRatings {
  speedPct: number;
  torquePct: number;
  gripPct: number;
}

/**
 * Unified 0..100 stat bar ratings shared across Garage and Shop cards so specs always agree.
 */
export function computeVehicleRatings(stats: EffectiveVehicleStats): VehicleDisplayRatings {
  return {
    speedPct: Math.min(100, Math.round((stats.maxSpeed / 1380) * 100)),
    torquePct: Math.min(100, Math.round((stats.torque / 3600) * 100)),
    gripPct: Math.min(100, Math.round((stats.grip / 2.55) * 100)),
  };
}

export function computeEffectiveStats(
  vehicleId: VehicleId,
  levels: UpgradeLevels,
  equippedGadget: GadgetId,
  gadgetLevels: Record<GadgetId, number>
): EffectiveVehicleStats {
  const v = VEHICLES[vehicleId];
  const eng = levels.engine - 1;
  const sus = levels.suspension - 1;
  const tir = levels.tires - 1;
  const ful = levels.fuel - 1;
  const awd = levels.awd - 1;

  const nitroLv = gadgetLevels.nitro ?? 1;
  const magnetLv = gadgetLevels.magnet ?? 1;
  const gliderLv = gadgetLevels.glider ?? 1;

  const perkId = v.perk.id;

  const baseNitroThrust = equippedGadget === 'nitro' ? 560 + (nitroLv - 1) * 78 : 0;
  const baseNitroRecharge = equippedGadget === 'nitro' ? 0.14 + (nitroLv - 1) * 0.025 : 0;
  const gadgetMagnetRadius = equippedGadget === 'magnet' ? 165 + (magnetLv - 1) * 38 : 0;
  const gadgetGliderGravity =
    equippedGadget === 'glider' ? Math.max(0.56, 0.8 - (gliderLv - 1) * 0.055) : 1.0;
  const gadgetGliderDamping = equippedGadget === 'glider' ? 2.4 + (gliderLv - 1) * 0.65 : 0;

  // Apply each vehicle's signature Special Ability cleanly into effective stats
  const fuelBurnScale = perkId === 'eco_climber' ? 0.85 : 1.0;
  const stuntBonusMultiplier = perkId === 'eco_climber' ? 1.2 : 1.0;
  const terrainPenaltyResistance =
    perkId === 'terrain_crusher' ? 0.65 : perkId === 'hazard_armor' ? 0.55 : 0;
  const landingShockReduction =
    perkId === 'terrain_crusher' ? 0.35 : perkId === 'hazard_armor' ? 0.45 : 0;
  const landingBoostSpeed = perkId === 'turbo_landing' ? 135 : 0;
  const rollcageCharges =
    perkId === 'hazard_armor' ? 2 : perkId === 'gold_rollcage' ? 1 : 0;
  const passiveAeroGlide = perkId === 'aero_jet';
  const hazardResistance =
    perkId === 'hazard_armor' ? 0.7 : perkId === 'terrain_crusher' ? 0.3 : 0;
  const nitroBurnScale = perkId === 'cyber_overdrive' ? 0.72 : 1.0;
  const boostRampBonus = perkId === 'cyber_overdrive' ? 1.18 : 1.0;

  const nitroThrust =
    perkId === 'aero_jet'
      ? Math.round(baseNitroThrust * 1.22)
      : perkId === 'cyber_overdrive'
        ? Math.round(baseNitroThrust * 1.12)
        : baseNitroThrust;
  const nitroRechargeRate =
    perkId === 'turbo_landing' || perkId === 'cyber_overdrive'
      ? baseNitroRecharge * 1.28
      : baseNitroRecharge;
  const magnetRadius =
    perkId === 'gold_rollcage' ? Math.max(115, gadgetMagnetRadius + 40) : gadgetMagnetRadius;
  const gliderGravityScale = passiveAeroGlide
    ? Math.min(0.86, gadgetGliderGravity * 0.92)
    : gadgetGliderGravity;
  const gliderDamping = passiveAeroGlide
    ? Math.max(1.15, gadgetGliderDamping + 0.65)
    : gadgetGliderDamping;
  const maxSpeedKmhCap =
    perkId === 'aero_jet'
      ? 235
      : perkId === 'cyber_overdrive'
        ? 228
        : perkId === 'gold_rollcage'
          ? 215
          : 200;

  return {
    torque: v.baseTorque * (1 + eng * 0.105),
    maxSpeed: v.baseMaxSpeed * (1 + eng * 0.058),
    springK: v.baseSpringK * (1 + sus * 0.06),
    damperC: v.baseDamperC * (1 + sus * 0.08),
    grip: v.baseGrip * (1 + tir * 0.095),
    fuelDuration: v.baseFuelSeconds * (1 + ful * 0.115),
    frontDriveRatio: Math.min(0.5, 0.14 + awd * 0.042),
    nitroThrust,
    nitroRechargeRate,
    magnetRadius,
    gliderGravityScale,
    gliderDamping,
    fuelBurnScale,
    stuntBonusMultiplier,
    terrainPenaltyResistance,
    landingShockReduction,
    landingBoostSpeed,
    rollcageCharges,
    maxSpeedKmhCap,
    passiveAeroGlide,
    hazardResistance,
    nitroBurnScale,
    boostRampBonus,
  };
}

export function purchaseUpgrade(
  save: SaveData,
  vehicleId: VehicleId,
  key: UpgradeKey
): SaveData | null {
  const current = save.upgrades[vehicleId][key];
  if (current >= MAX_UPGRADE_LEVEL) return null;
  const cost = getUpgradeCost(key, current);
  if (save.coins < cost) return null;

  return {
    ...save,
    coins: save.coins - cost,
    upgrades: {
      ...save.upgrades,
      [vehicleId]: {
        ...save.upgrades[vehicleId],
        [key]: current + 1,
      },
    },
  };
}

export function unlockOrSelectVehicle(save: SaveData, vehicleId: VehicleId): SaveData | null {
  if (save.unlockedVehicles.includes(vehicleId)) {
    return { ...save, selectedVehicle: vehicleId };
  }
  const cfg = VEHICLES[vehicleId];
  if (cfg.exclusiveTier) return null;
  const cost = cfg.cost;
  if (save.coins < cost) return null;
  return {
    ...save,
    coins: save.coins - cost,
    selectedVehicle: vehicleId,
    unlockedVehicles: [...save.unlockedVehicles, vehicleId],
  };
}

export function unlockOrEquipGadget(save: SaveData, gadgetId: GadgetId): SaveData | null {
  if (save.unlockedGadgets.includes(gadgetId)) {
    return { ...save, equippedGadget: gadgetId };
  }
  const cost = GADGETS[gadgetId].unlockCost;
  if (save.coins < cost) return null;
  return {
    ...save,
    coins: save.coins - cost,
    equippedGadget: gadgetId,
    unlockedGadgets: [...save.unlockedGadgets, gadgetId],
  };
}

export function upgradeGadget(save: SaveData, gadgetId: GadgetId): SaveData | null {
  if (!save.unlockedGadgets.includes(gadgetId)) return null;
  const current = save.gadgetLevels[gadgetId] ?? 1;
  const max = GADGETS[gadgetId].maxLevel;
  if (current >= max) return null;
  const cost = getGadgetUpgradeCost(gadgetId, current);
  if (save.coins < cost) return null;

  return {
    ...save,
    coins: save.coins - cost,
    gadgetLevels: {
      ...save.gadgetLevels,
      [gadgetId]: current + 1,
    },
  };
}

export function unlockOrEquipSkin(
  save: SaveData,
  vehicleId: VehicleId,
  skinId: VehicleSkinId
): SaveData | null {
  if (!(skinId in VEHICLE_SKINS)) return null;
  if (save.unlockedSkins.includes(skinId)) {
    return {
      ...save,
      equippedSkins: {
        ...save.equippedSkins,
        [vehicleId]: skinId,
      },
    };
  }
  const skin = VEHICLE_SKINS[skinId];
  if (save.coins < skin.costCoins) return null;
  return {
    ...save,
    coins: save.coins - skin.costCoins,
    unlockedSkins: [...save.unlockedSkins, skinId],
    equippedSkins: {
      ...save.equippedSkins,
      [vehicleId]: skinId,
    },
  };
}

export function unlockSkinWithGems(
  save: SaveData,
  vehicleId: VehicleId,
  skinId: VehicleSkinId
): SaveData | null {
  if (!(skinId in VEHICLE_SKINS)) return null;
  if (save.unlockedSkins.includes(skinId)) {
    return {
      ...save,
      equippedSkins: {
        ...save.equippedSkins,
        [vehicleId]: skinId,
      },
    };
  }
  const skin = VEHICLE_SKINS[skinId];
  if (skin.costGems <= 0 || save.gems < skin.costGems) return null;
  return {
    ...save,
    gems: save.gems - skin.costGems,
    unlockedSkins: [...save.unlockedSkins, skinId],
    equippedSkins: {
      ...save.equippedSkins,
      [vehicleId]: skinId,
    },
  };
}

export function saveBestGhostForBiome(
  save: SaveData,
  biomeId: BiomeId,
  vehicleId: VehicleId,
  distance: number,
  samples: GhostSample[]
): SaveData {
  if (distance < 55 || samples.length < 4) return save;
  const existing = save.ghostsByBiome?.[biomeId];
  if (existing && existing.distance >= distance) return save;
  // Cap serialized sample tuples at 480 to keep localStorage lightweight
  const trimmed: GhostSample[] =
    samples.length <= 480
      ? samples
      : samples.filter((_, idx) => idx % Math.ceil(samples.length / 480) === 0 || idx === samples.length - 1);
  return {
    ...save,
    ghostsByBiome: {
      ...(save.ghostsByBiome ?? {}),
      [biomeId]: {
        distance: Math.floor(distance),
        vehicleId,
        samples: trimmed,
      },
    },
  };
}

export function parseSaveData(raw: string | null): SaveData {
  const def = createDefaultSaveData();
  if (!raw) return def;
  try {
    const parsed = JSON.parse(raw) as Partial<SaveData> & {
      bestByBiome?: Record<string, number>;
    };
    const upgrades: Record<VehicleId, UpgradeLevels> = {
      buggy: { ...createDefaultUpgrades(), ...(parsed.upgrades?.buggy ?? {}) },
      rally: { ...createDefaultUpgrades(), ...(parsed.upgrades?.rally ?? {}) },
      monster: { ...createDefaultUpgrades(), ...(parsed.upgrades?.monster ?? {}) },
      cyber_gt: { ...createDefaultUpgrades(), ...(parsed.upgrades?.cyber_gt ?? {}) },
      titan_6x6: { ...createDefaultUpgrades(), ...(parsed.upgrades?.titan_6x6 ?? {}) },
      desert_beast: { ...createDefaultUpgrades(), ...(parsed.upgrades?.desert_beast ?? {}) },
      peak_rocket: { ...createDefaultUpgrades(), ...(parsed.upgrades?.peak_rocket ?? {}) },
    };
    const unlockedVehicles = Array.isArray(parsed.unlockedVehicles)
      ? Array.from(
          new Set<VehicleId>([
            'buggy',
            ...parsed.unlockedVehicles.filter((v): v is VehicleId => v in VEHICLES),
          ])
        )
      : ['buggy' as VehicleId];

    const unlockedSkins = Array.isArray(parsed.unlockedSkins)
      ? Array.from(
          new Set<VehicleSkinId>([
            'stock',
            ...parsed.unlockedSkins.filter((s): s is VehicleSkinId => s in VEHICLE_SKINS),
          ])
        )
      : ['stock' as VehicleSkinId];

    const rawEquippedSkins = (parsed.equippedSkins ?? {}) as Partial<
      Record<VehicleId, VehicleSkinId>
    >;
    const pickEquippedSkin = (vid: VehicleId): VehicleSkinId => {
      const candidate = rawEquippedSkins[vid];
      return candidate && unlockedSkins.includes(candidate) ? candidate : 'stock';
    };
    const equippedSkins: Record<VehicleId, VehicleSkinId> = {
      buggy: pickEquippedSkin('buggy'),
      rally: pickEquippedSkin('rally'),
      monster: pickEquippedSkin('monster'),
      cyber_gt: pickEquippedSkin('cyber_gt'),
      titan_6x6: pickEquippedSkin('titan_6x6'),
      desert_beast: pickEquippedSkin('desert_beast'),
      peak_rocket: pickEquippedSkin('peak_rocket'),
    };

    const unlockedGadgets = Array.isArray(parsed.unlockedGadgets)
      ? Array.from(
          new Set<GadgetId>([
            'nitro',
            ...parsed.unlockedGadgets.filter((g): g is GadgetId => g in GADGETS),
          ])
        )
      : ['nitro' as GadgetId];

    const unlockedBiomes = Array.isArray(parsed.unlockedBiomes)
      ? Array.from(
          new Set<BiomeId>([
            'highlands',
            'baghdad',
            ...parsed.unlockedBiomes.filter((b): b is BiomeId => b in BIOMES),
          ])
        )
      : ['highlands' as BiomeId, 'baghdad' as BiomeId];

    const completedBiomes = Array.isArray(parsed.completedBiomes)
      ? Array.from(
          new Set<BiomeId>(parsed.completedBiomes.filter((b): b is BiomeId => b in BIOMES))
        )
      : [];

    const selectedVehicle: VehicleId =
      parsed.selectedVehicle && unlockedVehicles.includes(parsed.selectedVehicle)
        ? parsed.selectedVehicle
        : 'buggy';

    const equippedGadget: GadgetId =
      parsed.equippedGadget && unlockedGadgets.includes(parsed.equippedGadget)
        ? parsed.equippedGadget
        : 'nitro';

    const rawSelectedBiome = parsed.selectedBiome as string | undefined;
    const mappedBiome = rawSelectedBiome === 'sunset' ? 'desert' : rawSelectedBiome;
    const selectedBiome: BiomeId =
      mappedBiome && mappedBiome in BIOMES && unlockedBiomes.includes(mappedBiome as BiomeId)
        ? (mappedBiome as BiomeId)
        : 'highlands';

    const selectedMode: GameMode =
      parsed.selectedMode && parsed.selectedMode in GAME_MODES ? parsed.selectedMode : 'stages';

    const claimedMilestones = Array.isArray(parsed.claimedMilestones)
      ? Array.from(new Set(parsed.claimedMilestones.filter((m): m is string => typeof m === 'string')))
      : [];

    const todayKey = getTodayDateKey();
    const rawMissions = parsed.dailyMissions as Partial<DailyMissionState> | undefined;
    const dailyMissions: DailyMissionState =
      rawMissions && typeof rawMissions.dateKey === 'string' && rawMissions.dateKey === todayKey
        ? {
            dateKey: rawMissions.dateKey,
            progress:
              rawMissions.progress && typeof rawMissions.progress === 'object'
                ? Object.fromEntries(
                    Object.entries(rawMissions.progress).map(([k, v]) => [
                      k,
                      typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0,
                    ])
                  )
                : {},
            claimedIds: Array.isArray(rawMissions.claimedIds)
              ? Array.from(
                  new Set(rawMissions.claimedIds.filter((id): id is string => typeof id === 'string'))
                )
              : [],
          }
        : createDefaultDailyMissions(todayKey);

    const rawSettings = (parsed.settings ?? {}) as Partial<GameSettings>;
    const defaultSettings = createDefaultSettings();
    const graphicsQuality: GraphicsQuality =
      rawSettings.graphicsQuality === 'low' ||
      rawSettings.graphicsQuality === 'medium' ||
      rawSettings.graphicsQuality === 'high'
        ? rawSettings.graphicsQuality
        : defaultSettings.graphicsQuality;
    const controlSize: ControlSize =
      rawSettings.controlSize === 'large' || rawSettings.controlSize === 'standard'
        ? rawSettings.controlSize
        : defaultSettings.controlSize;
    const defaultCamera: CameraViewMode =
      rawSettings.defaultCamera === 'cockpit' || rawSettings.defaultCamera === 'side'
        ? rawSettings.defaultCamera
        : defaultSettings.defaultCamera;
    const sfxVolume =
      typeof rawSettings.sfxVolume === 'number' && Number.isFinite(rawSettings.sfxVolume)
        ? Math.max(0, Math.min(1, rawSettings.sfxVolume))
        : defaultSettings.sfxVolume;
    const musicVolume =
      typeof rawSettings.musicVolume === 'number' && Number.isFinite(rawSettings.musicVolume)
        ? Math.max(0, Math.min(1, rawSettings.musicVolume))
        : defaultSettings.musicVolume;
    const screenShake =
      typeof rawSettings.screenShake === 'boolean'
        ? rawSettings.screenShake
        : defaultSettings.screenShake;
    const hapticsEnabled =
      typeof rawSettings.hapticsEnabled === 'boolean'
        ? rawSettings.hapticsEnabled
        : defaultSettings.hapticsEnabled;

    return {
      coins:
        typeof parsed.coins === 'number' && Number.isFinite(parsed.coins) && parsed.coins >= 0
          ? Math.floor(parsed.coins)
          : def.coins,
      gems:
        typeof parsed.gems === 'number' && Number.isFinite(parsed.gems) && parsed.gems >= 0
          ? Math.floor(parsed.gems)
          : def.gems,
      bestDistance:
        typeof parsed.bestDistance === 'number' && Number.isFinite(parsed.bestDistance)
          ? Math.max(0, Math.floor(parsed.bestDistance))
          : 0,
      bestEndlessDistance:
        typeof parsed.bestEndlessDistance === 'number' && Number.isFinite(parsed.bestEndlessDistance)
          ? Math.max(0, Math.floor(parsed.bestEndlessDistance))
          : 0,
      bestTimeAttackDistance:
        typeof parsed.bestTimeAttackDistance === 'number' &&
        Number.isFinite(parsed.bestTimeAttackDistance)
          ? Math.max(0, Math.floor(parsed.bestTimeAttackDistance))
          : 0,
      bestByBiome: {
        highlands: Number(parsed.bestByBiome?.highlands ?? 0) || 0,
        desert: Number(parsed.bestByBiome?.desert ?? parsed.bestByBiome?.sunset ?? 0) || 0,
        baghdad: Number(parsed.bestByBiome?.baghdad ?? 0) || 0,
        forest: Number(parsed.bestByBiome?.forest ?? 0) || 0,
        dubai: Number(parsed.bestByBiome?.dubai ?? 0) || 0,
        kurdistan: Number(parsed.bestByBiome?.kurdistan ?? 0) || 0,
        snow: Number(parsed.bestByBiome?.snow ?? 0) || 0,
        cairo: Number(parsed.bestByBiome?.cairo ?? 0) || 0,
        volcano: Number(parsed.bestByBiome?.volcano ?? 0) || 0,
        tokyo: Number(parsed.bestByBiome?.tokyo ?? 0) || 0,
      },
      ghostsByBiome: (() => {
        const out: Partial<Record<BiomeId, GhostRecording>> = {};
        const rawGhosts = parsed.ghostsByBiome as Record<string, unknown> | undefined;
        if (!rawGhosts || typeof rawGhosts !== 'object') return out;
        for (const [bKey, val] of Object.entries(rawGhosts)) {
          if (!(bKey in BIOMES) || !val || typeof val !== 'object') continue;
          const rec = val as Partial<GhostRecording>;
          if (
            typeof rec.distance === 'number' &&
            Number.isFinite(rec.distance) &&
            rec.vehicleId &&
            rec.vehicleId in VEHICLES &&
            Array.isArray(rec.samples)
          ) {
            const cleanSamples: GhostSample[] = [];
            for (const s of rec.samples) {
              if (
                Array.isArray(s) &&
                s.length === 4 &&
                s.every((n) => typeof n === 'number' && Number.isFinite(n))
              ) {
                cleanSamples.push([s[0], s[1], s[2], s[3]]);
              }
            }
            if (cleanSamples.length >= 2) {
              out[bKey as BiomeId] = {
                distance: Math.max(0, Math.floor(rec.distance)),
                vehicleId: rec.vehicleId,
                samples: cleanSamples.slice(0, 500),
              };
            }
          }
        }
        return out;
      })(),
      selectedBiome,
      selectedMode,
      unlockedBiomes,
      completedBiomes,
      selectedVehicle,
      unlockedVehicles,
      unlockedSkins,
      equippedSkins,
      upgrades,
      equippedGadget,
      unlockedGadgets,
      gadgetLevels: {
        nitro: Math.min(GADGETS.nitro.maxLevel, Math.max(1, Number(parsed.gadgetLevels?.nitro ?? 1) || 1)),
        magnet: Math.min(GADGETS.magnet.maxLevel, Math.max(1, Number(parsed.gadgetLevels?.magnet ?? 1) || 1)),
        glider: Math.min(GADGETS.glider.maxLevel, Math.max(1, Number(parsed.gadgetLevels?.glider ?? 1) || 1)),
      },
      lastDailyClaimDate:
        typeof parsed.lastDailyClaimDate === 'string' ? parsed.lastDailyClaimDate : null,
      dailyStreak:
        typeof parsed.dailyStreak === 'number' && Number.isFinite(parsed.dailyStreak)
          ? Math.max(0, Math.floor(parsed.dailyStreak))
          : 0,
      dailyMissions,
      claimedMilestones,
      removeAdsOwned: Boolean(parsed.removeAdsOwned) || hasRemoveAds(),
      muted: Boolean(parsed.muted),
      settings: {
        sfxVolume,
        musicVolume,
        graphicsQuality,
        screenShake,
        hapticsEnabled,
        controlSize,
        defaultCamera,
      },
    };
  } catch {
    return def;
  }
}

export function loadSaveData(): SaveData {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return createDefaultSaveData();
    }
    return parseSaveData(window.localStorage.getItem(SAVE_STORAGE_KEY));
  } catch {
    return createDefaultSaveData();
  }
}

export function persistSaveData(data: SaveData): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(data));
    }
  } catch {
    // Ignore storage quota errors in restricted sandboxes
  }
}
