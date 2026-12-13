import type { TransformToolModule } from '../toolTypes';

interface RGB {
  r: number;
  g: number;
  b: number;
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function parseColor(raw: string): RGB | null {
  const s = raw.trim();
  const hexMatch = s.match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hexMatch) {
    let h = hexMatch[1];
    if (h.length === 3) {
      h = h
        .split('')
        .map((c) => c + c)
        .join('');
    }
    return {
      r: parseInt(h.slice(0, 2), 16),
      g: parseInt(h.slice(2, 4), 16),
      b: parseInt(h.slice(4, 6), 16),
    };
  }

  const rgbMatch = s.match(/^rgba?\(\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})/i);
  if (rgbMatch) {
    return {
      r: clampByte(Number(rgbMatch[1])),
      g: clampByte(Number(rgbMatch[2])),
      b: clampByte(Number(rgbMatch[3])),
    };
  }

  const hslMatch = s.match(/^hsla?\(\s*(-?\d+(?:\.\d+)?)\s*[,\s]\s*(\d+(?:\.\d+)?)%\s*[,\s]\s*(\d+(?:\.\d+)?)%/i);
  if (hslMatch) {
    const h = (((Number(hslMatch[1]) % 360) + 360) % 360) / 360;
    const sat = Math.max(0, Math.min(100, Number(hslMatch[2]))) / 100;
    const lig = Math.max(0, Math.min(100, Number(hslMatch[3]))) / 100;
    if (sat === 0) {
      const v = clampByte(lig * 255);
      return { r: v, g: v, b: v };
    }
    const q = lig < 0.5 ? lig * (1 + sat) : lig + sat - lig * sat;
    const p = 2 * lig - q;
    const hue2rgb = (tIn: number) => {
      let t = tIn;
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };
    return {
      r: clampByte(hue2rgb(h + 1 / 3) * 255),
      g: clampByte(hue2rgb(h) * 255),
      b: clampByte(hue2rgb(h - 1 / 3) * 255),
    };
  }
  return null;
}

function rgbToHex({ r, g, b }: RGB): string {
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}

function rgbToHsl({ r, g, b }: RGB): { h: number; s: number; l: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      default:
        h = (rn - gn) / d + 4;
        break;
    }
    h /= 6;
  }
  return {
    h: Math.round(h * 360),
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

function relativeLuminance({ r, g, b }: RGB): number {
  const linear = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function contrastRatio(l1: number, l2: number): number {
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

const colorConvertTool: TransformToolModule = {
  run(input) {
    if (!input.trim()) {
      return { output: '', meta: 'Enter HEX (#B53508), RGB (rgb(181, 53, 8)), or HSL.' };
    }
    const rgb = parseColor(input);
    if (!rgb) {
      return {
        output: '',
        error: 'Unrecognized color syntax. Try #B53508, rgb(181, 53, 8), or hsl(16, 91%, 37%).',
      };
    }
    const hex = rgbToHex(rgb);
    const hsl = rgbToHsl(rgb);
    const lum = relativeLuminance(rgb);
    const onWhite = contrastRatio(lum, 1);
    const onBlack = contrastRatio(lum, 0);

    const output = [
      `HEX     : ${hex}`,
      `RGB     : rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`,
      `HSL     : hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)`,
      `CSS VAR : --accent-color: ${hex};`,
      `WCAG ON WHITE (#FFFFFF): ${onWhite.toFixed(2)}:1 (${onWhite >= 4.5 ? 'AA PASS' : 'FAIL AA'})`,
      `WCAG ON BLACK (#000000): ${onBlack.toFixed(2)}:1 (${onBlack >= 4.5 ? 'AA PASS' : 'FAIL AA'})`,
    ].join('\n');

    return {
      output,
      swatchHex: hex,
      meta: `Swatch ${hex} · Contrast vs White ${onWhite.toFixed(2)}:1 · vs Black ${onBlack.toFixed(2)}:1`,
    };
  },
};

export default colorConvertTool;
