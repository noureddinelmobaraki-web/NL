const IMAGE_PASSTHROUGH_BYTES = 1.5 * 1024 * 1024;
const MAX_IMAGE_DIMENSION = 2048;

export async function compressRoomImage(file: File): Promise<File> {
  if (typeof document === 'undefined' || typeof URL === 'undefined') {
    return file;
  }
  const mime = (file.type || '').toLowerCase();
  if (
    !mime.startsWith('image/') ||
    mime === 'image/gif' ||
    mime === 'image/svg+xml'
  ) {
    return file;
  }

  const objectUrl = URL.createObjectURL(file);
  let canvas: HTMLCanvasElement | null = null;

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('image_decode_failed'));
      el.src = objectUrl;
    });

    const origW = img.naturalWidth || 0;
    const origH = img.naturalHeight || 0;
    const maxDim = Math.max(origW, origH);
    if (origW <= 0 || origH <= 0) {
      return file;
    }

    if (file.size <= IMAGE_PASSTHROUGH_BYTES && maxDim <= MAX_IMAGE_DIMENSION) {
      return file;
    }

    const scale = maxDim > MAX_IMAGE_DIMENSION ? MAX_IMAGE_DIMENSION / maxDim : 1;
    const targetW = Math.max(1, Math.round(origW * scale));
    const targetH = Math.max(1, Math.round(origH * scale));

    canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;

    ctx.drawImage(img, 0, 0, targetW, targetH);

    const preserveAlpha = mime === 'image/png' || mime === 'image/webp';
    const targetMime = preserveAlpha ? 'image/webp' : 'image/jpeg';
    const quality = preserveAlpha ? 0.86 : 0.84;

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas!.toBlob((b) => resolve(b), targetMime, quality),
    );
    if (!blob || blob.size === 0 || blob.size >= file.size) {
      return file;
    }

    const resolvedMime = blob.type || targetMime;
    const ext =
      resolvedMime === 'image/webp'
        ? 'webp'
        : resolvedMime === 'image/png'
          ? 'png'
          : 'jpg';
    const baseName = file.name ? file.name.replace(/\.[^.]+$/, '') : 'image';
    return new File([blob], `${baseName}.${ext}`, {
      type: resolvedMime,
      lastModified: file.lastModified || Date.now(),
    });
  } catch {
    return file;
  } finally {
    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
    URL.revokeObjectURL(objectUrl);
  }
}

export async function compressRoomVideo(file: File): Promise<File> {
  // Bypass 1x real-time MediaRecorder re-encoding; pass original video directly
  return file;
}

export async function compressRoomAudio(file: File): Promise<File> {
  // Bypass 1x real-time MediaRecorder re-encoding; pass original audio directly
  return file;
}
