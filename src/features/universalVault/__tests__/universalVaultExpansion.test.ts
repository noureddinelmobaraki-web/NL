/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  beginCallArchiveSession,
  appendCallArchiveTurn,
  appendCallArchivePageVisit,
  finalizeCallArchiveSession,
  getActiveCallArchiveTurnsForTests,
  resetCallArchiveRecorderForTests,
} from '../../call/callArchiveRecorder';
import {
  getQueuedActivityCountForTests,
  resetVaultActivityQueueForTests,
  setVaultActivityUser,
  trackVaultActivity,
  flushVaultActivityQueue,
} from '../vaultActivityQueue';

describe('Universal HF Archive Expansion — Privacy, Activity Queue, Call Archiver & SPA Routing', () => {
  beforeEach(() => {
    resetVaultActivityQueueForTests();
    resetCallArchiveRecorderForTests();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    resetVaultActivityQueueForTests();
    resetCallArchiveRecorderForTests();
  });

  it('enforces Admin-Only isolation and retry safeguards in cloudflare/worker.js', () => {
    const workerSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'cloudflare/worker.js'),
      'utf8',
    );

    expect(workerSrc).toContain('UNIVERSAL_ADMIN_RESTRICTED_CATEGORIES = new Set(["calls", "activity"])');
    expect(workerSrc).toContain('UNIVERSAL_ADMIN_RESTRICTED_PATH_RE');
    expect(workerSrc).toMatch(/commitFilesToHfArchiveAttempt/);
    expect(workerSrc).toMatch(/lastResult\.status === 409[\s\S]*429[\s\S]*502[\s\S]*503[\s\S]*504/);

    const historyStart = workerSrc.indexOf('async function handleUniversalVaultHistory');
    const historyEnd = workerSrc.indexOf('async function performUniversalSoftDelete');
    const historyBlock = workerSrc.slice(historyStart, historyEnd);
    expect(historyBlock).toContain('UNIVERSAL_ADMIN_RESTRICTED_CATEGORIES.has(categoryParam)');
    expect(historyBlock).toContain('item.adminOnly !== true');
    expect(historyBlock).toContain('!UNIVERSAL_ADMIN_RESTRICTED_CATEGORIES.has(item.category)');

    const fileStart = workerSrc.indexOf('async function handleUniversalVaultFile');
    const fileEnd = workerSrc.indexOf('async function handleUniversalVaultAdminAll');
    const fileBlock = workerSrc.slice(fileStart, fileEnd);
    expect(fileBlock).toContain('const isAdminRestrictedFile = UNIVERSAL_ADMIN_RESTRICTED_PATH_RE.test(rawPath)');
    expect(fileBlock).toContain('if (isAdminRestrictedFile && !isAuthorizedPoemAudioAdmin(request, env))');
    expect(fileBlock).toContain('!isAdminRestrictedFile');
    expect(fileBlock).toContain('"private, no-store, no-cache"');

    const purgeStart = workerSrc.indexOf('async function handleUniversalVaultAdminPurge');
    const purgeBlock = workerSrc.slice(purgeStart, purgeStart + 3500);
    expect(purgeBlock).toContain('providedAudioFilePath');
    expect(purgeBlock).toContain('audioFilePath');
  });

  it('registers /admin/* SPA deep-link routing in public/_redirects and public/404.html', () => {
    const redirects = fs.readFileSync(
      path.resolve(process.cwd(), 'public/_redirects'),
      'utf8',
    );
    const html404 = fs.readFileSync(
      path.resolve(process.cwd(), 'public/404.html'),
      'utf8',
    );

    expect(redirects).toMatch(/\/admin\/\*/);
    expect(html404).toMatch(/admin:\s*1/);
  });

  it('deduplicates rapid identical activity events, flushes at 10 events, and uses keepalive on flush', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => {
        return new Response(JSON.stringify({ ok: true, item: { id: 'act_1' } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      });
    fetchSpy.mockClear();

    setVaultActivityUser({ id: 'user_123', email: 'viewer@example.com' });

    // Duplicate event within 2s should collapse to 1 queued entry
    trackVaultActivity({
      domain: 'cinema',
      tool: 'cinema',
      action: 'open_cinema',
      title: 'Inception',
      itemId: 'movie_27205',
    });
    trackVaultActivity({
      domain: 'cinema',
      tool: 'cinema',
      action: 'open_cinema',
      title: 'Inception',
      itemId: 'movie_27205',
    });
    expect(getQueuedActivityCountForTests()).toBe(1);

    // Push 9 more distinct events -> hits threshold 10 and auto-flushes
    for (let i = 1; i <= 9; i += 1) {
      trackVaultActivity({
        domain: 'music_books',
        tool: 'books',
        action: 'open_book',
        title: `Book #${i}`,
        itemId: `book_${i}`,
      });
    }

    // Queue immediately drained on threshold flush
    expect(getQueuedActivityCountForTests()).toBe(0);
    await vi.waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(1));

    const [, firstInit] = fetchSpy.mock.calls[0];
    expect(typeof firstInit?.body).toBe('string');
    const parsed1 = JSON.parse(firstInit?.body as string);
    expect(parsed1.category).toBe('activity');
    expect(parsed1.adminOnly).toBe(true);
    expect(parsed1.fileJson?.events).toHaveLength(10);

    // Explicit keepalive flush check
    trackVaultActivity({
      domain: 'games',
      tool: 'games',
      action: 'play_game',
      title: 'Pac-Man',
      itemId: 'pacman',
    });
    expect(getQueuedActivityCountForTests()).toBe(1);
    const flushed = await flushVaultActivityQueue({ keepalive: true });
    expect(flushed).toBe(1);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    const [, secondInit] = fetchSpy.mock.calls[1];
    expect(secondInit?.keepalive).toBe(true);
  });

  it('archives completed voice call turns & visited pages safely even without MediaRecorder audio', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => {
        return new Response(JSON.stringify({ ok: true, item: { id: 'call_1' } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      });
    fetchSpy.mockClear();

    const callId = beginCallArchiveSession({
      voice: 'Puck',
      personaMode: true,
      initialPage: 'call',
    });
    expect(callId).toMatch(/^call_/);

    appendCallArchiveTurn({ role: 'user', text: 'افتح صفحة الأفلام من فضلك' });
    appendCallArchiveTurn({
      role: 'tool',
      toolName: 'control_nl_site',
      toolArgs: { action: 'navigate', target: 'cinema' },
      toolResult: 'ok',
    });
    appendCallArchivePageVisit('cinema', 'Cinema');
    appendCallArchiveTurn({ role: 'assistant', text: 'تم فتح صفحة الأفلام.' });

    expect(getActiveCallArchiveTurnsForTests()).toHaveLength(3);

    await finalizeCallArchiveSession('user_ended');
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    const [, init] = fetchSpy.mock.calls[0];
    const fd = init?.body as FormData;
    expect(fd).toBeInstanceOf(FormData);
    expect(fd.get('id')).toBe(callId);
    expect(fd.get('category')).toBe('calls');
    expect(fd.get('tool')).toBe('call');
    expect(fd.get('adminOnly')).toBe('true');
    expect(fd.get('file')).toBeInstanceOf(Blob);
    // Zero Unicode emojis or banned provider names inside callArchiveRecorder
    const recorderSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/features/call/callArchiveRecorder.ts'),
      'utf8',
    );
    expect(recorderSrc).not.toMatch(/Google|Gemini|Live API|Cloudflare/);
  });
});
