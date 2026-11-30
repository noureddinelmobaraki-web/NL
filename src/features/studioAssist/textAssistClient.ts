/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Stateless Studio Text-Assist & Document/Image OCR Client
 * (`POST /studio/text-assist` & `POST /studio/ocr`)
 * - Zero persistence: never saves user prompts, images, or texts on the server.
 * - Zero provider/model brand names exposed in UI messages.
 */

import { WORKER_STUDIO_BASE } from '../sub/audioChunker';

export type TextAssistAction =
  | 'diacritize'
  | 'auto_tags'
  | 'invent_style'
  | 'enhance_image_prompt'
  | 'translate_lyrics';

export type LyricsTranslateLang = 'ar' | 'en' | 'fr';

export type TextAssistQualityMode = 'fast' | 'deep';

export type StudioOcrMode = 'clean_text' | 'diacritized_ar' | 'markdown_tables';

export interface TextAssistRequest {
  action: TextAssistAction;
  text: string;
  targetLang?: LyricsTranslateLang;
  quality?: TextAssistQualityMode;
  signal?: AbortSignal;
}

export interface TextAssistResponse {
  ok: boolean;
  action: TextAssistAction;
  text: string;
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
  if (!cleanText) {
    throw new Error('يرجى إدخال النص أولاً قبل تشغيل الأداة الذكية.');
  }

  const res = await fetch(`${WORKER_STUDIO_BASE}/studio/text-assist`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      action: req.action,
      text: cleanText,
      ...(req.targetLang ? { targetLang: req.targetLang } : {}),
      ...(req.quality ? { quality: req.quality } : {}),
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

  const data = (await res.json()) as TextAssistResponse;
  const outText = String(data?.text || data?.taggedText || cleanText).trim();
  return {
    ok: true,
    action: req.action,
    text: outText,
    stylePrompt: data?.stylePrompt ? String(data.stylePrompt).trim() : undefined,
    taggedText: data?.taggedText ? String(data.taggedText).trim() : outText,
    suggestedVoice: data?.suggestedVoice ? String(data.suggestedVoice).trim() : undefined,
  };
}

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
