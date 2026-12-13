/**
 * 100% Client-Side PDF Studio Engine.
 * Strictly lazy-loads `pdf-lib` and `jszip` via dynamic import() so initial bundle stays lean.
 */

export interface PdfInspectionInfo {
  pageCount: number;
  title: string;
  author: string;
  subject: string;
  creator: string;
  producer: string;
  byteLength: number;
}

export interface PdfOutputArtifact {
  bytes: Uint8Array;
  fileName: string;
  mimeType: string;
  pageCount: number;
  inputBytes: number;
  outputBytes: number;
}

/**
 * Parses 1-indexed page ranges like "1-3, 5, 7-9" into sorted, deduplicated 0-indexed page indices.
 */
export function parsePageRanges(spec: string, totalPages: number): number[] {
  if (totalPages <= 0) return [];
  const trimmed = spec.trim();
  if (!trimmed || trimmed.toLowerCase() === 'all') {
    return Array.from({ length: totalPages }, (_, i) => i);
  }

  const indices = new Set<number>();
  const tokens = trimmed.split(/[,;\s]+/).filter(Boolean);

  for (const token of tokens) {
    const rangeMatch = token.match(/^(\d+)\s*-\s*(\d+)$/);
    if (rangeMatch) {
      const start = Math.max(1, Math.min(totalPages, Number(rangeMatch[1])));
      const end = Math.max(1, Math.min(totalPages, Number(rangeMatch[2])));
      const lo = Math.min(start, end);
      const hi = Math.max(start, end);
      for (let p = lo; p <= hi; p += 1) {
        indices.add(p - 1);
      }
      continue;
    }

    const single = Number(token);
    if (Number.isInteger(single) && single >= 1 && single <= totalPages) {
      indices.add(single - 1);
    }
  }

  return Array.from(indices).sort((a, b) => a - b);
}

export async function inspectPdfBytes(bytes: Uint8Array): Promise<PdfInspectionInfo> {
  const { PDFDocument } = await import('pdf-lib');
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  return {
    pageCount: doc.getPageCount(),
    title: doc.getTitle() ?? '',
    author: doc.getAuthor() ?? '',
    subject: doc.getSubject() ?? '',
    creator: doc.getCreator() ?? '',
    producer: doc.getProducer() ?? '',
    byteLength: bytes.byteLength,
  };
}

export async function mergePdfFiles(
  inputs: Array<{ name: string; bytes: Uint8Array }>,
  onProgress?: (percent: number) => void
): Promise<PdfOutputArtifact> {
  if (inputs.length === 0) {
    throw new Error('Add at least one PDF file to merge.');
  }
  const { PDFDocument } = await import('pdf-lib');
  const merged = await PDFDocument.create();
  let totalInputBytes = 0;

  for (let i = 0; i < inputs.length; i += 1) {
    const item = inputs[i];
    totalInputBytes += item.bytes.byteLength;
    const src = await PDFDocument.load(item.bytes, { ignoreEncryption: true });
    const copied = await merged.copyPages(src, src.getPageIndices());
    for (const page of copied) {
      merged.addPage(page);
    }
    onProgress?.(Math.round(((i + 1) / inputs.length) * 90));
  }

  const outBytes = await merged.save();
  onProgress?.(100);
  return {
    bytes: outBytes,
    fileName: 'merged-document.pdf',
    mimeType: 'application/pdf',
    pageCount: merged.getPageCount(),
    inputBytes: totalInputBytes,
    outputBytes: outBytes.byteLength,
  };
}

export async function extractOrSplitPdf(
  input: { name: string; bytes: Uint8Array },
  options: { pageRange: string; splitEachPageToZip?: boolean },
  onProgress?: (percent: number) => void
): Promise<PdfOutputArtifact> {
  const { PDFDocument } = await import('pdf-lib');
  const src = await PDFDocument.load(input.bytes, { ignoreEncryption: true });
  const indices = parsePageRanges(options.pageRange, src.getPageCount());
  if (indices.length === 0) {
    throw new Error(`No valid pages matched "${options.pageRange}" (document has ${src.getPageCount()} pages).`);
  }

  const baseName = input.name.replace(/\.pdf$/i, '') || 'document';

  if (options.splitEachPageToZip) {
    const JSZip = (await import('jszip')).default;
    const zip = new JSZip();

    for (let i = 0; i < indices.length; i += 1) {
      const pageIndex = indices[i];
      const single = await PDFDocument.create();
      const [copied] = await single.copyPages(src, [pageIndex]);
      single.addPage(copied);
      const pageBytes = await single.save();
      zip.file(`${baseName}-page-${String(pageIndex + 1).padStart(3, '0')}.pdf`, pageBytes);
      onProgress?.(Math.round(((i + 1) / indices.length) * 85));
    }

    const zipBytes = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
    onProgress?.(100);
    return {
      bytes: zipBytes,
      fileName: `${baseName}-split-pages.zip`,
      mimeType: 'application/zip',
      pageCount: indices.length,
      inputBytes: input.bytes.byteLength,
      outputBytes: zipBytes.byteLength,
    };
  }

  const outDoc = await PDFDocument.create();
  const copied = await outDoc.copyPages(src, indices);
  for (const page of copied) {
    outDoc.addPage(page);
  }
  onProgress?.(85);
  const outBytes = await outDoc.save();
  onProgress?.(100);

  return {
    bytes: outBytes,
    fileName: `${baseName}-extracted.pdf`,
    mimeType: 'application/pdf',
    pageCount: outDoc.getPageCount(),
    inputBytes: input.bytes.byteLength,
    outputBytes: outBytes.byteLength,
  };
}

export async function rotatePdfPages(
  input: { name: string; bytes: Uint8Array },
  options: { degrees: 90 | 180 | 270; pageRange?: string },
  onProgress?: (percent: number) => void
): Promise<PdfOutputArtifact> {
  const { PDFDocument, degrees } = await import('pdf-lib');
  const doc = await PDFDocument.load(input.bytes, { ignoreEncryption: true });
  const pages = doc.getPages();
  const indices = parsePageRanges(options.pageRange ?? 'all', pages.length);

  for (let i = 0; i < indices.length; i += 1) {
    const page = pages[indices[i]];
    const current = page.getRotation().angle;
    page.setRotation(degrees((current + options.degrees) % 360));
    onProgress?.(Math.round(((i + 1) / Math.max(1, indices.length)) * 85));
  }

  const outBytes = await doc.save();
  onProgress?.(100);
  const baseName = input.name.replace(/\.pdf$/i, '') || 'document';

  return {
    bytes: outBytes,
    fileName: `${baseName}-rotated-${options.degrees}.pdf`,
    mimeType: 'application/pdf',
    pageCount: doc.getPageCount(),
    inputBytes: input.bytes.byteLength,
    outputBytes: outBytes.byteLength,
  };
}

export async function watermarkPdf(
  input: { name: string; bytes: Uint8Array },
  options: { text: string; opacity?: number; fontSize?: number; pageRange?: string },
  onProgress?: (percent: number) => void
): Promise<PdfOutputArtifact> {
  const label = options.text.trim();
  if (!label) {
    throw new Error('Enter watermark text before applying.');
  }
  const { PDFDocument, StandardFonts, degrees, rgb } = await import('pdf-lib');
  const doc = await PDFDocument.load(input.bytes, { ignoreEncryption: true });
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const pages = doc.getPages();
  const indices = parsePageRanges(options.pageRange ?? 'all', pages.length);
  const opacity = Math.max(0.05, Math.min(0.85, options.opacity ?? 0.25));
  const fontSize = Math.max(12, Math.min(96, options.fontSize ?? 44));

  for (let i = 0; i < indices.length; i += 1) {
    const page = pages[indices[i]];
    const { width, height } = page.getSize();
    const textWidth = font.widthOfTextAtSize(label, fontSize);
    page.drawText(label, {
      x: Math.max(24, (width - textWidth * 0.7) / 2),
      y: height / 2,
      size: fontSize,
      font,
      color: rgb(0.71, 0.21, 0.03),
      opacity,
      rotate: degrees(35),
    });
    onProgress?.(Math.round(((i + 1) / Math.max(1, indices.length)) * 85));
  }

  const outBytes = await doc.save();
  onProgress?.(100);
  const baseName = input.name.replace(/\.pdf$/i, '') || 'document';

  return {
    bytes: outBytes,
    fileName: `${baseName}-watermarked.pdf`,
    mimeType: 'application/pdf',
    pageCount: doc.getPageCount(),
    inputBytes: input.bytes.byteLength,
    outputBytes: outBytes.byteLength,
  };
}

export async function updateOrStripPdfMetadata(
  input: { name: string; bytes: Uint8Array },
  options: {
    stripAll?: boolean;
    title?: string;
    author?: string;
    subject?: string;
    keywords?: string[];
  },
  onProgress?: (percent: number) => void
): Promise<PdfOutputArtifact> {
  const { PDFDocument } = await import('pdf-lib');
  const doc = await PDFDocument.load(input.bytes, { ignoreEncryption: true });
  onProgress?.(40);

  if (options.stripAll) {
    doc.setTitle('');
    doc.setAuthor('');
    doc.setSubject('');
    doc.setKeywords([]);
    doc.setCreator('');
    doc.setProducer('');
  } else {
    if (options.title !== undefined) doc.setTitle(options.title);
    if (options.author !== undefined) doc.setAuthor(options.author);
    if (options.subject !== undefined) doc.setSubject(options.subject);
    if (options.keywords !== undefined) doc.setKeywords(options.keywords);
  }

  const outBytes = await doc.save();
  onProgress?.(100);
  const baseName = input.name.replace(/\.pdf$/i, '') || 'document';

  return {
    bytes: outBytes,
    fileName: `${baseName}-${options.stripAll ? 'clean-meta' : 'updated-meta'}.pdf`,
    mimeType: 'application/pdf',
    pageCount: doc.getPageCount(),
    inputBytes: input.bytes.byteLength,
    outputBytes: outBytes.byteLength,
  };
}

export async function imagesToPdf(
  images: Array<{ name: string; bytes: Uint8Array; mimeType: string }>,
  options: { pageSize?: 'auto' | 'a4' | 'letter'; margin?: number } = {},
  onProgress?: (percent: number) => void
): Promise<PdfOutputArtifact> {
  if (images.length === 0) {
    throw new Error('Add at least one PNG or JPEG image to build a PDF.');
  }
  const { PDFDocument, PageSizes } = await import('pdf-lib');
  const doc = await PDFDocument.create();
  const pageSize = options.pageSize ?? 'auto';
  const margin = Math.max(0, Math.min(72, options.margin ?? 24));
  let totalInputBytes = 0;

  for (let i = 0; i < images.length; i += 1) {
    const img = images[i];
    totalInputBytes += img.bytes.byteLength;
    const lowerMime = img.mimeType.toLowerCase();
    const isPng = lowerMime.includes('png') || /\.png$/i.test(img.name);
    const embedded = isPng ? await doc.embedPng(img.bytes) : await doc.embedJpg(img.bytes);

    if (pageSize === 'auto') {
      const page = doc.addPage([embedded.width, embedded.height]);
      page.drawImage(embedded, {
        x: 0,
        y: 0,
        width: embedded.width,
        height: embedded.height,
      });
    } else {
      const dims = pageSize === 'letter' ? PageSizes.Letter : PageSizes.A4;
      const page = doc.addPage(dims);
      const maxW = dims[0] - margin * 2;
      const maxH = dims[1] - margin * 2;
      const scale = Math.min(maxW / embedded.width, maxH / embedded.height, 1);
      const drawW = embedded.width * scale;
      const drawH = embedded.height * scale;
      page.drawImage(embedded, {
        x: (dims[0] - drawW) / 2,
        y: (dims[1] - drawH) / 2,
        width: drawW,
        height: drawH,
      });
    }

    onProgress?.(Math.round(((i + 1) / images.length) * 90));
  }

  const outBytes = await doc.save();
  onProgress?.(100);

  return {
    bytes: outBytes,
    fileName: 'images-packed.pdf',
    mimeType: 'application/pdf',
    pageCount: doc.getPageCount(),
    inputBytes: totalInputBytes,
    outputBytes: outBytes.byteLength,
  };
}
