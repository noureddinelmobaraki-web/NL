/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Zero-dependency PKZIP (STORE method 0) builder with IEEE 802.3 CRC-32
 * and General Purpose Bit Flag 0x0800 for full UTF-8 (Arabic / Latin) filenames.
 */

export interface ZipEntryInput {
  filename: string;
  content: string | Uint8Array;
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function getDosDateTime(date = new Date()): { dosTime: number; dosDate: number } {
  const year = Math.max(1980, date.getFullYear());
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const hours = date.getHours();
  const minutes = date.getMinutes();
  const seconds = Math.floor(date.getSeconds() / 2);

  const dosTime = ((hours & 0x1f) << 11) | ((minutes & 0x3f) << 5) | (seconds & 0x1f);
  const dosDate = (((year - 1980) & 0x7f) << 9) | ((month & 0x0f) << 5) | (day & 0x1f);
  return { dosTime, dosDate };
}

/**
 * Builds a standards-compliant PKZIP archive as a `Uint8Array`.
 * Uses STORE (method 0) and sets bit 11 (0x0800) so Arabic/UTF-8 filenames
 * extract cleanly on Windows, macOS, Linux, Android, and iOS.
 */
export function buildZipUint8Array(entries: ZipEntryInput[], now = new Date()): Uint8Array {
  const encoder = new TextEncoder();
  const { dosTime, dosDate } = getDosDateTime(now);
  const UTF8_FLAG = 0x0800;

  interface PreparedEntry {
    nameBytes: Uint8Array;
    dataBytes: Uint8Array;
    crc: number;
    offset: number;
  }

  const prepared: PreparedEntry[] = [];
  let localTotalSize = 0;
  let centralTotalSize = 0;

  for (const entry of entries) {
    const cleanName = entry.filename.replace(/^\/+/, '').replace(/\\/g, '/');
    const nameBytes = encoder.encode(cleanName);
    const dataBytes =
      typeof entry.content === 'string' ? encoder.encode(entry.content) : entry.content;
    const crc = crc32(dataBytes);
    const offset = localTotalSize;

    prepared.push({ nameBytes, dataBytes, crc, offset });
    localTotalSize += 30 + nameBytes.length + dataBytes.length;
    centralTotalSize += 46 + nameBytes.length;
  }

  const totalSize = localTotalSize + centralTotalSize + 22;
  const buffer = new Uint8Array(totalSize);
  const view = new DataView(buffer.buffer);

  // 1. Write Local File Headers + File Data
  let cursor = 0;
  for (const item of prepared) {
    view.setUint32(cursor, 0x04034b50, true); // Local file header signature PK\x03\x04
    view.setUint16(cursor + 4, 20, true); // Version needed to extract (2.0)
    view.setUint16(cursor + 6, UTF8_FLAG, true); // General purpose bit flag (UTF-8)
    view.setUint16(cursor + 8, 0, true); // Compression method: 0 (STORE)
    view.setUint16(cursor + 10, dosTime, true);
    view.setUint16(cursor + 12, dosDate, true);
    view.setUint32(cursor + 14, item.crc, true);
    view.setUint32(cursor + 18, item.dataBytes.length, true); // Compressed size
    view.setUint32(cursor + 22, item.dataBytes.length, true); // Uncompressed size
    view.setUint16(cursor + 26, item.nameBytes.length, true);
    view.setUint16(cursor + 28, 0, true); // Extra field length
    cursor += 30;

    buffer.set(item.nameBytes, cursor);
    cursor += item.nameBytes.length;
    buffer.set(item.dataBytes, cursor);
    cursor += item.dataBytes.length;
  }

  // 2. Write Central Directory Headers
  const centralDirOffset = cursor;
  for (const item of prepared) {
    view.setUint32(cursor, 0x02014b50, true); // Central directory signature PK\x01\x02
    view.setUint16(cursor + 4, 20, true); // Version made by
    view.setUint16(cursor + 6, 20, true); // Version needed
    view.setUint16(cursor + 8, UTF8_FLAG, true); // UTF-8 flag
    view.setUint16(cursor + 10, 0, true); // Compression method: STORE
    view.setUint16(cursor + 12, dosTime, true);
    view.setUint16(cursor + 14, dosDate, true);
    view.setUint32(cursor + 16, item.crc, true);
    view.setUint32(cursor + 20, item.dataBytes.length, true);
    view.setUint32(cursor + 24, item.dataBytes.length, true);
    view.setUint16(cursor + 28, item.nameBytes.length, true);
    view.setUint16(cursor + 30, 0, true); // Extra field length
    view.setUint16(cursor + 32, 0, true); // File comment length
    view.setUint16(cursor + 34, 0, true); // Disk number start
    view.setUint16(cursor + 36, 0, true); // Internal file attributes
    view.setUint32(cursor + 38, 0, true); // External file attributes
    view.setUint32(cursor + 42, item.offset, true); // Relative offset of local header
    cursor += 46;

    buffer.set(item.nameBytes, cursor);
    cursor += item.nameBytes.length;
  }

  // 3. Write End of Central Directory (EOCD)
  view.setUint32(cursor, 0x06054b50, true); // EOCD signature PK\x05\x06
  view.setUint16(cursor + 4, 0, true); // Number of this disk
  view.setUint16(cursor + 6, 0, true); // Disk where central directory starts
  view.setUint16(cursor + 8, prepared.length, true); // Entries on this disk
  view.setUint16(cursor + 10, prepared.length, true); // Total entries
  view.setUint32(cursor + 12, centralTotalSize, true); // Size of central directory
  view.setUint32(cursor + 16, centralDirOffset, true); // Offset of central directory
  view.setUint16(cursor + 20, 0, true); // Comment length

  return buffer;
}

/**
 * Convenience wrapper returning an `application/zip` Blob.
 */
export function buildZipBlob(entries: ZipEntryInput[], now = new Date()): Blob {
  const bytes = buildZipUint8Array(entries, now);
  return new Blob([bytes.buffer as ArrayBuffer], { type: 'application/zip' });
}
