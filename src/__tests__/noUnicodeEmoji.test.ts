// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC_ROOT = path.resolve(__dirname, '..');
const SCANNED_EXTS = new Set(['.ts', '.tsx', '.js', '.jsx', '.css', '.json']);

// Matches true Unicode emojis:
// - Regional Indicator flag pairs
// - Emoji_Presentation characters (default color emoji)
// - Non-ASCII Emoji code points forced to emoji presentation via VS16 (U+FE0F)
// Intentionally allows monochrome typographic glyphs (star, diamond, check, music note, play/pause).
const EMOJI_RE =
  /(?:\p{Regional_Indicator}{2}|\p{Emoji_Presentation}|(?!\p{ASCII})\p{Emoji}\uFE0F)/gu;

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, out);
    } else if (SCANNED_EXTS.has(path.extname(entry.name))) {
      out.push(full);
    }
  }
  return out;
}

describe('noUnicodeEmoji gate (MOB-29)', () => {
  it('allows intentional monochrome typographic glyphs', () => {
    const allowed = ['★', '✦', '❖', '✓', '♪', '▶', '❚❚'];
    for (const glyph of allowed) {
      expect(glyph.match(EMOJI_RE)).toBeNull();
    }
  });

  it('has no disallowed Unicode emojis anywhere under src/', () => {
    const violations: string[] = [];
    for (const file of walk(SRC_ROOT)) {
      const rel = path.relative(path.resolve(SRC_ROOT, '..'), file).replace(/\\/g, '/');
      const lines = readFileSync(file, 'utf8').split(/\r?\n/);
      for (let i = 0; i < lines.length; i++) {
        const matches = lines[i].match(EMOJI_RE);
        if (matches) {
          violations.push(`${rel}:${i + 1} (${[...new Set(matches)].join(' ')})`);
        }
      }
    }
    expect(violations, violations.join('\n')).toEqual([]);
  });
});
