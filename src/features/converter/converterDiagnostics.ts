/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Proactive device/storage diagnostics, workload advisories, Screen Wake Lock
 * helper, FFmpeg stderr classifier, and human-friendly Arabic error translator.
 */

import {
  AudioConversionOptions,
  ConverterCategory,
  ConverterQueueItem,
  VideoConversionOptions,
  formatBytesCompact,
  isExoticImageExtension,
  isOfficeExtension,
  parseTimecodeToSec,
} from './converter.types';

export type DiagnosticSeverity = 'info' | 'warning' | 'critical';

export interface PreflightAdvisory {
  id: string;
  severity: DiagnosticSeverity;
  titleAr: string;
  detailAr: string;
}

export interface StorageQuotaCheck {
  supported: boolean;
  quotaBytes: number | null;
  usageBytes: number | null;
  availableBytes: number | null;
  estimatedRequiredBytes: number;
  lowSpace: boolean;
  messageAr?: string;
}

export interface PreflightReport {
  advisories: PreflightAdvisory[];
  deviceMemoryGb: number | null;
  storage: StorageQuotaCheck;
  shouldRecommendCloud: boolean;
  cloudReasonsAr: string[];
  estimatedTotalOutputBytes: number;
}

export type FfmpegStderrDiagnosis =
  | 'NO_AUDIO_STREAM'
  | 'OOM_ERROR'
  | 'REMUX_INCOMPATIBLE'
  | 'PIXEL_FORMAT_OR_CODEC_ERROR'
  | 'AUDIO_SAMPLE_RATE_OR_CODEC_ERROR'
  | 'CORRUPT_TIMESTAMPS'
  | 'UNKNOWN';

export interface TranslatedConverterError {
  titleAr: string;
  hintAr: string;
  canSafeRetry: boolean;
  recommendCloud: boolean;
  code: string;
}

export function estimateOutputBytes(
  item: Pick<ConverterQueueItem, 'sizeBytes' | 'durationSec' | 'category'>,
  targetExt: string,
  videoOpts?: VideoConversionOptions,
  audioOpts?: AudioConversionOptions,
): number {
  const baseSize = Math.max(1024, item.sizeBytes || 0);
  const ext = targetExt.toLowerCase();

  if (item.category === 'video') {
    const startSec = parseTimecodeToSec(videoOpts?.trimStartSec) ?? 0;
    const endSec = parseTimecodeToSec(videoOpts?.trimEndSec);
    const fullDur = item.durationSec && item.durationSec > 0 ? item.durationSec : 30;
    const effDur =
      endSec !== null && endSec > startSec
        ? Math.max(1, endSec - startSec)
        : Math.max(1, fullDur - startSec);
    const ratio = fullDur > 0 ? Math.min(1.5, effDur / fullDur) : 1;

    if (ext === 'wav' || ext === 'aiff') {
      return Math.round(effDur * 176_400);
    }
    if (ext === 'flac') {
      return Math.round(effDur * 95_000);
    }
    if (['mp3', 'm4a', 'aac', 'ogg', 'opus', 'm4r'].includes(ext)) {
      return Math.round(effDur * 20_000);
    }
    if (ext === 'mp4_whatsapp' || ext === '3gp') {
      return Math.round(Math.min(baseSize * ratio * 0.55, 16 * 1024 * 1024));
    }
    if (ext === 'gif') {
      return Math.round(effDur * 420_000);
    }
    if (ext === 'webp_anim') {
      return Math.round(effDur * 180_000);
    }
    if (videoOpts?.quality === 'tiny') return Math.round(baseSize * ratio * 0.35);
    if (videoOpts?.quality === 'compact') return Math.round(baseSize * ratio * 0.6);
    if (videoOpts?.quality === 'high' || videoOpts?.quality === 'lossless_near') {
      return Math.round(baseSize * ratio * 1.25);
    }
    return Math.round(baseSize * ratio * 0.95);
  }

  if (item.category === 'audio') {
    const dur = item.durationSec && item.durationSec > 0 ? item.durationSec : 180;
    if (ext === 'wav_24') return Math.round(dur * 288_000);
    if (ext === 'wav' || ext === 'aiff') return Math.round(dur * 176_400);
    if (ext === 'flac') return Math.round(dur * 105_000);
    const kbps = audioOpts?.bitrateKbps || 192;
    return Math.round((dur * kbps * 1000) / 8);
  }

  if (item.category === 'image') {
    if (ext === 'bmp' || ext === 'tiff') return Math.round(baseSize * 4);
    if (ext === 'png') return Math.round(baseSize * 1.4);
    if (ext === 'webp' || ext === 'avif') return Math.round(baseSize * 0.55);
    return Math.round(baseSize * 0.85);
  }

  return Math.round(baseSize * 1.2);
}

export async function checkDeviceStorageQuota(
  estimatedRequiredBytes: number,
): Promise<StorageQuotaCheck> {
  const safeReq = Math.max(0, Math.round(estimatedRequiredBytes));
  try {
    if (
      typeof navigator !== 'undefined' &&
      navigator.storage &&
      typeof navigator.storage.estimate === 'function'
    ) {
      const est = await navigator.storage.estimate();
      const quota = typeof est.quota === 'number' ? est.quota : null;
      const usage = typeof est.usage === 'number' ? est.usage : null;
      const available =
        quota !== null && usage !== null ? Math.max(0, quota - usage) : null;
      const bufferRequired = Math.round(safeReq * 1.6);
      const lowSpace = available !== null && bufferRequired > 0 && available < bufferRequired;
      return {
        supported: true,
        quotaBytes: quota,
        usageBytes: usage,
        availableBytes: available,
        estimatedRequiredBytes: safeReq,
        lowSpace,
        messageAr: lowSpace
          ? `المساحة المتاحة في المتصفح (${formatBytesCompact(available!)}) قد لا تكفي للمخرجات المتوقعة (${formatBytesCompact(safeReq)}).`
          : undefined,
      };
    }
  } catch {
    // Storage API unavailable or denied
  }
  return {
    supported: false,
    quotaBytes: null,
    usageBytes: null,
    availableBytes: null,
    estimatedRequiredBytes: safeReq,
    lowSpace: false,
  };
}

export async function buildPreflightAdvisories(
  items: ConverterQueueItem[],
  activeCategory: ConverterCategory,
  videoOpts: VideoConversionOptions,
  audioOpts: AudioConversionOptions,
): Promise<PreflightReport> {
  const advisories: PreflightAdvisory[] = [];
  const cloudReasonsAr: string[] = [];

  const navWithMem =
    typeof navigator !== 'undefined'
      ? (navigator as Navigator & { deviceMemory?: number })
      : null;
  const deviceMemoryGb =
    navWithMem && typeof navWithMem.deviceMemory === 'number'
      ? navWithMem.deviceMemory
      : null;

  const targetExt =
    activeCategory === 'video'
      ? videoOpts.target
      : activeCategory === 'audio'
        ? audioOpts.target
        : 'out';

  let estimatedTotalOutputBytes = 0;
  let totalInputBytes = 0;
  let maxSingleBytes = 0;
  let maxDurationSec = 0;
  let maxHeight = 0;
  let hasHeavyContainer = false;
  let hasOfficeDoc = false;
  let hasExoticImage = false;

  for (const item of items) {
    totalInputBytes += item.sizeBytes;
    if (item.sizeBytes > maxSingleBytes) maxSingleBytes = item.sizeBytes;
    if (item.durationSec && item.durationSec > maxDurationSec) maxDurationSec = item.durationSec;
    if (item.height && item.height > maxHeight) maxHeight = item.height;
    if (['mkv', 'mov', 'mts', 'm2ts', 'ts', 'wmv'].includes(item.ext)) hasHeavyContainer = true;
    if (isOfficeExtension(item.ext)) hasOfficeDoc = true;
    if (isExoticImageExtension(item.ext)) hasExoticImage = true;
    estimatedTotalOutputBytes += estimateOutputBytes(item, targetExt, videoOpts, audioOpts);
  }

  const storage = await checkDeviceStorageQuota(estimatedTotalOutputBytes);

  if (storage.lowSpace && storage.messageAr) {
    advisories.push({
      id: 'low-storage',
      severity: 'critical',
      titleAr: 'تحذير: مساحة التخزين المؤقت منخفضة',
      detailAr: `${storage.messageAr} يُنصح بتفريغ مساحة أو استخدام المحرك السحابي.`,
    });
    cloudReasonsAr.push('مساحة المتصفح المؤقتة محدودة');
  }

  const maxMb = maxSingleBytes / (1024 * 1024);

  if (activeCategory === 'video' && maxMb >= 80) {
    cloudReasonsAr.push(`حجم الفيديو كبير (${formatBytesCompact(maxSingleBytes)})`);
  }
  if (activeCategory === 'video' && maxHeight >= 1080) {
    cloudReasonsAr.push(`دقة الفيديو عالية (${maxHeight}p)`);
  }
  if (activeCategory === 'video' && maxDurationSec >= 300) {
    cloudReasonsAr.push(`مدة الفيديو طويلة (${Math.round(maxDurationSec / 60)} دقيقة)`);
  }
  if (
    activeCategory === 'video' &&
    (videoOpts.target === 'webm_vp9' || videoOpts.target === 'webp_anim' || hasHeavyContainer) &&
    maxMb >= 25
  ) {
    cloudReasonsAr.push('صيغة ترميز ثقيلة على المتصفح');
  }
  if (hasOfficeDoc) {
    cloudReasonsAr.push('ملف مستند مكتبي يتطلب تحويلاً سحابياً دقيقاً إلى PDF');
  }
  if (hasExoticImage) {
    cloudReasonsAr.push('صيغة صورة احترافية (HEIC / PSD / TIFF)');
  }

  if (activeCategory === 'video' && maxMb >= 100) {
    const lowRam = deviceMemoryGb !== null && deviceMemoryGb <= 4;
    advisories.push({
      id: 'large-video-memory',
      severity: lowRam || maxMb >= 300 ? 'warning' : 'info',
      titleAr: lowRam
        ? 'ذاكرة الجهاز محدودة لملفات الفيديو الكبيرة'
        : 'تم تفعيل القراءة المباشرة بدون نسخ للذاكرة (WORKERFS)',
      detailAr: lowRam
        ? `حجم الملف ${formatBytesCompact(maxSingleBytes)} وذاكرة الجهاز المقدّرة ${deviceMemoryGb} GB. للتحويل السريع والمستقر يُفضّل تفعيل «المعالجة السحابية» أو تقليل الدقة إلى 720p.`
        : `سيُقرأ الملف (${formatBytesCompact(maxSingleBytes)}) مباشرة دون استهلاك مفرط للرام. للسرعة القصوى يمكنك التحويل عبر السحابة.`,
    });
  }

  if (
    activeCategory === 'video' &&
    (videoOpts.target === 'webm_vp9' ||
      (maxDurationSec >= 300 && videoOpts.reencodeMode !== 'fast_remux'))
  ) {
    advisories.push({
      id: 'heavy-encode',
      severity: 'info',
      titleAr: 'مهمة ترميز عالية الجهد',
      detailAr:
        'إعادة الترميز الكاملة داخل المتصفح تعمل بنواة واحدة لحماية الاستقرار وقد تستغرق وقتاً أطول. يمكنك تبديل الوضع إلى «المعالجة السحابية» لسرعة مضاعفة.',
    });
  }

  if (totalInputBytes > 500 * 1024 * 1024 && items.length > 1) {
    advisories.push({
      id: 'zip-size-guard',
      severity: 'warning',
      titleAr: 'تنبيه حجم الأرشيف المجمّع (> 500 MB)',
      detailAr:
        'تجميع ملفات تتجاوز 500 MB في ملف ZIP واحد قد يضغط على ذاكرة المتصفح؛ يُنصح بتنزيل كل ملف على حدة بعد اكتماله.',
    });
  }

  return {
    advisories,
    deviceMemoryGb,
    storage,
    shouldRecommendCloud: cloudReasonsAr.length > 0,
    cloudReasonsAr,
    estimatedTotalOutputBytes,
  };
}

export interface WakeLockHandle {
  active: boolean;
  release: () => Promise<void>;
}

export async function requestScreenWakeLock(): Promise<WakeLockHandle> {
  try {
    const nav = navigator as Navigator & {
      wakeLock?: {
        request: (type: 'screen') => Promise<{ release: () => Promise<void> }>;
      };
    };
    if (typeof navigator !== 'undefined' && nav.wakeLock?.request) {
      const sentinel = await nav.wakeLock.request('screen');
      return {
        active: true,
        release: async () => {
          try {
            await sentinel.release();
          } catch {
            // ignore already-released wake lock
          }
        },
      };
    }
  } catch {
    // Wake Lock unsupported or denied by browser power policy
  }
  return {
    active: false,
    release: async () => {},
  };
}

/**
 * Classifies FFmpeg stderr lines into an actionable self-healing diagnosis.
 */
export function diagnoseFfmpegStderr(stderrText: string): FfmpegStderrDiagnosis {
  const s = (stderrText || '').toLowerCase();
  if (
    /out of memory|cannot enlarge memory|wasm.*memory|abort(?:ed)?\(.*(?:oom|mem)|memory access out of bounds|rangeerror.*array buffer|\boom\b/i.test(
      s,
    )
  ) {
    return 'OOM_ERROR';
  }
  if (
    /output file does not contain any stream|stream map '0:a|matches no streams|does not contain any audio/i.test(
      s,
    )
  ) {
    return 'NO_AUDIO_STREAM';
  }
  if (
    /could not find tag for codec|track .* codec .* not currently supported in container|malformed aac bitstream|cannot mux|invalid data found when processing input.*copy/i.test(
      s,
    )
  ) {
    return 'REMUX_INCOMPATIBLE';
  }
  if (
    /specified sample rate .* is not supported|sample rate .* not supported by libopus|invalid sample rate|channel layout .* not supported|encoder .* not found|unknown encoder/i.test(
      s,
    )
  ) {
    return 'AUDIO_SAMPLE_RATE_OR_CODEC_ERROR';
  }
  if (
    /height not divisible by 2|width not divisible by 2|padded dimensions cannot be smaller|incompatible pixel format|10-bit|yuv420p10|deprecated pixel format|cannot initialize .* filter/i.test(
      s,
    )
  ) {
    return 'PIXEL_FORMAT_OR_CODEC_ERROR';
  }
  if (
    /non-monotonous dts|invalid dropping st|too many packets buffered for output stream|dts .* out of order|timestamps are unset/i.test(
      s,
    )
  ) {
    return 'CORRUPT_TIMESTAMPS';
  }
  return 'UNKNOWN';
}

/**
 * Translates raw technical errors into clear, human-friendly Arabic guidance.
 */
export function translateConverterErrorAr(rawErr: unknown): TranslatedConverterError {
  const msg = rawErr instanceof Error ? rawErr.message : String(rawErr || '');
  const lower = msg.toLowerCase();

  if (/quotaexceedederror|not enough space|disk full|storage/i.test(lower)) {
    return {
      titleAr: 'لا توجد مساحة تخزين كافية في المتصفح لإكمال التحويل.',
      hintAr: 'أغلق التبويبات الثقيلة أو فرّغ مساحة القرص، أو جرّب التحويل السحابي.',
      canSafeRetry: false,
      recommendCloud: true,
      code: 'QUOTA_EXCEEDED',
    };
  }

  const diag = diagnoseFfmpegStderr(msg);

  if (diag === 'OOM_ERROR') {
    return {
      titleAr: 'نفدت ذاكرة المتصفح أثناء معالجة هذا الملف الكبير.',
      hintAr: 'جرّب «إعادة المحاولة بالوضع الآمن» (720p خفيف) أو فعّل «المعالجة السحابية».',
      canSafeRetry: true,
      recommendCloud: true,
      code: 'OOM_ERROR',
    };
  }

  if (/تم إلغاء|cancelled|canceled|aborterror|user aborted|operation was aborted/i.test(msg)) {
    return {
      titleAr: 'تم إلغاء التحويل بناءً على طلبك.',
      hintAr: 'يمكنك إعادة تشغيل التحويل في أي وقت.',
      canSafeRetry: false,
      recommendCloud: false,
      code: 'CANCELLED',
    };
  }

  if (/timeout|مهلة|timed out|failed to fetch|networkerror|load failed|فشل تحميل محرك/i.test(lower)) {
    return {
      titleAr: 'تعذر تحميل محرك التحويل المحلي بسبب ضعف الاتصال أو حظر الشبكة.',
      hintAr: 'تحقق من اتصال الإنترنت ثم أعد المحاولة، أو استخدم «المعالجة السحابية».',
      canSafeRetry: true,
      recommendCloud: true,
      code: 'ENGINE_LOAD_FAILED',
    };
  }

  if (diag === 'NO_AUDIO_STREAM') {
    return {
      titleAr: 'هذا الملف لا يحتوي على مسار صوتي قابل للاستخراج.',
      hintAr: 'جرّب اختيار صيغة فيديو مع تفعيل خيار «كتم الصوت».',
      canSafeRetry: true,
      recommendCloud: false,
      code: 'NO_AUDIO_STREAM',
    };
  }

  if (diag === 'AUDIO_SAMPLE_RATE_OR_CODEC_ERROR') {
    return {
      titleAr: 'تردد الصوت أو الترميز غير متوافق مع الحاوية المختارة.',
      hintAr: 'جرّب تردد 48000 Hz أو استخدم «إعادة المحاولة بالوضع الآمن».',
      canSafeRetry: true,
      recommendCloud: false,
      code: 'AUDIO_CODEC_ERROR',
    };
  }

  if (diag === 'PIXEL_FORMAT_OR_CODEC_ERROR') {
    return {
      titleAr: 'أبعاد الفيديو أو عمق الألوان (مثل HDR 10-bit) تطلب تحويلًا متوافقاً.',
      hintAr: 'اضغط «إعادة المحاولة بالوضع الآمن» لتحويله تلقائياً إلى 8-bit yuv420p بأبعاد زوجية.',
      canSafeRetry: true,
      recommendCloud: true,
      code: 'PIXEL_FORMAT_ERROR',
    };
  }

  if (diag === 'CORRUPT_TIMESTAMPS') {
    return {
      titleAr: 'توقيتات الإطارات في الملف الأصلي غير منتظمة (VFR / DTS).',
      hintAr: 'اضغط «إعادة المحاولة بالوضع الآمن» لإعادة توليد التوقيتات وتثبيت معدل الإطارات.',
      canSafeRetry: true,
      recommendCloud: true,
      code: 'CORRUPT_TIMESTAMPS',
    };
  }

  if (/heic|heif|psd|office|docx|pptx|xlsx/i.test(lower)) {
    return {
      titleAr: 'هذه الصيغة تتطلب معالجة متقدمة غير مدعومة بالكامل داخل المتصفح.',
      hintAr: 'قم بالتبديل إلى «المعالجة السحابية» لتحويلها بدقة كاملة.',
      canSafeRetry: false,
      recommendCloud: true,
      code: 'UNSUPPORTED_LOCAL_FORMAT',
    };
  }

  return {
    titleAr: 'تعذر إكمال تحويل هذا الملف بالإعدادات الحالية.',
    hintAr: 'يمكنك تجربة «إعادة المحاولة بالوضع الآمن» أو التحويل عبر السحابة.',
    canSafeRetry: true,
    recommendCloud: true,
    code: 'CONVERSION_FAILED',
  };
}
