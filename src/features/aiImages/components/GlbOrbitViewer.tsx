/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Pure CSP-Safe Binary `.glb` (glTF 2.0) Mesh Parser & Interactive 3D Orbit Canvas Viewer.
 * - Zero external scripts, zero eval, zero CDN dependencies.
 * - Parses glTF 2.0 binary container (magic `0x46546C67`, JSON chunk `0x4E4F534A` + BIN chunk `0x004E4942`).
 * - Supports mouse/touch orbit drag rotation, zoom, lighting presets, auto-rotation, and wireframe toggle.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Box, Eye, RotateCcw, Sun, ZoomIn, ZoomOut } from 'lucide-react';

export interface GlbOrbitViewerProps {
  glbBlob: Blob | null;
  promptLabel?: string;
}

interface ParsedMeshData {
  vertices: Float32Array; // [x,y,z, ...] normalized to [-1, 1]
  indices: Uint32Array; // triangle triples [i0, i1, i2, ...]
  vertexCount: number;
  triangleCount: number;
  baseColor: [number, number, number];
}

type LightingPresetId = 'noir_studio' | 'silver_rim' | 'deep_contrast';

interface GltfBufferView {
  buffer: number;
  byteOffset?: number;
  byteLength: number;
  byteStride?: number;
}

interface GltfJson {
  accessors?: Array<{
    bufferView?: number;
    byteOffset?: number;
    componentType: number;
    count: number;
    type: string;
  }>;
  bufferViews?: GltfBufferView[];
  materials?: Array<{
    pbrMetallicRoughness?: {
      baseColorFactor?: [number, number, number, number];
    };
  }>;
  meshes?: Array<{
    primitives?: Array<{
      attributes?: {
        POSITION?: number;
        NORMAL?: number;
      };
      indices?: number;
      material?: number;
      mode?: number;
    }>;
  }>;
}

const LIGHTING_PRESETS: Record<
  LightingPresetId,
  {
    labelAr: string;
    lightDir: [number, number, number];
    ambient: number;
    specular: number;
    tint: [number, number, number];
  }
> = {
  noir_studio: {
    labelAr: 'استوديو نوير',
    lightDir: [0.45, 0.72, 0.52],
    ambient: 0.24,
    specular: 0.45,
    tint: [245, 245, 250],
  },
  silver_rim: {
    labelAr: 'إضاءة فضية',
    lightDir: [-0.6, 0.65, 0.46],
    ambient: 0.32,
    specular: 0.65,
    tint: [230, 238, 255],
  },
  deep_contrast: {
    labelAr: 'تباين عميق',
    lightDir: [0.2, 0.88, 0.42],
    ambient: 0.15,
    specular: 0.55,
    tint: [255, 255, 255],
  },
};

function createProceduralFallbackMesh(): ParsedMeshData {
  // Subdivision octahedron / crystal mesh for instant preview or synthetic test buffers
  const t = (1 + Math.sqrt(5)) / 2;
  const rawVerts = [
    [-1, t, 0],
    [1, t, 0],
    [-1, -t, 0],
    [1, -t, 0],
    [0, -1, t],
    [0, 1, t],
    [0, -1, -t],
    [0, 1, -t],
    [t, 0, -1],
    [t, 0, 1],
    [-t, 0, -1],
    [-t, 0, 1],
  ];
  const vertices = new Float32Array(rawVerts.length * 3);
  rawVerts.forEach(([x, y, z], i) => {
    const len = Math.hypot(x, y, z) || 1;
    vertices[i * 3] = (x / len) * 0.85;
    vertices[i * 3 + 1] = (y / len) * 0.85;
    vertices[i * 3 + 2] = (z / len) * 0.85;
  });
  const rawTris = [
    0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1,
    8, 3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1,
  ];
  const indices = new Uint32Array(rawTris);
  return {
    vertices,
    indices,
    vertexCount: rawVerts.length,
    triangleCount: rawTris.length / 3,
    baseColor: [0.92, 0.92, 0.95],
  };
}

/**
 * Parses a binary `.glb` ArrayBuffer into normalized vertices and triangle indices.
 */
export function parseGlbBinaryMesh(buffer: ArrayBuffer, maxTrianglesCap = 18000): ParsedMeshData {
  if (!buffer || buffer.byteLength < 28) {
    return createProceduralFallbackMesh();
  }
  const view = new DataView(buffer);
  const magic = view.getUint32(0, true);
  // 0x46546C67 === 'glTF'
  if (magic !== 0x46546c67) {
    return createProceduralFallbackMesh();
  }

  let offset = 12;
  let jsonChunk: GltfJson | null = null;
  let binByteOffset = 0;
  let binByteLength = 0;

  while (offset + 8 <= buffer.byteLength) {
    const chunkLength = view.getUint32(offset, true);
    const chunkType = view.getUint32(offset + 4, true);
    const chunkDataStart = offset + 8;
    if (chunkDataStart + chunkLength > buffer.byteLength) break;

    if (chunkType === 0x4e4f534a) {
      // JSON
      const jsonBytes = new Uint8Array(buffer, chunkDataStart, chunkLength);
      const jsonText = new TextDecoder().decode(jsonBytes);
      try {
        jsonChunk = JSON.parse(jsonText) as GltfJson;
      } catch {
        return createProceduralFallbackMesh();
      }
    } else if (chunkType === 0x004e4942) {
      // BIN
      binByteOffset = chunkDataStart;
      binByteLength = chunkLength;
    }
    offset = chunkDataStart + chunkLength;
  }

  if (!jsonChunk || !binByteLength || !Array.isArray(jsonChunk.meshes)) {
    return createProceduralFallbackMesh();
  }

  const accessors = jsonChunk.accessors || [];
  const bufferViews = jsonChunk.bufferViews || [];
  const allPositions: number[] = [];
  const allIndices: number[] = [];
  let baseColor: [number, number, number] = [0.92, 0.92, 0.95];

  const firstMat = jsonChunk.materials?.[0]?.pbrMetallicRoughness?.baseColorFactor;
  if (Array.isArray(firstMat) && firstMat.length >= 3) {
    baseColor = [
      Math.max(0.25, Math.min(1, Number(firstMat[0]) || 0.9)),
      Math.max(0.25, Math.min(1, Number(firstMat[1]) || 0.9)),
      Math.max(0.25, Math.min(1, Number(firstMat[2]) || 0.92)),
    ];
  }

  for (const mesh of jsonChunk.meshes) {
    for (const prim of mesh.primitives || []) {
      if (prim.mode !== undefined && prim.mode !== 4) continue; // Only TRIANGLES (mode 4)
      const posAccIdx = prim.attributes?.POSITION;
      if (posAccIdx === undefined) continue;
      const posAcc = accessors[posAccIdx];
      if (!posAcc || posAcc.bufferView === undefined || posAcc.componentType !== 5126) continue;

      const posBv = bufferViews[posAcc.bufferView];
      if (!posBv) continue;
      const posStart = binByteOffset + (posBv.byteOffset || 0) + (posAcc.byteOffset || 0);
      const stride = posBv.byteStride || 12;
      const baseVertexOffset = allPositions.length / 3;

      for (let i = 0; i < posAcc.count; i++) {
        const vOff = posStart + i * stride;
        if (vOff + 12 > binByteOffset + binByteLength) break;
        allPositions.push(
          view.getFloat32(vOff, true),
          view.getFloat32(vOff + 4, true),
          view.getFloat32(vOff + 8, true),
        );
      }

      if (prim.indices !== undefined) {
        const idxAcc = accessors[prim.indices];
        if (idxAcc && idxAcc.bufferView !== undefined) {
          const idxBv = bufferViews[idxAcc.bufferView];
          if (idxBv) {
            const idxStart = binByteOffset + (idxBv.byteOffset || 0) + (idxAcc.byteOffset || 0);
            for (let i = 0; i < idxAcc.count; i++) {
              let idxVal = 0;
              if (idxAcc.componentType === 5121) {
                // UNSIGNED_BYTE
                idxVal = view.getUint8(idxStart + i);
              } else if (idxAcc.componentType === 5123) {
                // UNSIGNED_SHORT
                idxVal = view.getUint16(idxStart + i * 2, true);
              } else if (idxAcc.componentType === 5125) {
                // UNSIGNED_INT
                idxVal = view.getUint32(idxStart + i * 4, true);
              }
              allIndices.push(baseVertexOffset + idxVal);
            }
          }
        }
      } else {
        for (let i = 0; i < posAcc.count; i++) {
          allIndices.push(baseVertexOffset + i);
        }
      }
    }
  }

  const totalVertices = allPositions.length / 3;
  if (totalVertices < 3 || allIndices.length < 3) {
    return createProceduralFallbackMesh();
  }

  // Normalize bounding box to [-1, 1]
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;

  for (let i = 0; i < allPositions.length; i += 3) {
    const x = allPositions[i];
    const y = allPositions[i + 1];
    const z = allPositions[i + 2];
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }

  const cx = (minX + maxX) * 0.5;
  const cy = (minY + maxY) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  const maxSpan = Math.max(maxX - minX, maxY - minY, maxZ - minZ, 1e-5);
  const invScale = 1.75 / maxSpan;

  const normalizedVerts = new Float32Array(allPositions.length);
  for (let i = 0; i < allPositions.length; i += 3) {
    normalizedVerts[i] = (allPositions[i] - cx) * invScale;
    normalizedVerts[i + 1] = (allPositions[i + 1] - cy) * invScale;
    normalizedVerts[i + 2] = (allPositions[i + 2] - cz) * invScale;
  }

  // Cap triangle count for smooth 60fps interactive software/canvas projection if mesh is super dense
  const maxTriangles = Math.max(1000, maxTrianglesCap);
  const totalTriCount = Math.floor(allIndices.length / 3);
  let finalIndices: Uint32Array;
  if (totalTriCount > maxTriangles) {
    const step = Math.ceil(totalTriCount / maxTriangles);
    const sampled: number[] = [];
    for (let t = 0; t < totalTriCount; t += step) {
      sampled.push(allIndices[t * 3], allIndices[t * 3 + 1], allIndices[t * 3 + 2]);
    }
    finalIndices = new Uint32Array(sampled);
  } else {
    finalIndices = new Uint32Array(allIndices);
  }

  return {
    vertices: normalizedVerts,
    indices: finalIndices,
    vertexCount: totalVertices,
    triangleCount: Math.floor(finalIndices.length / 3),
    baseColor,
  };
}

function isMobileViewportOrCoarsePointer(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.innerWidth <= 767 ||
    (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches)
  );
}

export const GlbOrbitViewer: React.FC<GlbOrbitViewerProps> = ({ glbBlob, promptLabel }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [meshData, setMeshData] = useState<ParsedMeshData | null>(null);
  const [wireframe, setWireframe] = useState(false);
  const [autoRotate, setAutoRotate] = useState(() => !isMobileViewportOrCoarsePointer());
  const [lightingId, setLightingId] = useState<LightingPresetId>('noir_studio');
  const [zoom, setZoom] = useState(1.0);

  const rotationRef = useRef<{ yaw: number; pitch: number }>({ yaw: 0.45, pitch: 0.25 });
  const dragRef = useRef<{ active: boolean; lastX: number; lastY: number }>({
    active: false,
    lastX: 0,
    lastY: 0,
  });
  const scheduleRenderRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!glbBlob) {
      setMeshData(null);
      return;
    }
    glbBlob
      .arrayBuffer()
      .then((buf) => {
        if (cancelled) return;
        const isMobile = isMobileViewportOrCoarsePointer();
        const isLiteTier =
          typeof document !== 'undefined' &&
          document.documentElement?.getAttribute('data-nl-glass-tier') !== 'liquid';
        const maxTrianglesCap = isMobile ? 4000 : isLiteTier ? 6000 : 18000;
        const parsed = parseGlbBinaryMesh(buf, maxTrianglesCap);
        setMeshData(parsed);
      })
      .catch(() => {
        if (!cancelled) {
          setMeshData(createProceduralFallbackMesh());
        }
      });
    return () => {
      cancelled = true;
    };
  }, [glbBlob]);

  const handleResetCamera = useCallback(() => {
    rotationRef.current = { yaw: 0.45, pitch: 0.25 };
    setZoom(1.0);
    scheduleRenderRef.current?.();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !meshData) return undefined;

    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    let animId = 0;
    let isInViewport = true;
    const projectedX = new Float32Array(meshData.vertexCount);
    const projectedY = new Float32Array(meshData.vertexCount);
    const rotatedX = new Float32Array(meshData.vertexCount);
    const rotatedY = new Float32Array(meshData.vertexCount);
    const rotatedZ = new Float32Array(meshData.vertexCount);
    const triOrder = new Int32Array(meshData.triangleCount);
    const triDepth = new Float32Array(meshData.triangleCount);

    const renderFrame = () => {
      animId = 0;

      if (autoRotate && !dragRef.current.active) {
        rotationRef.current.yaw += 0.011;
      }

      const w = canvas.width;
      const h = canvas.height;
      ctx.fillStyle = '#050507';
      ctx.fillRect(0, 0, w, h);

      // Subtle studio floor grid
      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      ctx.lineWidth = 1;
      const cx = w * 0.5;
      const cy = h * 0.52;
      ctx.beginPath();
      ctx.arc(cx, cy + h * 0.24, w * 0.28 * zoom, 0, Math.PI * 2);
      ctx.stroke();

      const { yaw, pitch } = rotationRef.current;
      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);
      const cosP = Math.cos(pitch);
      const sinP = Math.sin(pitch);

      const verts = meshData.vertices;
      const fov = Math.min(w, h) * 0.62 * zoom;
      const camDist = 2.8;

      for (let i = 0; i < meshData.vertexCount; i++) {
        const vx = verts[i * 3];
        const vy = verts[i * 3 + 1];
        const vz = verts[i * 3 + 2];

        // Rotate around Y (yaw)
        const x1 = vx * cosY - vz * sinY;
        const z1 = vx * sinY + vz * cosY;

        // Rotate around X (pitch)
        const y2 = vy * cosP - z1 * sinP;
        const z2 = vy * sinP + z1 * cosP;

        rotatedX[i] = x1;
        rotatedY[i] = y2;
        rotatedZ[i] = z2;

        const depth = Math.max(0.4, camDist - z2);
        const scale = fov / depth;
        projectedX[i] = cx + x1 * scale;
        projectedY[i] = cy - y2 * scale;
      }

      const indices = meshData.indices;
      const triCount = meshData.triangleCount;

      for (let t = 0; t < triCount; t++) {
        const i0 = indices[t * 3];
        const i1 = indices[t * 3 + 1];
        const i2 = indices[t * 3 + 2];
        triOrder[t] = t;
        triDepth[t] = (rotatedZ[i0] + rotatedZ[i1] + rotatedZ[i2]) / 3;
      }

      // Painter's algorithm sort back-to-front in place
      triOrder.sort((a, b) => triDepth[a] - triDepth[b]);
      const preset = LIGHTING_PRESETS[lightingId];
      const [lx, ly, lz] = preset.lightDir;
      const [tr, tg, tb] = preset.tint;
      const [br, bg, bb] = meshData.baseColor;

      for (let idx = 0; idx < triCount; idx++) {
        const t = triOrder[idx];
        const i0 = indices[t * 3];
        const i1 = indices[t * 3 + 1];
        const i2 = indices[t * 3 + 2];

        const ax = rotatedX[i1] - rotatedX[i0];
        const ay = rotatedY[i1] - rotatedY[i0];
        const az = rotatedZ[i1] - rotatedZ[i0];
        const bx = rotatedX[i2] - rotatedX[i0];
        const by = rotatedY[i2] - rotatedY[i0];
        const bz = rotatedZ[i2] - rotatedZ[i0];

        let nx = ay * bz - az * by;
        let ny = az * bx - ax * bz;
        let nz = ax * by - ay * bx;
        const nLen = Math.hypot(nx, ny, nz) || 1;
        nx /= nLen;
        ny /= nLen;
        nz /= nLen;

        // Backface culling when not in wireframe mode
        if (!wireframe && nz < -0.15) continue;

        const ndotl = Math.max(0, nx * lx + ny * ly + nz * lz);
        const rim = Math.pow(1 - Math.max(0, nz), 2) * preset.specular;
        const intensity = Math.min(1.15, preset.ambient + ndotl * 0.75 + rim);

        const r = Math.min(255, Math.round(tr * br * intensity));
        const g = Math.min(255, Math.round(tg * bg * intensity));
        const b = Math.min(255, Math.round(tb * bb * intensity));

        ctx.beginPath();
        ctx.moveTo(projectedX[i0], projectedY[i0]);
        ctx.lineTo(projectedX[i1], projectedY[i1]);
        ctx.lineTo(projectedX[i2], projectedY[i2]);
        ctx.closePath();

        if (wireframe) {
          ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, 0.72)`;
          ctx.lineWidth = 0.85;
          ctx.stroke();
        } else {
          ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
          ctx.fill();
        }
      }

      if (autoRotate && !dragRef.current.active && !document.hidden && isInViewport) {
        animId = window.requestAnimationFrame(renderFrame);
      }
    };

    const scheduleRender = () => {
      if (animId || document.hidden || !isInViewport) return;
      animId = window.requestAnimationFrame(renderFrame);
    };
    scheduleRenderRef.current = scheduleRender;

    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (!entry) return;
          isInViewport = entry.isIntersecting;
          if (isInViewport) {
            scheduleRender();
          } else if (animId) {
            window.cancelAnimationFrame(animId);
            animId = 0;
          }
        },
        { threshold: 0.01 },
      );
      observer.observe(canvas);
    }

    const onVisibilityChange = () => {
      if (document.hidden) {
        if (animId) {
          window.cancelAnimationFrame(animId);
          animId = 0;
        }
      } else {
        scheduleRender();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    scheduleRender();
    return () => {
      if (scheduleRenderRef.current === scheduleRender) {
        scheduleRenderRef.current = null;
      }
      observer?.disconnect();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (animId) {
        window.cancelAnimationFrame(animId);
      }
    };
  }, [meshData, wireframe, autoRotate, lightingId, zoom]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    dragRef.current = { active: true, lastX: e.clientX, lastY: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.lastX;
    const dy = e.clientY - dragRef.current.lastY;
    dragRef.current.lastX = e.clientX;
    dragRef.current.lastY = e.clientY;
    rotationRef.current.yaw += dx * 0.01;
    rotationRef.current.pitch = Math.max(
      -1.35,
      Math.min(1.35, rotationRef.current.pitch + dy * 0.01),
    );
    scheduleRenderRef.current?.();
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    dragRef.current.active = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    scheduleRenderRef.current?.();
  };

  return (
    <div className="flex flex-col rounded-2xl border border-white/10 bg-[#09090b] overflow-hidden shadow-[0_24px_80px_rgba(0,0,0,0.95)]">
      {/* Top Viewer Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-black/60 px-4 py-2.5">
        <div className="flex items-center gap-2 text-xs text-zinc-300">
          <Box className="w-4 h-4 text-white" />
          <span className="font-semibold text-white">معاينة المجسم 3D التفاعلية</span>
          {meshData && (
            <span className="rounded-md border border-white/10 bg-white/5 px-2 py-0.5 text-[11px] text-zinc-400">
              {meshData.vertexCount.toLocaleString('en-US')} رأس •{' '}
              {meshData.triangleCount.toLocaleString('en-US')} مثلث
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setWireframe((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
              wireframe
                ? 'border-white bg-white text-black'
                : 'border-white/15 bg-black text-zinc-200 hover:border-white/35'
            }`}
            title="تبديل عرض الشبكة الهندسية (Wireframe)"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>الشبكة الهندسية</span>
          </button>

          <button
            type="button"
            onClick={() => setAutoRotate((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
              autoRotate
                ? 'border-white/40 bg-white/15 text-white'
                : 'border-white/15 bg-black text-zinc-400 hover:border-white/35'
            }`}
          >
            <span>دوران تلقائي</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const keys: LightingPresetId[] = ['noir_studio', 'silver_rim', 'deep_contrast'];
              const next = keys[(keys.indexOf(lightingId) + 1) % keys.length];
              setLightingId(next);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-black px-2.5 py-1 text-xs text-zinc-200 hover:border-white/35"
            title="تبديل إضاءة الاستوديو"
          >
            <Sun className="w-3.5 h-3.5" />
            <span>{LIGHTING_PRESETS[lightingId].labelAr}</span>
          </button>

          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.2, Number((z + 0.15).toFixed(2))))}
            className="rounded-lg border border-white/15 bg-black p-1.5 text-zinc-200 hover:border-white/35"
            title="تكبير"
            aria-label="تكبير المجسم"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.15).toFixed(2))))}
            className="rounded-lg border border-white/15 bg-black p-1.5 text-zinc-200 hover:border-white/35"
            title="تصغير"
            aria-label="تصغير المجسم"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={handleResetCamera}
            className="rounded-lg border border-white/15 bg-black p-1.5 text-zinc-200 hover:border-white/35"
            title="إعادة ضبط الزاوية"
            aria-label="إعادة ضبط الزاوية"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Interactive 3D Orbit Canvas */}
      <div className="relative flex items-center justify-center bg-[#050507] min-h-[360px]">
        <canvas
          ref={canvasRef}
          width={680}
          height={440}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onWheel={(e) => {
            e.preventDefault();
            const delta = e.deltaY < 0 ? 0.1 : -0.1;
            setZoom((z) => Math.max(0.5, Math.min(2.2, Number((z + delta).toFixed(2)))));
          }}
          className="w-full max-w-[680px] h-[380px] cursor-grab active:cursor-grabbing touch-none select-none"
        />
        <div className="pointer-events-none absolute bottom-3 right-3 left-3 sm:left-auto text-center sm:text-right rounded-lg border border-white/10 bg-black/75 px-2.5 py-1 text-[11px] text-zinc-400">
          اسحب بالماوس أو اللمس لتدوير المجسم 360° • عجلة الماوس للتكبير
        </div>
        {promptLabel && (
          <div className="pointer-events-none absolute top-3 left-3 max-w-[65%] truncate rounded-lg border border-white/10 bg-black/75 px-2.5 py-1 text-[11px] text-zinc-300">
            {promptLabel}
          </div>
        )}
      </div>
    </div>
  );
};
