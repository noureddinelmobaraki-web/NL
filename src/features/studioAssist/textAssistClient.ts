/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Stateless Studio Text-Assist & Document/Image OCR Client
 * (`POST /studio/text-assist` & `POST /studio/ocr`)
 * - Zero persistence: never saves user prompts, images, or texts on the server.
 * - Zero provider/model brand names exposed in UI messages.
 */

import { WORKER_STUDIO_BASE } from '../../config/studioWorker';

export type TextAssistAction =
  | 'diacritize'
  | 'auto_tags'
  | 'invent_style'
  | 'enhance_image_prompt'
  | 'translate_lyrics'
  | 'voice_clone_generate_sample'
  | 'voice_clone_generate_dialogue'
  | 'voice_clone_match_dialect'
  | 'voice_clone_add_fx_tags'
  | 'music_generate_lyrics'
  | 'music_generate_style_prompt';

export type LyricsTranslateLang = 'ar' | 'en' | 'fr' | 'es';

export type TextAssistQualityMode = 'fast' | 'deep';

export type StudioOcrMode = 'clean_text' | 'diacritized_ar' | 'markdown_tables';

export interface TextAssistRequest {
  action: TextAssistAction;
  text: string;
  targetLang?: LyricsTranslateLang | string;
  quality?: TextAssistQualityMode;
  dialect?: string;
  supportedTags?: string[];
  genre?: string;
  mood?: string;
  topic?: string;
  modelId?: string;
  speakersCount?: number;
  signal?: AbortSignal;
}

export interface TextAssistResponse {
  ok: boolean;
  action: TextAssistAction;
  text: string;
  result: string;
  stylePrompt?: string;
  taggedText?: string;
  suggestedVoice?: string;
}

export interface StudioOcrRequest {
  imageBase64: string;
  mimeType?: string;
  mode?: StudioOcrMode;
  signal?: AbortSignal;
}

export interface StudioOcrResponse {
  ok: boolean;
  mode: StudioOcrMode;
  text: string;
}

/**
 * Calls `POST /studio/text-assist` on the NL Cloudflare Worker.
 */
export async function runStudioTextAssist(
  req: TextAssistRequest,
): Promise<TextAssistResponse> {
  const cleanText = String(req.text || '').trim();
  const allowsEmptySeed =
    req.action === 'voice_clone_generate_sample' ||
    req.action === 'voice_clone_generate_dialogue' ||
    req.action === 'music_generate_lyrics' ||
    req.action === 'music_generate_style_prompt';
  if (!cleanText && !allowsEmptySeed) {
    throw new Error('يرجى إدخال النص أولاً قبل تشغيل الأداة الذكية.');
  }

  const res = await fetch(`${WORKER_STUDIO_BASE}/studio/text-assist`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      action: req.action,
      text: cleanText || 'نص تعبيري احترافي',
      ...(req.targetLang ? { targetLang: req.targetLang } : {}),
      ...(req.quality ? { quality: req.quality } : {}),
      ...(req.dialect ? { dialect: req.dialect } : {}),
      ...(Array.isArray(req.supportedTags) && req.supportedTags.length > 0
        ? { supportedTags: req.supportedTags }
        : {}),
      ...(req.genre ? { genre: req.genre } : {}),
      ...(req.mood ? { mood: req.mood } : {}),
      ...(req.topic ? { topic: req.topic } : {}),
      ...(req.modelId ? { modelId: req.modelId } : {}),
      ...(typeof req.speakersCount === 'number'
        ? { speakersCount: req.speakersCount }
        : {}),
    }),
    signal: req.signal,
  });

  if (!res.ok) {
    let errCode = '';
    try {
      const errBody = (await res.json()) as { error?: string };
      errCode = String(errBody.error || '');
    } catch {
      /* ignore */
    }
    if (res.status === 429) {
      throw new Error('الخدمة مشغولة حالياً بسبب ضغط الطلبات، يرجى المحاولة بعد لحظات.');
    }
    if (errCode === 'text_too_long' || res.status === 413) {
      throw new Error('النص طويل جداً، يرجى تقسيمه إلى فقرات أقصر.');
    }
    throw new Error('تعذر إتمام المعالجة النصية الذكية حالياً، يرجى المحاولة مرة أخرى.');
  }

  const data = (await res.json()) as Partial<TextAssistResponse> & {
    result?: string;
  };
  const outText = String(
    data?.result || data?.text || data?.taggedText || cleanText,
  ).trim();
  return {
    ok: true,
    action: req.action,
    text: outText,
    result: outText,
    stylePrompt: data?.stylePrompt ? String(data.stylePrompt).trim() : undefined,
    taggedText: data?.taggedText ? String(data.taggedText).trim() : outText,
    suggestedVoice: data?.suggestedVoice ? String(data.suggestedVoice).trim() : undefined,
  };
}

export const requestStudioTextAssist = runStudioTextAssist;

/**
 * Calls `POST /studio/ocr` to extract Arabic/English/French text from an uploaded image.
 */
export async function runStudioOcrExtract(
  req: StudioOcrRequest,
): Promise<StudioOcrResponse> {
  const cleanBase64 = String(req.imageBase64 || '')
    .replace(/^data:[^;]+;base64,/, '')
    .trim();
  if (!cleanBase64) {
    throw new Error('يرجى اختيار صورة واضحة لاستخراج النص منها.');
  }

  const mode: StudioOcrMode = req.mode || 'clean_text';
  const res = await fetch(`${WORKER_STUDIO_BASE}/studio/ocr`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      imageBase64: cleanBase64,
      mimeType: req.mimeType || 'image/jpeg',
      mode,
    }),
    signal: req.signal,
  });

  if (!res.ok) {
    if (res.status === 429) {
      throw new Error('الخدمة مشغولة حالياً بسبب ضغط الطلبات، يرجى المحاولة بعد لحظات.');
    }
    if (res.status === 413) {
      throw new Error('حجم الصورة كبير جداً، يرجى اختيار صورة أصغر.');
    }
    throw new Error('تعذر استخراج النص من الصورة حالياً، يرجى التأكد من وضوح النص والمحاولة مجدداً.');
  }

  const data = (await res.json()) as { ok?: boolean; mode?: StudioOcrMode; text?: string };
  const extracted = String(data?.text || '').trim();
  if (!extracted) {
    throw new Error('لم يتم العثور على نص مقروء داخل هذه الصورة.');
  }

  return {
    ok: true,
    mode: data?.mode || mode,
    text: extracted,
  };
}

/**
 * Downscales and compresses an uploaded image File in-browser to max 1600px JPEG
 * before sending it to `POST /studio/ocr`.
 */
export async function compressImageFileForOcr(
  file: File,
  maxDim = 1600,
): Promise<{ base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        let w = img.naturalWidth || img.width || 1024;
        let h = img.naturalHeight || img.height || 1024;
        if (w > maxDim || h > maxDim) {
          const scale = maxDim / Math.max(w, h);
          w = Math.max(64, Math.round(w * scale));
          h = Math.max(64, Math.round(h * scale));
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(url);
          reject(new Error('CANVAS_UNAVAILABLE'));
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
        URL.revokeObjectURL(url);
        resolve({
          base64: dataUrl.replace(/^data:[^;]+;base64,/, ''),
          mimeType: 'image/jpeg',
        });
      } catch (err) {
        URL.revokeObjectURL(url);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('تعذر قراءة ملف الصورة المختار.'));
    };
    img.src = url;
  });
}
