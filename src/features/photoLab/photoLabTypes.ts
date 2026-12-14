/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Strict TypeScript domain contracts for NL PhotoLab (`/photo-lab`).
 */

import type { BgEngineId } from '../bgRe/bgReTypes';

export type PhotoLabToolId =
  | 'bg_remove'
  | 'subject_mask'
  | 'ai_edit'
  | 'ai_expand'
  | 'ai_upscale'
  | 'ai_generate'
  | 'web_search';

export type PhotoLabWorkspaceMode = 'split' | 'canvas' | 'ai';

export type PhotoLabLocale = 'en' | 'ar';

export type PhotoLabBgEngineId = BgEngineId;

export type PhotoLabEditModelId =
  | 'flux_fill_inpaint'
  | 'magic_eraser_object'
  | 'ic_light_relight'
  | 'ddcolor_colorizer';

export type PhotoLabUpscaleModelId =
  | 'finegrain_enhancer'
  | 'seedvr2_3b'
  | 'codeformer';

export type PhotoLabGenerateModelId =
  | 'flux_schnell'
  | 'flux_dev'
  | 'sdxl_lightning'
  | 'ideogram_v3'
  | 'qwen_image';

export type PhotoLabAspectRatio =
  | '1:1'
  | '16:9'
  | '9:16'
  | '4:3'
  | '3:4'
  | '3:2'
  | '2:3'
  | '21:9'
  | '4:5'
  | '5:4';

export type PhotoLabWebAssetKind = 'photo' | 'icon';

export interface PhotoLabAssetItem {
  id: string;
  dataUrl: string;
  blob?: Blob;
  width: number;
  height: number;
  label: string;
  sourceTool: PhotoLabToolId | 'upload';
  attributionText?: string;
  mimeType: string;
  createdAt: number;
}

export interface PhotoLabWebSearchItem {
  kind: PhotoLabWebAssetKind;
  prefix?: string;
  name?: string;
  title: string;
  creator: string;
  licence: string;
  licenceUrl: string;
  source: string;
  provider: string;
  url: string;
  thumbUrl: string;
  width?: number;
  height?: number;
  attributionText: string;
}

export interface PhotoLabWebSearchResponse {
  ok: boolean;
  kind: PhotoLabWebAssetKind;
  query: string;
  translatedQuery: string;
  didTranslate: boolean;
  page: number;
  pageSize: number;
  total: number;
  hasMore: boolean;
  items: PhotoLabWebSearchItem[];
}

export interface PhotoLabProgressState {
  active: boolean;
  tool: PhotoLabToolId | null;
  percent: number;
  stage: string;
}

export type PhotoCraftEngineStatus =
  | 'probing'
  | 'ready'
  | 'not_built'
  | 'unreachable';

export interface PhotoLabToolMeta {
  id: PhotoLabToolId;
  index: string;
  labelEn: string;
  labelAr: string;
  shortEn: string;
  shortAr: string;
  requiresImage: boolean;
}

export const PHOTOLAB_TOOLS: readonly PhotoLabToolMeta[] = [
  {
    id: 'bg_remove',
    index: '01',
    labelEn: 'Background Remove',
    labelAr: 'إزالة الخلفية',
    shortEn: 'Cutout',
    shortAr: 'تفريغ',
    requiresImage: true,
  },
  {
    id: 'subject_mask',
    index: '02',
    labelEn: 'Auto Subject Mask',
    labelAr: 'قناع العنصر التلقائي',
    shortEn: 'Mask',
    shortAr: 'قناع',
    requiresImage: true,
  },
  {
    id: 'ai_edit',
    index: '03',
    labelEn: 'AI Inpaint & Edit',
    labelAr: 'تعديل وملء بالذكاء',
    shortEn: 'Edit',
    shortAr: 'تعديل',
    requiresImage: true,
  },
  {
    id: 'ai_expand',
    index: '04',
    labelEn: 'Generative Expand',
    labelAr: 'توسيع الإطار التوليدي',
    shortEn: 'Expand',
    shortAr: 'توسيع',
    requiresImage: true,
  },
  {
    id: 'ai_upscale',
    index: '05',
    labelEn: 'Upscale & Restore',
    labelAr: 'تكبير وترميم الدقة',
    shortEn: 'Upscale',
    shortAr: 'تكبير',
    requiresImage: true,
  },
  {
    id: 'ai_generate',
    index: '06',
    labelEn: 'Text-to-Image',
    labelAr: 'توليد من النص',
    shortEn: 'Generate',
    shortAr: 'توليد',
    requiresImage: false,
  },
  {
    id: 'web_search',
    index: '07',
    labelEn: 'Openverse & Icons',
    labelAr: 'صور وأيقونات الويب',
    shortEn: 'Web',
    shortAr: 'ويب',
    requiresImage: false,
  },
];

export const PHOTOLAB_ASPECT_RATIOS: readonly {
  id: PhotoLabAspectRatio;
  label: string;
  width: number;
  height: number;
}[] = [
  { id: '1:1', label: '1:1', width: 1024, height: 1024 },
  { id: '16:9', label: '16:9', width: 1344, height: 768 },
  { id: '9:16', label: '9:16', width: 768, height: 1344 },
  { id: '4:3', label: '4:3', width: 1152, height: 896 },
  { id: '3:4', label: '3:4', width: 896, height: 1152 },
  { id: '3:2', label: '3:2', width: 1216, height: 832 },
  { id: '2:3', label: '2:3', width: 832, height: 1216 },
  { id: '21:9', label: '21:9', width: 1536, height: 640 },
  { id: '4:5', label: '4:5', width: 896, height: 1120 },
  { id: '5:4', label: '5:4', width: 1120, height: 896 },
];
