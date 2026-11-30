/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Arabic + Latin typography registry and Google Fonts loader for Design Studio.
 */

export interface DesignFontOption {
  id: string;
  label: string;
  family: string;
  script: 'ar' | 'latin' | 'both';
  sample: string;
}

export const DESIGN_FONTS: DesignFontOption[] = [
  {
    id: 'cairo',
    label: 'Cairo',
    family: '"Cairo", "Readex Pro", sans-serif',
    script: 'both',
    sample: 'تصميم احترافي · Pro Design',
  },
  {
    id: 'readex-pro',
    label: 'Readex Pro',
    family: '"Readex Pro Variable", "Readex Pro", "Cairo", sans-serif',
    script: 'both',
    sample: 'أسلوب عصري · Modern Sans',
  },
  {
    id: 'tajawal',
    label: 'Tajawal',
    family: '"Tajawal", "Cairo", sans-serif',
    script: 'ar',
    sample: 'وضوح هندسي عربي',
  },
  {
    id: 'amiri',
    label: 'Amiri',
    family: '"Amiri", Georgia, serif',
    script: 'ar',
    sample: 'خط أميري كلاسيكي',
  },
  {
    id: 'plus-jakarta',
    label: 'Plus Jakarta Sans',
    family: '"Plus Jakarta Sans", "Cairo", sans-serif',
    script: 'latin',
    sample: 'Clean Geometric Display',
  },
  {
    id: 'playfair',
    label: 'Playfair Display',
    family: '"Playfair Display", "Amiri", serif',
    script: 'latin',
    sample: 'Editorial Serif Title',
  },
  {
    id: 'bebas',
    label: 'Bebas Neue',
    family: '"Bebas Neue", "Bangers", sans-serif',
    script: 'latin',
    sample: 'BOLD IMPACT HEADLINE',
  },
  {
    id: 'inter',
    label: 'Inter',
    family: '"Inter", "Cairo", sans-serif',
    script: 'latin',
    sample: 'Crisp UI & Deck Copy',
  },
  {
    id: 'share-tech-mono',
    label: 'Share Tech Mono',
    family: '"Share Tech Mono", monospace',
    script: 'latin',
    sample: '01 · MONO METRICS',
  },
];

const GOOGLE_FONTS_HREF =
  'https://fonts.googleapis.com/css2?family=Amiri:ital,wght@0,400;0,700;1,400&family=Bebas+Neue&family=Cairo:wght@400;600;700;800&family=Inter:wght@400;600;700;800&family=Playfair+Display:ital,wght@0,600;0,700;1,600&family=Plus+Jakarta+Sans:wght@400;600;700;800&family=Readex+Pro:wght@400;600;700&family=Tajawal:wght@400;500;700;800&display=swap';

export function ensureDesignFontsLoaded(): void {
  if (typeof document === 'undefined') return;
  const id = 'nl-design-google-fonts';
  if (document.getElementById(id)) return;
  const link = document.createElement('link');
  link.id = id;
  link.rel = 'stylesheet';
  link.href = GOOGLE_FONTS_HREF;
  document.head.appendChild(link);
}

export interface DesignFontPairing {
  id: string;
  label: string;
  headingText: string;
  headingFont: string;
  headingSize: number;
  headingWeight: number;
  subText: string;
  subFont: string;
  subSize: number;
  dir: 'rtl' | 'ltr';
}

export const DESIGN_FONT_PAIRINGS: DesignFontPairing[] = [
  {
    id: 'arabic-modern',
    label: 'ثنائي عربي عصري',
    headingText: 'رؤية إبداعية متكاملة',
    headingFont: '"Cairo", "Readex Pro", sans-serif',
    headingSize: 72,
    headingWeight: 800,
    subText: 'تصميم عرض احترافي باللغة العربية بخطوط متناسقة',
    subFont: '"Tajawal", "Cairo", sans-serif',
    subSize: 28,
    dir: 'rtl',
  },
  {
    id: 'arabic-editorial',
    label: 'ثنائي أميري أدبي',
    headingText: 'قصيدة الضوء والظل',
    headingFont: '"Amiri", Georgia, serif',
    headingSize: 76,
    headingWeight: 700,
    subText: 'إصدار خاص · الطبعة الفنية الأولى',
    subFont: '"Readex Pro Variable", "Readex Pro", sans-serif',
    subSize: 24,
    dir: 'rtl',
  },
  {
    id: 'editorial-serif',
    label: 'Editorial Luxury',
    headingText: 'Timeless Visual Craft',
    headingFont: '"Playfair Display", "Amiri", serif',
    headingSize: 74,
    headingWeight: 700,
    subText: 'CURATED COLLECTION · EDITION 2026',
    subFont: '"Plus Jakarta Sans", sans-serif',
    subSize: 22,
    dir: 'ltr',
  },
  {
    id: 'bold-impact',
    label: 'Bold Poster Impact',
    headingText: 'BREAKING THE FRAME',
    headingFont: '"Bebas Neue", "Bangers", sans-serif',
    headingSize: 96,
    headingWeight: 700,
    subText: 'High contrast display typography for thumbnails & covers',
    subFont: '"Inter", sans-serif',
    subSize: 24,
    dir: 'ltr',
  },
];
