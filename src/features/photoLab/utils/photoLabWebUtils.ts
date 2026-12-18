/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Shared pure utilities for NL PhotoLab:
 * - 90-word Arabic-to-English web search dictionary (`AR_WORDS`)
 * - Creative Commons / Iconify `.attribution.txt` formatter
 * - Safe image dimension & Blob/DataURL conversion helpers
 */

import {
  PHOTOLAB_ASPECT_RATIOS,
  type PhotoLabAspectRatio,
  type PhotoLabWebSearchItem,
} from '../photoLabTypes';

export const PHOTOLAB_AR_WORDS: Readonly<Record<string, string>> = Object.freeze({
  'قطة': 'cat',
  'قط': 'cat',
  'كلب': 'dog',
  'طائر': 'bird',
  'عصفور': 'bird',
  'حصان': 'horse',
  'أسد': 'lion',
  'اسد': 'lion',
  'نمر': 'tiger',
  'فراشة': 'butterfly',
  'سمكة': 'fish',
  'قهوة': 'coffee',
  'شاي': 'tea',
  'طعام': 'food',
  'خبز': 'bread',
  'فاكهة': 'fruit',
  'فواكه': 'fruit',
  'تفاحة': 'apple',
  'برتقال': 'orange',
  'زهرة': 'flower',
  'وردة': 'rose',
  'ورد': 'flowers',
  'شجرة': 'tree',
  'غابة': 'forest',
  'طبيعة': 'nature',
  'جبل': 'mountain',
  'جبال': 'mountains',
  'بحر': 'sea',
  'محيط': 'ocean',
  'شاطئ': 'beach',
  'صحراء': 'desert',
  'نهر': 'river',
  'سماء': 'sky',
  'غيوم': 'clouds',
  'سحاب': 'clouds',
  'شمس': 'sun',
  'قمر': 'moon',
  'نجوم': 'stars',
  'غروب': 'sunset',
  'شروق': 'sunrise',
  'مطر': 'rain',
  'ثلج': 'snow',
  'نار': 'fire',
  'ماء': 'water',
  'خلفية': 'background',
  'خلفيات': 'background',
  'أيقونة': 'icon',
  'ايقونة': 'icon',
  'أيقونات': 'icons',
  'شعار': 'logo',
  'مسجد': 'mosque',
  'جامع': 'mosque',
  'عمارة': 'architecture',
  'مبنى': 'building',
  'مدينة': 'city',
  'شارع': 'street',
  'منزل': 'house',
  'بيت': 'house',
  'غرفة': 'room',
  'مكتب': 'office',
  'سيارة': 'car',
  'طائرة': 'airplane',
  'سفينة': 'ship',
  'قطار': 'train',
  'دراجة': 'bicycle',
  'كتاب': 'book',
  'كتب': 'books',
  'قلم': 'pen',
  'ورق': 'paper',
  'هاتف': 'phone',
  'حاسوب': 'laptop',
  'كمبيوتر': 'computer',
  'كاميرا': 'camera',
  'ساعة': 'watch',
  'موسيقى': 'music',
  'فن': 'art',
  'رسم': 'drawing',
  'تصميم': 'design',
  'شخص': 'person',
  'رجل': 'man',
  'امرأة': 'woman',
  'طفل': 'child',
  'عائلة': 'family',
  'قلب': 'heart',
  'نجمة': 'star',
  'سهم': 'arrow',
  'بحث': 'search',
  'إعدادات': 'settings',
  'مفتاح': 'key',
  'قفل': 'lock',
  'رسالة': 'mail',
  'بريد': 'mail',
  'تسوق': 'shopping',
  'سلة': 'cart',
  'خريطة': 'map',
  'موقع': 'location',
  'رياضة': 'sport',
  'كرة': 'ball',
  'سفر': 'travel',
  'ذهب': 'gold',
  'رخام': 'marble',
  'خشب': 'wood',
  'زجاج': 'glass',
  'ليل': 'night',
  'ضوء': 'light',
  'ظل': 'shadow',
});

export interface TranslatedQueryResult {
  original: string;
  translated: string;
  didTranslate: boolean;
}

export function translateArabicWebQuery(rawQuery: string): TranslatedQueryResult {
  const original = String(rawQuery || '').trim().slice(0, 140);
  if (!original) {
    return { original: '', translated: '', didTranslate: false };
  }
  if (!/[\u0600-\u06FF]/.test(original)) {
    return { original, translated: original, didTranslate: false };
  }

  const tokens = original.split(/[\s,،]+/).filter(Boolean);
  let didTranslate = false;
  const out = tokens.map((tok) => {
    const clean = tok.replace(/[\u064B-\u065F\u0670\u0640]/g, '');
    if (PHOTOLAB_AR_WORDS[clean]) {
      didTranslate = true;
      return PHOTOLAB_AR_WORDS[clean];
    }
    const withoutAl = clean.replace(/^ال(?=\S{2,})/, '');
    if (PHOTOLAB_AR_WORDS[withoutAl]) {
      didTranslate = true;
      return PHOTOLAB_AR_WORDS[withoutAl];
    }
    return tok;
  });

  return {
    original,
    translated: out.join(' ').trim() || original,
    didTranslate,
  };
}

export function formatAttributionTxt(
  item: Pick<
    PhotoLabWebSearchItem,
    'title' | 'creator' | 'licence' | 'licenceUrl' | 'source' | 'provider'
  >,
): string {
  const lines = [
    `Title: ${item.title || 'Untitled'}`,
    `Creator: ${item.creator || 'Unknown'}`,
    `License: ${item.licence || 'Open License'}${item.licenceUrl ? ` (${item.licenceUrl})` : ''}`,
    `Source: ${item.provider || item.source || 'Open Web'}`,
  ];
  if (item.source && /^https?:\/\//i.test(item.source)) {
    lines.push(`Source URL: ${item.source}`);
  }
  return lines.join('\n');
}

export function getAspectRatioDimensions(ratio: PhotoLabAspectRatio): {
  width: number;
  height: number;
} {
  const found = PHOTOLAB_ASPECT_RATIOS.find((item) => item.id === ratio);
  return found ? { width: found.width, height: found.height } : { width: 1024, height: 1024 };
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to encode blob as Data URL'));
      }
    };
    reader.onerror = () => reject(new Error('FileReader error'));
    reader.readAsDataURL(blob);
  });
}

export async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const res = await fetch(dataUrl);
  return res.blob();
}

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image'));
    img.src = src;
  });
}

export async function getBlobDimensions(
  blob: Blob,
): Promise<{ width: number; height: number; dataUrl: string }> {
  const dataUrl = await blobToDataUrl(blob);
  const img = await loadImageElement(dataUrl);
  return {
    width: img.naturalWidth || img.width || 1024,
    height: img.naturalHeight || img.height || 1024,
    dataUrl,
  };
}

export const MAX_INPAINT_DIM = 2048;

export function getClampedInpaintDimensions(
  width: number,
  height: number,
  maxDim: number = MAX_INPAINT_DIM,
): { width: number; height: number } {
  const w = Math.max(1, Math.round(width || 1));
  const h = Math.max(1, Math.round(height || 1));
  const longest = Math.max(w, h);
  if (longest <= maxDim) {
    return { width: w, height: h };
  }
  const scale = maxDim / longest;
  return {
    width: Math.max(1, Math.round(w * scale)),
    height: Math.max(1, Math.round(h * scale)),
  };
}

export async function downscaleBlobToMaxDim(
  blob: Blob,
  maxDim: number = MAX_INPAINT_DIM,
): Promise<Blob> {
  const objectUrl = URL.createObjectURL(blob);
  try {
    const img = await loadImageElement(objectUrl);
    const naturalW = img.naturalWidth || img.width;
    const naturalH = img.naturalHeight || img.height;
    if (!naturalW || !naturalH) return blob;
    const target = getClampedInpaintDimensions(naturalW, naturalH, maxDim);
    if (target.width === naturalW && target.height === naturalH) {
      return blob;
    }
    const canvas = document.createElement('canvas');
    canvas.width = target.width;
    canvas.height = target.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      canvas.width = 0;
      canvas.height = 0;
      return blob;
    }
    ctx.drawImage(img, 0, 0, target.width, target.height);
    try {
      const scaled = await new Promise<Blob | null>((resolve) => {
        canvas.toBlob((out) => resolve(out), 'image/png');
      });
      return scaled ?? blob;
    } finally {
      canvas.width = 0;
      canvas.height = 0;
    }
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
