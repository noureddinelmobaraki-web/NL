import type React from 'react';

export type ConverterToolCategory =
  | 'media'
  | 'pdf'
  | 'data'
  | 'code'
  | 'security'
  | 'text'
  | 'color'
  | 'time'
  | 'finance';

export type ConverterToolKind = 'transform' | 'custom';

export interface ToolOptionField {
  key: string;
  label: string;
  type: 'select' | 'boolean' | 'number' | 'text';
  defaultValue: string | boolean | number;
  options?: Array<{ value: string; label: string }>;
  placeholder?: string;
  min?: number;
  max?: number;
}

export interface TransformToolResult {
  output: string;
  meta?: string;
  error?: string;
  swatchHex?: string;
  downloadName?: string;
  downloadMime?: string;
}

export interface TransformToolModule {
  run: (
    input: string,
    options: Record<string, string | boolean | number>
  ) => Promise<TransformToolResult> | TransformToolResult;
}

export type PdfStudioSubMode = 'merge' | 'split' | 'rotate' | 'watermark' | 'images-to-pdf';

export interface PdfStudioInitialAction {
  subMode: PdfStudioSubMode;
  pageRange?: string;
  degrees?: 90 | 180 | 270;
  watermarkText?: string;
  opacity?: number;
  title?: string;
  author?: string;
  stripMetadata?: boolean;
  pageSize?: 'auto' | 'a4' | 'letter';
  autoStart?: boolean;
}

export interface ZipArchiveInitialAction {
  subMode: 'inspect' | 'create';
  compressionLevel?: 1 | 6 | 9;
  archiveName?: string;
  autoStart?: boolean;
}

export interface CustomToolPanelProps {
  initialInput?: string;
  initialOptions?: Record<string, string | boolean | number>;
  initialFiles?: File[];
  initialPdfAction?: PdfStudioInitialAction | null;
  initialZipAction?: ZipArchiveInitialAction | null;
  onResultReady?: (summary: string) => void;
  onClose?: () => void;
}

export interface ConverterToolDefinition {
  id: string;
  name: string;
  shortName: string;
  category: ConverterToolCategory;
  kind: ConverterToolKind;
  description: string;
  keywords: string[];
  iconName: string;
  badge?: string;
  fileExtensions?: string[];
  inputPlaceholder?: string;
  sampleInput?: string;
  defaultOptions?: Record<string, string | boolean | number>;
  optionFields?: ToolOptionField[];
  allowEmptyInput?: boolean;
  swapOptionKey?: string;
  swapMap?: Record<string, string>;
  loadTransform?: () => Promise<TransformToolModule>;
  loadCustomComponent?: () => Promise<{ default: React.ComponentType<CustomToolPanelProps> }>;
}
