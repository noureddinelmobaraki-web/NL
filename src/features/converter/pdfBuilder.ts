/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Pure-TypeScript PDF 1.4 builder that wraps one or more JPEG page images
 * into a standards-compliant multi-page PDF Blob with valid xref byte offsets.
 */

export interface PdfPageJpegInput {
  widthPx: number;
  heightPx: number;
  pixelWidth: number;
  pixelHeight: number;
  jpegBytes: Uint8Array;
}

const ASCII = new TextEncoder();

function toPoints(px: number): number {
  const safe = Number.isFinite(px) && px > 0 ? px : 595;
  return Math.max(1, Math.round(safe * 0.75 * 100) / 100);
}

export function buildPdfFromPageJpegs(pages: readonly PdfPageJpegInput[]): Blob {
  const safePages = pages.length > 0 ? pages : [];
  const chunks: Uint8Array[] = [];
  let offset = 0;

  const pushBytes = (bytes: Uint8Array) => {
    chunks.push(bytes);
    offset += bytes.length;
  };
  const pushStr = (text: string) => {
    pushBytes(ASCII.encode(text));
  };

  pushStr('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');

  const offsets: number[] = [0]; // index 0 is free object 0
  const pageObjNums: number[] = [];

  // Object 1: Catalog, Object 2: Pages
  // Each page uses 3 objects: Page, Image XObject, Content Stream
  for (let i = 0; i < safePages.length; i++) {
    pageObjNums.push(3 + i * 3);
  }

  // Object 1: Catalog
  offsets[1] = offset;
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  // Object 2: Pages
  offsets[2] = offset;
  const kids = pageObjNums.map((n) => `${n} 0 R`).join(' ');
  pushStr(`2 0 obj\n<< /Type /Pages /Kids [${kids}] /Count ${safePages.length} >>\nendobj\n`);

  for (let i = 0; i < safePages.length; i++) {
    const page = safePages[i];
    const pageObj = 3 + i * 3;
    const imgObj = pageObj + 1;
    const contentObj = pageObj + 2;

    const widthPt = toPoints(page.widthPx);
    const heightPt = toPoints(page.heightPx);
    const imgW = Math.max(1, Math.round(page.pixelWidth || page.widthPx || 1));
    const imgH = Math.max(1, Math.round(page.pixelHeight || page.heightPx || 1));

    // Page object
    offsets[pageObj] = offset;
    pushStr(
      `${pageObj} 0 obj\n` +
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${widthPt} ${heightPt}] ` +
        `/Resources << /XObject << /Im0 ${imgObj} 0 R >> >> /Contents ${contentObj} 0 R >>\n` +
        `endobj\n`,
    );

    // Image XObject (DCTDecode JPEG stream)
    offsets[imgObj] = offset;
    pushStr(
      `${imgObj} 0 obj\n` +
        `<< /Type /XObject /Subtype /Image /Width ${imgW} /Height ${imgH} ` +
        `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.jpegBytes.length} >>\n` +
        `stream\n`,
    );
    pushBytes(page.jpegBytes);
    pushStr('\nendstream\nendobj\n');

    // Content stream drawing the JPEG across the full page
    const streamCmd = `q\n${widthPt} 0 0 ${heightPt} 0 0 cm\n/Im0 Do\nQ\n`;
    const streamBytes = ASCII.encode(streamCmd);
    offsets[contentObj] = offset;
    pushStr(
      `${contentObj} 0 obj\n<< /Length ${streamBytes.length} >>\nstream\n`,
    );
    pushBytes(streamBytes);
    pushStr('endstream\nendobj\n');
  }

  const totalObjects = 2 + safePages.length * 3;
  const xrefStart = offset;
  pushStr(`xref\n0 ${totalObjects + 1}\n`);
  pushStr('0000000000 65535 f \n');
  for (let objNum = 1; objNum <= totalObjects; objNum++) {
    const pos = String(offsets[objNum] ?? 0).padStart(10, '0');
    pushStr(`${pos} 00000 n \n`);
  }

  pushStr(
    `trailer\n<< /Size ${totalObjects + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`,
  );

  const blobParts: BlobPart[] = chunks.map((u8) => {
    const copy = new Uint8Array(u8.length);
    copy.set(u8);
    return copy.buffer;
  });
  return new Blob(blobParts, { type: 'application/pdf' });
}
