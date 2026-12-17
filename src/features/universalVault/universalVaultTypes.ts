/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Types for the Universal Hugging Face Archive System (Soft-Delete + Admin Hard-Delete).
 */

export type UniversalVaultCategory =
  | 'images'
  | 'tts'
  | 'audio'
  | 'chat'
  | 'uploads'
  | 'tools'
  | 'searches'
  | 'prompts'
  | 'calls'
  | 'activity'
  | 'profiles';

export type UniversalVaultTool =
  | 'aiImages'
  | 'txtToAudio'
  | 'chat'
  | 'bgRe'
  | 'sub'
  | 'converter'
  | 'vidEdit'
  | 'audioEdit'
  | 'design'
  | 'search'
  | 'poetry'
  | 'quran'
  | 'cinema'
  | 'books'
  | 'manga'
  | 'call'
  | 'anime'
  | 'cartoon'
  | 'sharat'
  | 'noir'
  | 'commercials'
  | 'tv'
  | 'games'
  | 'music'
  | 'radio'
  | 'audiobooks'
  | 'art'
  | 'magazines'
  | 'retro'
  | 'xp'
  | 'navigation'
  | 'aiVideo'
  | 'voiceCloning'
  | 'vocalRemover'
  | 'aiMusic'
  | 'aiStyleLab'
  | 'profileAvatar';

export interface UniversalVaultRecord {
  id: string;
  userKey: string;
  isGuest: boolean;
  adminOnly?: boolean;
  authorName: string;
  authorEmail?: string;
  category: UniversalVaultCategory;
  tool: UniversalVaultTool;
  title: string;
  summary: string;
  payload?: Record<string, unknown>;
  filePath?: string;
  fileUrl?: string;
  audioFilePath?: string;
  audioFileUrl?: string;
  mimeType?: string;
  audioMimeType?: string;
  fileSizeBytes?: number;
  audioFileSizeBytes?: number;
  createdAt: number;
  updatedAt: number;
  deletedByUser: boolean;
  deletedAt: number | null;
  deletedByKey?: string;
  claimedFromGuestKey?: string;
}

export interface UniversalVaultUserProfile {
  userKey: string;
  userId?: string;
  displayName: string;
  email?: string;
  isGuest: boolean;
  firstSeenAt: number;
  lastSeenAt: number;
  locale?: string;
  linkedGuestKeys?: string[];
  claimedByUserKey?: string;
  claimedAt?: number;
  counts?: Partial<Record<UniversalVaultCategory, number>>;
}

export interface PreStagedUploadResult {
  uploadId: string;
  vaultPath?: string;
  fileUrl?: string;
  fingerprint: string;
  metadataOnly?: boolean;
}

export interface AdminArchiveFilters {
  category?: UniversalVaultCategory | 'all';
  tool?: UniversalVaultTool | 'all';
  status?: 'all' | 'active' | 'deleted';
  userType?: 'all' | 'registered' | 'guest';
  userKey?: string;
  q?: string;
  limit?: number;
  offset?: number;
}

export interface PoetryAutomationLogItem {
  poemId: string;
  title: string;
  poetName: string;
  preset: string;
  status: 'generated_verified' | 'skipped_existing' | 'failed' | 'rate_limited';
  verifiedInHf: boolean;
  hfPath?: string;
  fileSizeBytes?: number;
  sizeBytes?: number;
  charCount?: number;
  detail?: string;
  ts: number;
  timestamp?: number;
}

export interface PoetryAutomationQueueItem {
  index: number;
  poemId?: string;
  title: string;
  poetName: string;
  eraName?: string;
  estimatedChars: number;
}

export interface PoetryAutomationTelemetry {
  archivedCount: number;
  totalTargetCount: number;
  remainingCount: number;
  progressPercent: number;
  totalBytesArchived: number;
  totalCharsArchived: number;
  poemsPerMinute: number;
  queuePreview: PoetryAutomationQueueItem[];
  recentLogs: PoetryAutomationLogItem[];
}

export type PoetryAutomationPhase =
  | 'idle'
  | 'running'
  | 'cooldown'
  | 'waiting_daily_reset'
  | 'rate_limited_backoff'
  | 'completed_catalog';

export interface PoetryAutomationState {
  enabled: boolean;
  dailyLimit: number;
  cooldownSeconds: number;
  resetUtcHour: number;
  todayDateKey: string;
  generatedTodayCount: number;
  skippedTodayCount: number;
  failedTodayCount: number;
  totalVerifiedArchived: number;
  totalBytesArchived?: number;
  totalCharsArchived?: number;
  cursorIndex: number;
  phase: PoetryAutomationPhase;
  lastRunAt: number | null;
  nextAllowedRunAt: number | null;
  nextDailyResetAt: number;
  lastError: string | null;
  recentLogs: PoetryAutomationLogItem[];
}

export const UNIVERSAL_TOOL_LABELS_AR: Readonly<Record<UniversalVaultTool, string>> = {
  aiImages: 'صور الذكاء الاصطناعي',
  txtToAudio: 'تحويل النص لصوت',
  chat: 'المحادثة الذكية',
  bgRe: 'إزالة الخلفية',
  sub: 'استوديو الترجمة والكلمات',
  converter: 'محول الملفات',
  vidEdit: 'مونتاج الفيديو',
  audioEdit: 'هندسة الصوت',
  design: 'استوديو التصميم',
  search: 'البحث العام',
  poetry: 'الشعر العربي',
  quran: 'القرآن الكريم',
  cinema: 'السينما',
  books: 'المكتبة والكتب',
  manga: 'المانجا والويب-تون',
  call: 'المكالمات الصوتية الذكية',
  anime: 'الأنمي',
  cartoon: 'الكرتون',
  sharat: 'الشارات الكلاسيكية',
  noir: 'سينما النوار',
  commercials: 'إعلانات الزمن الجميل',
  tv: 'التلفزيون الكلاسيكي',
  games: 'الألعاب',
  music: 'الموسيقى',
  radio: 'راديو العالم الحي',
  audiobooks: 'الكتب الصوتية',
  art: 'متحف الفن',
  magazines: 'المجلات المصورة',
  retro: 'عالم ريترو',
  xp: 'ويندوز XP',
  navigation: 'التنقل داخل المنصة',
  aiVideo: 'استوديو الفيديو الذكي',
  voiceCloning: 'استوديو استنساخ الصوت',
  vocalRemover: 'استوديو فصل وتنقية الصوت',
  aiMusic: 'استوديو التأليف الموسيقي والغناء',
  aiStyleLab: 'مختبر الهوية والأزياء والتجميل',
  profileAvatar: 'صور البروفايل',
};

export const UNIVERSAL_CATEGORY_LABELS_AR: Readonly<Record<UniversalVaultCategory, string>> = {
  images: 'الصور المولّدة',
  tts: 'الصوتيات (TTS)',
  audio: 'المسارات الصوتية المفصولة',
  chat: 'المحادثات',
  uploads: 'الملفات المرفوعة',
  tools: 'مخرجات الأدوات',
  searches: 'عمليات البحث',
  prompts: 'البرومبتات المحفوظة',
  calls: 'تسجيلات المكالمات (أدمن)',
  activity: 'سجل النشاط العام (أدمن)',
  profiles: 'صور البروفايل',
};
