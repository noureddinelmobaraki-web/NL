#!/usr/bin/env python3
"""
Deterministic procedural WebP optical texture generator for NL Page Skin #1:
AI Images Studio — Crystal Light "Prism Glass" (`prism-crystal-light`).

Outputs (local static CSP-safe assets under public/assets/skins/prism-crystal/):
  1. daylight-caustics.webp (1600x900, quality 82, target < 35 KB)
  2. crystal-grain.webp     (256x256 seamless tile, target < 12 KB)

Uses Pillow + NumPy when installed, with a deterministic pure-Python stdlib
renderer + Sharp/FFmpeg WebP encoder fallback so it runs cleanly in minimal
CI containers without extra Python packages.
"""

from __future__ import annotations

import math
import os
import random
import shutil
import struct
import subprocess
import tempfile
import zlib
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT_DIR / "public" / "assets" / "skins" / "prism-crystal"

CAUSTICS_W = 1600
CAUSTICS_H = 900
GRAIN_SIZE = 256


def clamp_byte(val: float) -> int:
    if val <= 0.0:
        return 0
    if val >= 255.0:
        return 255
    return int(val + 0.5)


def write_png_rgb(path: Path, width: int, height: int, rgb_bytes: bytes) -> None:
    """Write a minimal uncompressed-filter RGB PNG using only Python stdlib."""
    raw_rows = bytearray()
    stride = width * 3
    for y in range(height):
        raw_rows.append(0)  # Filter type 0 (None)
        start = y * stride
        raw_rows.extend(rgb_bytes[start : start + stride])

    def chunk(tag: bytes, data: bytes) -> bytes:
        crc = zlib.crc32(tag + data) & 0xFFFFFFFF
        return struct.pack("!I", len(data)) + tag + data + struct.pack("!I", crc)

    ihdr = struct.pack("!IIBBBBB", width, height, 8, 2, 0, 0, 0)
    idat = zlib.compress(bytes(raw_rows), level=6)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", idat) + chunk(b"IEND", b"")
    path.write_bytes(png)


def encode_webp_from_png(
    png_path: Path,
    webp_path: Path,
    quality: int,
    resize_to: tuple[int, int] | None = None,
) -> None:
    """Encode PNG to WebP using sharp (Node), cwebp, or ffmpeg."""
    node_bin = shutil.which("node")
    if node_bin:
        resize_clause = ""
        if resize_to is not None:
            rw, rh = resize_to
            resize_clause = f".resize({rw}, {rh}, {{ kernel: 'cubic' }})"
        js = (
            "import('sharp').then(async ({ default: sharp }) => {"
            f"  await sharp({str(png_path)!r}){resize_clause}"
            f"    .webp({{ quality: {quality}, effort: 6, smartSubsample: true }})"
            f"    .toFile({str(webp_path)!r});"
            "}).catch((e) => { console.error(e); process.exit(1); });"
        )
        res = subprocess.run(
            [node_bin, "--input-type=module", "-e", js],
            cwd=str(ROOT_DIR),
            capture_output=True,
            text=True,
        )
        if res.returncode == 0 and webp_path.exists():
            return

    cwebp_bin = shutil.which("cwebp")
    if cwebp_bin:
        cmd = [cwebp_bin, "-q", str(quality), "-m", "6"]
        if resize_to is not None:
            cmd.extend(["-resize", str(resize_to[0]), str(resize_to[1])])
        cmd.extend([str(png_path), "-o", str(webp_path)])
        res = subprocess.run(cmd, capture_output=True, text=True)
        if res.returncode == 0 and webp_path.exists():
            return

    ffmpeg_bin = shutil.which("ffmpeg")
    if ffmpeg_bin:
        cmd = [ffmpeg_bin, "-y", "-i", str(png_path)]
        if resize_to is not None:
            cmd.extend(["-vf", f"scale={resize_to[0]}:{resize_to[1]}:flags=bicubic"])
        cmd.extend(["-c:v", "libwebp", "-quality", str(quality), str(webp_path)])
        res = subprocess.run(cmd, capture_output=True, text=True)
        if res.returncode == 0 and webp_path.exists():
            return

    raise RuntimeError(
        "No WebP encoder available (install Pillow, sharp, cwebp, or ffmpeg)."
    )


def generate_with_pillow_numpy() -> bool:
    """Fast vectorized path when Pillow and NumPy are installed."""
    try:
        import numpy as np  # type: ignore
        from PIL import Image  # type: ignore
    except ImportError:
        return False

    # 1. Daylight Caustics (1600x900)
    y = np.linspace(0.0, 1.0, CAUSTICS_H, dtype=np.float32)[:, None]
    x = np.linspace(0.0, 1.0, CAUSTICS_W, dtype=np.float32)[None, :]

    # Base luminous daylight studio canvas (#f4f7fc -> #eaf0f9)
    r = 244.0 - 10.0 * (0.55 * y + 0.45 * x)
    g = 247.0 - 7.0 * (0.55 * y + 0.45 * x)
    b = 252.0 - 3.0 * (0.45 * y + 0.55 * x)

    # Soft diagonal refracted prism light shafts
    # Diagonal coordinate u across upper-left -> lower-right
    u = 0.72 * x + 0.56 * y

    def add_shaft(center: float, width: float, col: tuple[float, float, float], strength: float, env_x: float, env_y: float, env_r: float) -> None:
        nonlocal r, g, b
        band = np.exp(-((u - center) ** 2) / (2.0 * width * width))
        envelope = np.exp(-(((x - env_x) ** 2) + ((y - env_y) ** 2)) / (2.0 * env_r * env_r))
        # Subtle optical caustic ripple modulation
        ripple = 0.86 + 0.14 * np.sin((x * 11.0 - y * 8.0) * math.pi + center * 9.0)
        w = np.clip(band * (0.42 + 0.58 * envelope) * ripple * strength, 0.0, 1.0)
        r = r * (1.0 - w) + col[0] * w
        g = g * (1.0 - w) + col[1] * w
        b = b * (1.0 - w) + col[2] * w

    # Pastel cyan (#7dd3fc), iridescent violet (#c4b5fd), solar gold (#fde68a), rose quartz (#fbcfe8)
    add_shaft(0.32, 0.11, (125.0, 211.0, 252.0), 0.34, 0.20, 0.18, 0.42)
    add_shaft(0.56, 0.12, (196.0, 181.0, 253.0), 0.30, 0.52, 0.28, 0.45)
    add_shaft(0.80, 0.13, (253.0, 230.0, 138.0), 0.28, 0.84, 0.22, 0.40)
    add_shaft(0.96, 0.14, (251.0, 207.0, 232.0), 0.28, 0.78, 0.78, 0.46)

    # Soft specular daylight bloom near top center
    bloom = np.exp(-(((x - 0.52) ** 2) / 0.18 + ((y - 0.08) ** 2) / 0.09)) * 0.26
    r = r * (1.0 - bloom) + 255.0 * bloom
    g = g * (1.0 - bloom) + 255.0 * bloom
    b = b * (1.0 - bloom) + 255.0 * bloom

    # Crisp subtle diagonal caustic filaments
    caustic_wave = np.power(
        np.clip(
            0.5
            + 0.5
            * np.sin((x * 5.2 + y * 3.8) * math.pi)
            * np.cos((x * 3.1 - y * 4.4) * math.pi),
            0.0,
            1.0,
        ),
        6.0,
    )
    cw = caustic_wave * 0.09
    r = np.clip(r + 22.0 * cw, 0.0, 255.0)
    g = np.clip(g + 26.0 * cw, 0.0, 255.0)
    b = np.clip(b + 30.0 * cw, 0.0, 255.0)

    rgb = np.stack([r, g, b], axis=-1).astype(np.uint8)
    caustics_path = OUT_DIR / "daylight-caustics.webp"
    Image.fromarray(rgb, mode="RGB").save(caustics_path, format="WEBP", quality=82, method=6)

    # 2. Seamless Quartz Crystal Micro-Grain (256x256)
    rng = np.random.default_rng(20260401)
    base_noise = rng.normal(loc=128.0, scale=7.0, size=(GRAIN_SIZE, GRAIN_SIZE)).astype(np.float32)
    # Periodic directional micro-etching (guaranteed seamless tile via 2*pi harmonics)
    ty = np.linspace(0.0, 2.0 * math.pi, GRAIN_SIZE, endpoint=False, dtype=np.float32)[:, None]
    tx = np.linspace(0.0, 2.0 * math.pi, GRAIN_SIZE, endpoint=False, dtype=np.float32)[None, :]
    etch = 4.5 * np.sin(tx * 4.0 + ty * 4.0) + 3.0 * np.cos(tx * 8.0 - ty * 6.0)
    # Slight chromatic dispersion tint in grain (cool quartz)
    gr = np.clip(base_noise + etch - 2.0, 0.0, 255.0)
    gg = np.clip(base_noise + etch, 0.0, 255.0)
    gb = np.clip(base_noise + etch + 4.0, 0.0, 255.0)
    grain_rgb = np.stack([gr, gg, gb], axis=-1).astype(np.uint8)
    grain_path = OUT_DIR / "crystal-grain.webp"
    Image.fromarray(grain_rgb, mode="RGB").save(grain_path, format="WEBP", quality=58, method=6)
    return True


def generate_with_stdlib_fallback() -> None:
    """
    Deterministic pure-Python renderer producing smooth optical caustics (rendered at
    400x225 and bicubic-upscaled cleanly to 1600x900 via Sharp/FFmpeg for silky gradients
    and < 25 KB WebP size) plus a seamless 256x256 optical quartz grain tile.
    """
    cw, ch = 400, 225
    caustic_buf = bytearray(cw * ch * 3)

    shafts = [
        (0.32, 0.11, (125.0, 211.0, 252.0), 0.34, 0.20, 0.18, 0.42),
        (0.56, 0.12, (196.0, 181.0, 253.0), 0.30, 0.52, 0.28, 0.45),
        (0.80, 0.13, (253.0, 230.0, 138.0), 0.28, 0.84, 0.22, 0.40),
        (0.96, 0.14, (251.0, 207.0, 232.0), 0.28, 0.78, 0.78, 0.46),
    ]

    idx = 0
    for py in range(ch):
        y = py / float(ch - 1)
        for px in range(cw):
            x = px / float(cw - 1)
            r = 244.0 - 10.0 * (0.55 * y + 0.45 * x)
            g = 247.0 - 7.0 * (0.55 * y + 0.45 * x)
            b = 252.0 - 3.0 * (0.45 * y + 0.55 * x)
            u = 0.72 * x + 0.56 * y

            for center, width, col, strength, ex, ey, er in shafts:
                du = u - center
                band = math.exp(-(du * du) / (2.0 * width * width))
                dx = x - ex
                dy = y - ey
                env = math.exp(-((dx * dx) + (dy * dy)) / (2.0 * er * er))
                ripple = 0.86 + 0.14 * math.sin((x * 11.0 - y * 8.0) * math.pi + center * 9.0)
                w = band * (0.42 + 0.58 * env) * ripple * strength
                if w > 1.0:
                    w = 1.0
                inv = 1.0 - w
                r = r * inv + col[0] * w
                g = g * inv + col[1] * w
                b = b * inv + col[2] * w

            bx = x - 0.52
            by = y - 0.08
            bloom = math.exp(-((bx * bx) / 0.18 + (by * by) / 0.09)) * 0.26
            inv_b = 1.0 - bloom
            r = r * inv_b + 255.0 * bloom
            g = g * inv_b + 255.0 * bloom
            b = b * inv_b + 255.0 * bloom

            wave_raw = 0.5 + 0.5 * math.sin((x * 5.2 + y * 3.8) * math.pi) * math.cos(
                (x * 3.1 - y * 4.4) * math.pi
            )
            cw_val = (wave_raw**6) * 0.09
            caustic_buf[idx] = clamp_byte(r + 22.0 * cw_val)
            caustic_buf[idx + 1] = clamp_byte(g + 26.0 * cw_val)
            caustic_buf[idx + 2] = clamp_byte(b + 30.0 * cw_val)
            idx += 3

    # Seamless 256x256 quartz micro-grain
    rng = random.Random(20260401)
    grain_buf = bytearray(GRAIN_SIZE * GRAIN_SIZE * 3)
    gidx = 0
    two_pi = 2.0 * math.pi
    for py in range(GRAIN_SIZE):
        ty = two_pi * (py / float(GRAIN_SIZE))
        for px in range(GRAIN_SIZE):
            tx = two_pi * (px / float(GRAIN_SIZE))
            # Softened deterministic micro-grain (subtle quartz etch, low entropy -> < 12 KB WebP)
            n = rng.gauss(128.0, 7.0)
            etch = 4.5 * math.sin(tx * 4.0 + ty * 4.0) + 3.0 * math.cos(tx * 8.0 - ty * 6.0)
            v = n + etch
            grain_buf[gidx] = clamp_byte(v - 2.0)
            grain_buf[gidx + 1] = clamp_byte(v)
            grain_buf[gidx + 2] = clamp_byte(v + 4.0)
            gidx += 3

    with tempfile.TemporaryDirectory() as tmpdir:
        tmp = Path(tmpdir)
        caustic_png = tmp / "daylight-caustics.png"
        grain_png = tmp / "crystal-grain.png"
        write_png_rgb(caustic_png, cw, ch, bytes(caustic_buf))
        write_png_rgb(grain_png, GRAIN_SIZE, GRAIN_SIZE, bytes(grain_buf))

        encode_webp_from_png(
            caustic_png,
            OUT_DIR / "daylight-caustics.webp",
            quality=82,
            resize_to=(CAUSTICS_W, CAUSTICS_H),
        )
        encode_webp_from_png(
            grain_png,
            OUT_DIR / "crystal-grain.webp",
            quality=58,
            resize_to=(GRAIN_SIZE, GRAIN_SIZE),
        )


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    used_pillow = generate_with_pillow_numpy()
    if not used_pillow:
        generate_with_stdlib_fallback()

    caustics_file = OUT_DIR / "daylight-caustics.webp"
    grain_file = OUT_DIR / "crystal-grain.webp"
    c_kb = os.path.getsize(caustics_file) / 1024.0
    g_kb = os.path.getsize(grain_file) / 1024.0
    print(f"[prism-crystal] Generated {caustics_file.relative_to(ROOT_DIR)} ({c_kb:.1f} KB)")
    print(f"[prism-crystal] Generated {grain_file.relative_to(ROOT_DIR)} ({g_kb:.1f} KB)")
    if c_kb >= 35.0:
        raise SystemExit(f"daylight-caustics.webp exceeded 35 KB budget ({c_kb:.1f} KB)")
    if g_kb >= 12.0:
        raise SystemExit(f"crystal-grain.webp exceeded 12 KB budget ({g_kb:.1f} KB)")


if __name__ == "__main__":
    main()
