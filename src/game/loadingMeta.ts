import type { BiomeId, GameMode } from './types';

export type LoadingArtworkTheme = 'boot' | 'arab' | 'peaks';

export interface LoadingStageTip {
  theme: Exclude<LoadingArtworkTheme, 'boot'>;
  regionLabel: string;
  tip: string;
}

const ARAB_BIOMES: ReadonlySet<BiomeId> = new Set<BiomeId>(['desert', 'baghdad', 'dubai', 'cairo']);

export const BOOT_LOADING_STEPS: readonly string[] = [
  'تهيئة محرك الفيزياء والتعليق...',
  'تحميل المراحل والمركبات الاحترافية...',
  'ضبط الرسومات والصوت المحيطي...',
  'جاهز للانطلاق!',
];

export const RACE_LOADING_STEPS: readonly string[] = [
  'فحص ضغط الإطارات والنيترو...',
  'تجهيز التضاريس والإضاءة الديناميكية...',
  'إشعال المحرك... استعد!',
];

export const BOOT_TIPS: readonly string[] = [
  'وازن سيارتك في الهواء باستخدام البنزين والفرامل لهبوط مثالي وجمع نقاط إضافية.',
  'بدّل بين الكاميرا الجانبية ومنظور السائق الداخلي في أي وقت بالضغط على زر الكاميرا.',
  'طوّر نظام التعليق والإطارات في الكراج لتجاوز المنحدرات الجبلية والثلجية بثبات أعلى.',
];

const BIOME_LOADING_META: Record<BiomeId, LoadingStageTip> = {
  highlands: {
    theme: 'peaks',
    regionLabel: 'المرتفعات الخضراء',
    tip: 'حافظ على وتيرة متزنة فوق التلال المتتالية واجمع عبوات الوقود قبل القفزات العالية.',
  },
  desert: {
    theme: 'arab',
    regionLabel: 'الصحراء العربية',
    tip: 'الكثبان الرملية ناعمة — استخدم دفعات قصيرة من النيترو عند قمة الكثيب لكسب سرعة إضافية.',
  },
  baghdad: {
    theme: 'arab',
    regionLabel: 'عاصمة التراث',
    tip: 'راقب الجسور التراثية والمنعطفات المتتالية، واستفد من القفزات المتزنة لحصد العملات.',
  },
  forest: {
    theme: 'peaks',
    regionLabel: 'غابة الصنوبر',
    tip: 'المسارات الغابية مليئة بالمنحدرات الجذرية — طوّر الإطارات لزيادة التماسك تحت المطر.',
  },
  kurdistan: {
    theme: 'peaks',
    regionLabel: 'جبال كردستان',
    tip: 'القمم الشاهقة تمنحك وقتاً أطول في الهواء؛ اضبط زاوية الهبوط بدقة لتفادي الانقلاب.',
  },
  dubai: {
    theme: 'arab',
    regionLabel: 'أبراج المستقبل',
    tip: 'السرعة العالية مفتاح هذا المسار — احتفظ بشحنة النيترو للجسور المعلقة والمنصات الطويلة.',
  },
  snow: {
    theme: 'peaks',
    regionLabel: 'القمم الثلجية',
    tip: 'الجليد يقلل التماسك على المرتفعات؛ خفّف الضغط قليلاً قبل القمم الحادة للحفاظ على التوازن.',
  },
  cairo: {
    theme: 'arab',
    regionLabel: 'أهرامات الجيزة',
    tip: 'استفد من توازن السيارة على التلال الرملية الملكية، واستخدم النيترو قبل الجسور الحجرية.',
  },
  volcano: {
    theme: 'peaks',
    regionLabel: 'فوهة البركان',
    tip: 'المنحدرات البازلتية حادة جداً — طوّر المحرك والتعليق للتحكم بالهبوط فوق فوهات الحمم.',
  },
  tokyo: {
    theme: 'peaks',
    regionLabel: 'طوكيو الليلية',
    tip: 'الإسفلت المبلل بالمطر يمنح سرعة فائقة لكنه زلق عند القمم؛ حافظ على ثبات الإطارات.',
  },
};

export function getLoadingThemeForBiome(biomeId: BiomeId): Exclude<LoadingArtworkTheme, 'boot'> {
  return ARAB_BIOMES.has(biomeId) ? 'arab' : 'peaks';
}

export function getLoadingMetaForBiome(biomeId: BiomeId): LoadingStageTip {
  return BIOME_LOADING_META[biomeId] ?? BIOME_LOADING_META.highlands;
}

export function getLoadingStepLabel(mode: 'boot' | 'race', progressPct: number): string {
  const steps = mode === 'boot' ? BOOT_LOADING_STEPS : RACE_LOADING_STEPS;
  const clamped = Math.max(0, Math.min(100, progressPct));
  const index = Math.min(steps.length - 1, Math.floor((clamped / 100) * steps.length));
  return steps[index];
}

export function getModeBadgeLabel(mode: GameMode): string {
  if (mode === 'hazards') return 'تحدي المخاطر';
  if (mode === 'endless') return 'اللعب المفتوح';
  if (mode === 'time_attack') return 'سباق الوقت';
  return 'وضع المراحل';
}
