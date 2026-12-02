/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Strict client-side FFmpeg argument validator and placeholder resolver.
 * Mirrors worker-side security rules so untrusted or malformed FFmpeg args can
 * never escape the MEMFS sandbox inside FFmpeg.wasm.
 */

export const ALLOWED_FFMPEG_FLAGS = new Set<string>([
  '-y',
  '-n',
  '-ss',
  '-to',
  '-t',
  '-i',
  '-vf',
  '-af',
  '-filter:v',
  '-filter:a',
  '-filter_complex',
  '-map',
  '-c',
  '-c:v',
  '-vcodec',
  '-c:a',
  '-acodec',
  '-b:v',
  '-b:a',
  '-ar',
  '-ac',
  '-r',
  '-crf',
  '-preset',
  '-threads',
  '-deadline',
  '-cpu-used',
  '-pix_fmt',
  '-profile:v',
  '-level',
  '-an',
  '-vn',
  '-sn',
  '-dn',
  '-map_metadata',
  '-movflags',
  '-compression_level',
  '-q:v',
  '-q:a',
  '-loop',
  '-f',
  '-tune',
  '-shortest',
  '-frames:v',
  '-vsync',
  '-fps_mode',
  '-fs',
  '-maxrate',
  '-bufsize',
  '-aspect',
  '-s',
]);

const FILTER_GRAPH_FLAGS = new Set(['-vf', '-af', '-filter:v', '-filter:a', '-filter_complex']);

const UNSAFE_GENERAL_TOKEN_RE =
  /(?:\.\.|https?:\/\/|ftp:\/\/|file:|pipe:|concat:|data:|;|&&|\|\||`|\$\(|\$\{|>|<|\r|\n|\0|(?:^|[^a-zA-Z])(?:a?movie|sendcmd|zmq)\s*=)/i;

const UNSAFE_FILTER_COMPLEX_RE =
  /(?:\.\.|https?:\/\/|ftp:\/\/|file:|pipe:|concat:|data:|&&|\|\||`|\$\(|\$\{|>|<|\r|\n|\0|(?:^|[^a-zA-Z])(?:a?movie|sendcmd|zmq)\s*=)/i;

const SAFE_FILTER_EXPR_RE = /^[a-zA-Z0-9_\s.,:;=\[\]\(\)\+\-\*\/'%]+$/;

/**
 * Validates raw FFmpeg argument tokens returned by AI or generated internally.
 * Throws a clear error if any token attempts protocol access, path traversal,
 * shell injection, disallowed flags, or omits `{{INPUT}}` / `{{OUTPUT}}`.
 */
export function sanitizeFfmpegArgs(rawArgs: unknown): string[] {
  if (!Array.isArray(rawArgs) || rawArgs.length < 3 || rawArgs.length > 44) {
    throw new Error('عدد معاملات أوامر المعالجة غير صالح.');
  }

  const sanitized: string[] = [];
  let hasInput = false;
  let hasOutput = false;
  let inputPrecededByDashI = false;

  for (let i = 0; i < rawArgs.length; i++) {
    const token = String(rawArgs[i] ?? '').trim();
    const prevFlag = i > 0 ? String(rawArgs[i - 1] ?? '').trim() : '';
    const isFilterComplex = prevFlag === '-filter_complex';
    const isSimpleFilter = FILTER_GRAPH_FLAGS.has(prevFlag) && !isFilterComplex;

    if (!token || token.length > 320) {
      throw new Error('أحد معاملات المعالجة فارغ أو يتجاوز الحد المسموح.');
    }

    if (token !== '{{INPUT}}' && token !== '{{OUTPUT}}') {
      if (token.startsWith('/') || token.includes('\\')) {
        throw new Error('تم حظر معامل غير آمن في أوامر المعالجة.');
      }
      if (isFilterComplex) {
        if (UNSAFE_FILTER_COMPLEX_RE.test(token) || !SAFE_FILTER_EXPR_RE.test(token)) {
          throw new Error('تم حظر تعبير فلتر غير آمن في أوامر المعالجة.');
        }
      } else if (isSimpleFilter) {
        if (UNSAFE_GENERAL_TOKEN_RE.test(token) || !SAFE_FILTER_EXPR_RE.test(token)) {
          throw new Error('تم حظر تعبير فلتر غير آمن في أوامر المعالجة.');
        }
      } else if (UNSAFE_GENERAL_TOKEN_RE.test(token)) {
        throw new Error('تم حظر معامل غير آمن في أوامر المعالجة.');
      }
      if (token.startsWith('-') && !/^-\d/.test(token)) {
        if (!ALLOWED_FFMPEG_FLAGS.has(token)) {
          throw new Error(`المعامل ${token} غير مسموح به.`);
        }
      }
    }

    if (token === '{{INPUT}}') {
      hasInput = true;
      if (prevFlag === '-i') {
        inputPrecededByDashI = true;
      }
    }
    if (token === '{{OUTPUT}}') {
      hasOutput = true;
    }

    sanitized.push(token);
  }

  if (!hasInput || !hasOutput || !inputPrecededByDashI) {
    throw new Error('يجب أن تحتوي الأوامر على مدخل ومخرج صالحين.');
  }
  if (sanitized[sanitized.length - 1] !== '{{OUTPUT}}') {
    throw new Error('يجب أن ينتهي الأمر باسم ملف المخرج.');
  }

  return sanitized;
}

/**
 * Safely substitutes `{{INPUT}}` and `{{OUTPUT}}` placeholders with sandboxed
 * flat MEMFS filenames (stripping any directory separators).
 */
export function resolveFfmpegArgs(
  rawArgs: string[],
  inputMemfsName: string,
  outputMemfsName: string,
): string[] {
  const safeArgs = sanitizeFfmpegArgs(rawArgs);
  const safeIn = inputMemfsName.replace(/[^a-zA-Z0-9._-]/g, '_');
  const safeOut = outputMemfsName.replace(/[^a-zA-Z0-9._-]/g, '_');
  if (!safeIn || !safeOut) {
    throw new Error('اسم الملف المؤقت غير صالح.');
  }
  return safeArgs.map((tok) => {
    if (tok === '{{INPUT}}') return safeIn;
    if (tok === '{{OUTPUT}}') return safeOut;
    return tok;
  });
}

export function formatFfmpegPreview(args: string[], inputName = 'input', outputExt = 'out'): string {
  const safeIn = `input.${inputName.split('.').pop()?.replace(/[^a-zA-Z0-9]/g, '') || 'mp4'}`;
  const safeOut = `output.${outputExt.replace(/[^a-zA-Z0-9]/g, '') || 'out'}`;
  return `ffmpeg ${args
    .map((t) => {
      if (t === '{{INPUT}}') return safeIn;
      if (t === '{{OUTPUT}}') return safeOut;
      return /\s/.test(t) ? `"${t}"` : t;
    })
    .join(' ')}`;
}
