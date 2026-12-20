/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Bridges `<nl_action>` payloads emitted by Elohim Concierge into NL's unified
 * `AgentActionDispatcher` and `executePageCommand` bus (`ackTimeoutMs: 9000`).
 */

import type { PageId } from '../../context/navigationController';
import {
  AgentActionDispatcher,
  closeGlobalSearch,
  openGlobalSearch,
  type AgentExecutionResult,
  type ControlNlSiteArgs,
} from '../agentControl';
import { executePageCommand } from '../agentControl/pageCapabilityRegistry';
import { resolveCanonicalPageTarget } from '../agentControl/pageRegistry';

export interface ElohimActionHost {
  getCurrentPage: () => PageId;
  navigateTo: (page: PageId, cinemaTab?: 'movies' | 'series') => void;
  openLiquidGlass: (mode?: 'orbs' | 'books' | 'audiobooks' | 'sun' | 'video') => void;
  openArt: (tab?: 'photos' | 'drawings' | 'avatars') => void;
  setArtTab: (tab: 'photos' | 'drawings' | 'avatars') => void;
  openProfile: () => void;
  returnToWelcome: () => void;
  isPageHiddenByAdmin?: (pageId: string, opts?: { liquidGlassMode?: string }) => boolean;
  onDismissForNavigation: () => void;
}

export interface ElohimActionRunResult {
  ok: boolean;
  navigated: boolean;
  statusText: string;
  result?: AgentExecutionResult;
}

const TARGET_LABELS_DARIJA: Readonly<Record<string, string>> = {
  home: 'الصفحة الرئيسية',
  cinema: 'السينما',
  movies: 'الأفلام',
  series: 'المسلسلات',
  anime: 'الأنمي',
  cartoon: 'الكرتون',
  sharat: 'الشارات',
  noir: 'سينما النوار',
  commercials: 'الإشهارات',
  art: 'المعرض الفني',
  magazines: 'المجلات',
  manga: 'المانجا',
  poetry: 'الشعر',
  quran: 'القرآن الكريم',
  tv: 'التلفزة المباشرة',
  games: 'الألعاب',
  music: 'الموسيقى',
  music_battle: 'معركة الموسيقى',
  radio: 'الراديو',
  earth: 'خريطة الأرض',
  room: 'غرفة NL',
  liquid_glass: 'بوابة الكريستال',
  books: 'الكتب',
  audiobooks: 'الكتب الصوتية',
  albums: 'الألبومات',
  videos: 'الفيديوهات',
  retro: 'عالم الريترو',
  xp: 'نظام XP',
  accounts: 'الحسابات',
  chat: 'المحادثة الذكية',
  ai_images: 'استوديو الصور',
  photo_lab: 'مختبر الصور',
  ai_video: 'استوديو الفيديو',
  voice_cloning: 'استنساخ الصوت',
  vocal_remover: 'عزل الصوت',
  ai_music: 'استوديو الموسيقى الذكي',
  ai_style_lab: 'مختبر الأنماط',
  sub: 'الترجمة',
  txt_to_audio: 'النص إلى صوت',
  bg_re: 'إزالة الخلفية',
  converter: 'محوّل الملفات',
  call: 'المكالمة الصوتية',
  video_lab: 'استوديو المونتاج',
  audio_lab: 'استوديو الصوت',
  design_lab: 'استوديو التصميم',
  motion_lab: 'استوديو الموشن',
  vector_lab: 'استوديو الفيكتور',
  pdf_lab: 'استوديو PDF',
  deck_lab: 'العروض التقديمية',
  sheet_lab: 'الجداول',
  word_lab: 'المستندات',
  cad_lab: 'التصميم الهندسي',
  '3d_lab': 'استوديو ثلاثي الأبعاد',
};

function normalizeTargetKey(raw?: string): string {
  return (raw || '')
    .trim()
    .toLowerCase()
    .replace(/^\/+/, '')
    .replace(/[\s-]+/g, '_');
}

export function getDarijaActionStatus(args: ControlNlSiteArgs): string {
  const key = normalizeTargetKey(args.target);
  const label = TARGET_LABELS_DARIJA[key];

  if (args.action === 'open_search' || args.action === 'type_and_search') {
    return args.query ? `كنقلّب ليك على "${args.query}"...` : 'كنفتح ليك البحث الشامل...';
  }
  if (args.action === 'cinema_play') {
    return args.query ? `كنجهّز ليك "${args.query}" فالسينما...` : 'كنفتح ليك السينما...';
  }
  if (args.action === 'page_command' || args.action === 'execute_command') {
    if (key === 'quran') return 'كنشغّل ليك التلاوة فصفحة القرآن...';
    if (key === 'radio') return 'كنشغّل ليك محطة الراديو...';
    if (key === 'music') return 'كنجهّز ليك الموسيقى...';
    return label ? `كننفّذ الطلب ديالك فـ ${label}...` : 'كننفّذ الطلب ديالك...';
  }
  if (label) {
    return `كنفتح ليك ${label}...`;
  }
  return 'كنوجّهك دابا...';
}

function waitAbortable(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = window.setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      window.clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

const NAVIGATION_ACTIONS = new Set<ControlNlSiteArgs['action']>([
  'navigate',
  'cinema_play',
  'open_search',
  'type_and_search',
  'page_command',
  'execute_command',
  'run_macro',
]);

export async function runElohimAction(
  args: ControlNlSiteArgs,
  host: ElohimActionHost,
  signal?: AbortSignal,
): Promise<ElohimActionRunResult> {
  const statusText = getDarijaActionStatus(args);
  const shouldDismiss = NAVIGATION_ACTIONS.has(args.action);

  // Brief deliberate 220ms hold so the user reads Elohim's Darija status before handoff
  await waitAbortable(220, signal);

  const dispatcher = new AgentActionDispatcher({
    getCurrentPage: host.getCurrentPage,
    getIsCallOpen: () => false,
    isCallSessionActive: () => false,
    minimizeCallToFloating: () => {},
    navigateTo: host.navigateTo,
    openLiquidGlass: host.openLiquidGlass,
    openArt: host.openArt,
    setArtTab: host.setArtTab,
    openProfile: host.openProfile,
    returnToWelcome: host.returnToWelcome,
    openGlobalSearch: (query) => openGlobalSearch(query),
    closeGlobalSearch: () => closeGlobalSearch(),
    isPageHiddenByAdmin: host.isPageHiddenByAdmin,
  });

  if (shouldDismiss) {
    host.onDismissForNavigation();
  }

  // Explicit 9000ms ack-timeout handoff for lazy-mounted page commands
  if (
    (args.action === 'page_command' || args.action === 'execute_command') &&
    args.target &&
    args.command
  ) {
    const resolved = resolveCanonicalPageTarget(args.target);
    if (resolved) {
      await dispatcher.dispatch({ action: 'navigate', target: args.target }, signal);
    }
    const ack = await executePageCommand(
      args.target,
      args.command,
      args.params,
      { ackTimeoutMs: 9000, signal },
    );
    return {
      ok: ack.ok,
      navigated: shouldDismiss,
      statusText: ack.ok ? statusText : 'ما قدرتش ننفّذ الأمر دابا، جرب مرة أخرى.',
      result: {
        ok: ack.ok,
        action: args.action,
        resolvedTarget: args.target,
        message: ack.message,
        data: ack.data,
        errorCode: ack.errorCode,
      },
    };
  }

  const result = await dispatcher.dispatch(args, signal);
  return {
    ok: result.ok,
    navigated: shouldDismiss && result.ok,
    statusText: result.ok ? statusText : 'هاد القسم ما متوفرش دابا.',
    result,
  };
}
