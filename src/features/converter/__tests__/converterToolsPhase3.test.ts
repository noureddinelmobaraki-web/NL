import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import {
  extractOrSplitPdf,
  inspectPdfBytes,
  mergePdfFiles,
  parsePageRanges,
  rotatePdfPages,
  updateOrStripPdfMetadata,
  watermarkPdf,
} from '../tools/engines/pdfEngine';
import { getToolsForFileExtension } from '../tools/toolRegistry';

async function createSamplePdf(pageCount: number, title?: string): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  if (title) doc.setTitle(title);
  for (let i = 0; i < pageCount; i += 1) {
    doc.addPage([400, 600]);
  }
  return doc.save();
}

describe('Converter Phase 3 Client-Side PDF Studio & ZIP Routing', () => {
  it('parses complex 1-indexed page range expressions safely', () => {
    expect(parsePageRanges('1-3, 5, 5, 10', 6)).toEqual([0, 1, 2, 4]);
    expect(parsePageRanges('all', 3)).toEqual([0, 1, 2]);
    expect(parsePageRanges('3-1', 4)).toEqual([0, 1, 2]);
  });

  it('merges multiple PDFs and preserves total page count', async () => {
    const a = await createSamplePdf(2, 'First');
    const b = await createSamplePdf(3, 'Second');
    const merged = await mergePdfFiles([
      { name: 'a.pdf', bytes: a },
      { name: 'b.pdf', bytes: b },
    ]);
    expect(merged.pageCount).toBe(5);
    const inspected = await inspectPdfBytes(merged.bytes);
    expect(inspected.pageCount).toBe(5);
  });

  it('extracts a page range and splits individual pages into a ZIP archive', async () => {
    const sample = await createSamplePdf(4);
    const extracted = await extractOrSplitPdf(
      { name: 'deck.pdf', bytes: sample },
      { pageRange: '2-3' }
    );
    expect(extracted.pageCount).toBe(2);
    expect(extracted.mimeType).toBe('application/pdf');

    const splitZip = await extractOrSplitPdf(
      { name: 'deck.pdf', bytes: sample },
      { pageRange: '1, 4', splitEachPageToZip: true }
    );
    expect(splitZip.mimeType).toBe('application/zip');
    expect(splitZip.pageCount).toBe(2);
    expect(splitZip.outputBytes).toBeGreaterThan(100);
  });

  it('rotates PDF pages by 90 degrees clockwise', async () => {
    const sample = await createSamplePdf(2);
    const rotated = await rotatePdfPages(
      { name: 'manual.pdf', bytes: sample },
      { degrees: 90, pageRange: '1' }
    );
    const doc = await PDFDocument.load(rotated.bytes);
    expect(doc.getPage(0).getRotation().angle).toBe(90);
    expect(doc.getPage(1).getRotation().angle).toBe(0);
  });

  it('applies diagonal watermark and updates or strips PDF metadata', async () => {
    const sample = await createSamplePdf(2, 'Secret Spec');
    const stamped = await watermarkPdf(
      { name: 'spec.pdf', bytes: sample },
      { text: 'DRAFT', opacity: 0.3 }
    );
    expect(stamped.outputBytes).toBeGreaterThan(sample.byteLength);

    const stripped = await updateOrStripPdfMetadata(
      { name: 'spec.pdf', bytes: stamped.bytes },
      { stripAll: true }
    );
    const info = await inspectPdfBytes(stripped.bytes);
    expect(info.title).toBe('');
    expect(info.author).toBe('');
  });

  it('maps .pdf and .zip file extensions to PDF Studio and ZIP Archive', () => {
    expect(getToolsForFileExtension('report.pdf').some((t) => t.id === 'pdf-studio')).toBe(true);
    expect(getToolsForFileExtension('bundle.zip').some((t) => t.id === 'zip-archive')).toBe(true);
  });
});
