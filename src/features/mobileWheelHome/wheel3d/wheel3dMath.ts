/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Matrix math, gimbal-safe 360-degree camera, unified wheel-local raycast picking,
 * and procedural WebGL 2 mesh builders (hollow glass tubes & 3D orbital vortex ribbon).
 */

export const M4 = {
  ident(): Float32Array {
    return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  },

  mul(a: Float32Array, b: Float32Array): Float32Array {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c += 1) {
      for (let r = 0; r < 4; r += 1) {
        o[c * 4 + r] =
          a[0 * 4 + r] * b[c * 4 + 0] +
          a[1 * 4 + r] * b[c * 4 + 1] +
          a[2 * 4 + r] * b[c * 4 + 2] +
          a[3 * 4 + r] * b[c * 4 + 3];
      }
    }
    return o;
  },

  persp(fov: number, asp: number, n: number, f: number): Float32Array {
    const t = 1 / Math.tan(fov * 0.5);
    const nf = 1 / (n - f);
    return new Float32Array([
      t / asp, 0, 0, 0,
      0, t, 0, 0,
      0, 0, (f + n) * nf, -1,
      0, 0, 2 * f * n * nf, 0,
    ]);
  },

  lookAtRoll(
    e: readonly [number, number, number],
    c: readonly [number, number, number],
    yaw: number,
    roll = 0,
  ): Float32Array {
    let zx = e[0] - c[0];
    let zy = e[1] - c[1];
    let zz = e[2] - c[2];
    const zl = Math.hypot(zx, zy, zz) || 1;
    zx /= zl;
    zy /= zl;
    zz /= zl;

    let ux = 0;
    let uy = 1;
    let uz = 0;
    if (Math.abs(zy) > 0.97) {
      ux = -Math.sin(yaw);
      uy = 0;
      uz = -Math.cos(yaw) * (zy > 0 ? 1 : -1);
    }

    let xx = uy * zz - uz * zy;
    let xy = uz * zx - ux * zz;
    let xz = ux * zy - uy * zx;
    const xl = Math.hypot(xx, xy, xz) || 1;
    xx /= xl;
    xy /= xl;
    xz /= xl;

    let yx = zy * xz - zz * xy;
    let yy = zz * xx - zx * xz;
    let yz = zx * xy - zy * xx;

    if (Math.abs(roll) > 1e-4) {
      const cr = Math.cos(roll);
      const sr = Math.sin(roll);
      const rxx = xx * cr + yx * sr;
      const rxy = xy * cr + yy * sr;
      const rxz = xz * cr + yz * sr;
      const ryx = yx * cr - xx * sr;
      const ryy = yy * cr - xy * sr;
      const ryz = yz * cr - xz * sr;
      xx = rxx;
      xy = rxy;
      xz = rxz;
      yx = ryx;
      yy = ryy;
      yz = ryz;
    }

    return new Float32Array([
      xx, yx, zx, 0,
      xy, yy, zy, 0,
      xz, yz, zz, 0,
      -(xx * e[0] + xy * e[1] + xz * e[2]),
      -(yx * e[0] + yy * e[1] + yz * e[2]),
      -(zx * e[0] + zy * e[1] + zz * e[2]),
      1,
    ]);
  },

  inv(m: Float32Array): Float32Array {
    const o = new Float32Array(16);
    const a00 = m[0], a01 = m[1], a02 = m[2], a03 = m[3];
    const a10 = m[4], a11 = m[5], a12 = m[6], a13 = m[7];
    const a20 = m[8], a21 = m[9], a22 = m[10], a23 = m[11];
    const a30 = m[12], a31 = m[13], a32 = m[14], a33 = m[15];

    const b00 = a00 * a11 - a01 * a10;
    const b01 = a00 * a12 - a02 * a10;
    const b02 = a00 * a13 - a03 * a10;
    const b03 = a01 * a12 - a02 * a11;
    const b04 = a01 * a13 - a03 * a11;
    const b05 = a02 * a13 - a03 * a12;
    const b06 = a20 * a31 - a21 * a30;
    const b07 = a20 * a32 - a22 * a30;
    const b08 = a20 * a33 - a23 * a30;
    const b09 = a21 * a32 - a22 * a31;
    const b10 = a21 * a33 - a23 * a31;
    const b11 = a22 * a33 - a23 * a32;

    let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
    if (!det) return M4.ident();
    det = 1 / det;

    o[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det;
    o[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det;
    o[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det;
    o[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det;
    o[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det;
    o[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det;
    o[6] = (a32 * b02 - a30 * b05 - a33 * b01) * det;
    o[7] = (a20 * b05 - a22 * b02 + a23 * b01) * det;
    o[8] = (a10 * b10 - a11 * b08 + a13 * b06) * det;
    o[9] = (a01 * b08 - a00 * b10 - a03 * b06) * det;
    o[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det;
    o[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
    o[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det;
    o[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det;
    o[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det;
    o[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;
    return o;
  },

  trs(
    tx: number,
    ty: number,
    tz: number,
    rx: number,
    ry: number,
    rz: number,
    sx: number,
    sy: number,
    sz: number,
  ): Float32Array {
    const cx = Math.cos(rx), sxr = Math.sin(rx);
    const cy = Math.cos(ry), syr = Math.sin(ry);
    const cz = Math.cos(rz), szr = Math.sin(rz);
    const m = M4.ident();
    m[0] = cy * cz * sx;
    m[1] = cy * szr * sx;
    m[2] = -syr * sx;
    m[4] = (sxr * syr * cz - cx * szr) * sy;
    m[5] = (sxr * syr * szr + cx * cz) * sy;
    m[6] = sxr * cy * sy;
    m[8] = (cx * syr * cz + sxr * szr) * sz;
    m[9] = (cx * syr * szr - sxr * cz) * sz;
    m[10] = cx * cy * sz;
    m[12] = tx;
    m[13] = ty;
    m[14] = tz;
    return m;
  },

  project(
    pt: readonly [number, number, number],
    vp: Float32Array,
    w: number,
    h: number,
  ): { x: number; y: number } | null {
    const x = pt[0], y = pt[1], z = pt[2];
    const cx = vp[0] * x + vp[4] * y + vp[8] * z + vp[12];
    const cy = vp[1] * x + vp[5] * y + vp[9] * z + vp[13];
    const cw = vp[3] * x + vp[7] * y + vp[11] * z + vp[15];
    if (cw <= 0.05) return null;
    return { x: (cx / cw * 0.5 + 0.5) * w, y: (0.5 - cy / cw * 0.5) * h };
  },

  rayPlaneY(
    nx: number,
    ny: number,
    invWheelVP: Float32Array,
    planeY = 0.08,
  ): [number, number, number] | null {
    const unp = (z: number): [number, number, number] => {
      const x = invWheelVP[0] * nx + invWheelVP[4] * ny + invWheelVP[8] * z + invWheelVP[12];
      const y = invWheelVP[1] * nx + invWheelVP[5] * ny + invWheelVP[9] * z + invWheelVP[13];
      const zz = invWheelVP[2] * nx + invWheelVP[6] * ny + invWheelVP[10] * z + invWheelVP[14];
      const w = invWheelVP[3] * nx + invWheelVP[7] * ny + invWheelVP[11] * z + invWheelVP[15];
      return [x / w, y / w, zz / w];
    };
    const p0 = unp(-1);
    const p1 = unp(1);
    const dy = p1[1] - p0[1];
    if (Math.abs(dy) < 1e-5) return null;
    const t = (planeY - p0[1]) / dy;
    if (t < 0) return null;
    return [p0[0] + (p1[0] - p0[0]) * t, planeY, p0[2] + (p1[2] - p0[2]) * t];
  },
};

export interface ProceduralMeshHandle {
  vao: WebGLVertexArrayObject;
  count: number;
  buffers: WebGLBuffer[];
}

export function evalBezier3(
  p0: readonly [number, number, number],
  p1: readonly [number, number, number],
  p2: readonly [number, number, number],
  p3: readonly [number, number, number],
  t: number,
): [number, number, number] {
  const u = 1 - t;
  const b0 = u * u * u;
  const b1 = 3 * u * u * t;
  const b2 = 3 * u * t * t;
  const b3 = t * t * t;
  return [
    b0 * p0[0] + b1 * p1[0] + b2 * p2[0] + b3 * p3[0],
    b0 * p0[1] + b1 * p1[1] + b2 * p2[1] + b3 * p3[1],
    b0 * p0[2] + b1 * p1[2] + b2 * p2[2] + b3 * p3[2],
  ];
}

export function buildSingleTubeVao(
  gl: WebGL2RenderingContext,
  p0: readonly [number, number, number],
  p1: readonly [number, number, number],
  p2: readonly [number, number, number],
  p3: readonly [number, number, number],
  radius = 0.036,
  segs = 26,
  sides = 10,
): ProceduralMeshHandle {
  const pos: number[] = [];
  const nrm: number[] = [];
  const ts: number[] = [];
  const idx: number[] = [];

  for (let i = 0; i <= segs; i += 1) {
    const t = i / segs;
    const p = evalBezier3(p0, p1, p2, p3, t);
    const pN = evalBezier3(p0, p1, p2, p3, Math.min(1, t + 0.02));
    const pP = evalBezier3(p0, p1, p2, p3, Math.max(0, t - 0.02));
    let tx = pN[0] - pP[0];
    let ty = pN[1] - pP[1];
    let tz = pN[2] - pP[2];
    const tl = Math.hypot(tx, ty, tz) || 1;
    tx /= tl;
    ty /= tl;
    tz /= tl;

    let ux = 0, uy = 1, uz = 0;
    if (Math.abs(ty) > 0.92) {
      ux = 1;
      uy = 0;
      uz = 0;
    }
    let bx = ty * uz - tz * uy;
    let by = tz * ux - tx * uz;
    let bz = tx * uy - ty * ux;
    const bl = Math.hypot(bx, by, bz) || 1;
    bx /= bl;
    by /= bl;
    bz /= bl;
    const nx = by * tz - bz * ty;
    const ny = bz * tx - bx * tz;
    const nz = bx * ty - by * tx;

    for (let s = 0; s <= sides; s += 1) {
      const a = (s / sides) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const rx = bx * ca + nx * sa;
      const ry = by * ca + ny * sa;
      const rz = bz * ca + nz * sa;
      pos.push(p[0] + rx * radius, p[1] + ry * radius, p[2] + rz * radius);
      nrm.push(rx, ry, rz);
      ts.push(t);
    }
  }

  const stride = sides + 1;
  for (let i = 0; i < segs; i += 1) {
    for (let s = 0; s < sides; s += 1) {
      const a = i * stride + s;
      const b = (i + 1) * stride + s;
      idx.push(a, b, b + 1, a, b + 1, a + 1);
    }
  }

  const vao = gl.createVertexArray()!;
  gl.bindVertexArray(vao);
  const bp = gl.createBuffer()!;
  gl.bindBuffer(gl.ARRAY_BUFFER, bp);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pos), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

  const bn = gl.createBuffer()!;
  gl.bindBuffer(gl.ARRAY_BUFFER, bn);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(nrm), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);

  const bt = gl.createBuffer()!;
  gl.bindBuffer(gl.ARRAY_BUFFER, bt);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(ts), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 0, 0);

  const bi = gl.createBuffer()!;
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bi);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);

  return { vao, count: idx.length, buffers: [bp, bn, bt, bi] };
}

export function buildVortexVao(gl: WebGL2RenderingContext): ProceduralMeshHandle {
  const pos: number[] = [];
  const uvs: number[] = [];
  const idx: number[] = [];
  const segs = 192;
  const bands = [
    { r0: 2.94, y0: -0.02, r1: 3.16, y1: 0.22 },
    { r0: 3.16, y0: 0.16, r1: 3.44, y1: 0.02 },
    { r0: 0.98, y0: 0.06, r1: 1.20, y1: 0.20 },
  ];
  let baseV = 0;
  for (const b of bands) {
    for (let i = 0; i <= segs; i += 1) {
      const a = (i / segs) * Math.PI * 2;
      const sa = Math.sin(a);
      const ca = Math.cos(a);
      pos.push(sa * b.r0, b.y0, ca * b.r0);
      uvs.push(a, 0.0);
      pos.push(sa * b.r1, b.y1, ca * b.r1);
      uvs.push(a, 1.0);
    }
    for (let i = 0; i < segs; i += 1) {
      const v0 = baseV + i * 2;
      const v1 = v0 + 1;
      const v2 = v0 + 2;
      const v3 = v0 + 3;
      idx.push(v0, v2, v1, v1, v2, v3);
    }
    baseV += (segs + 1) * 2;
  }

  const vao = gl.createVertexArray()!;
  gl.bindVertexArray(vao);
  const bp = gl.createBuffer()!;
  gl.bindBuffer(gl.ARRAY_BUFFER, bp);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pos), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

  const bu = gl.createBuffer()!;
  gl.bindBuffer(gl.ARRAY_BUFFER, bu);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(uvs), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 0, 0);

  const bi = gl.createBuffer()!;
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bi);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);

  return { vao, count: idx.length, buffers: [bp, bu, bi] };
}
