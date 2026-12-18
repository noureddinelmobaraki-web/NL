/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Admin-Only Dual-Track Voice Call Audio & Transcript Archiver.
 * - Mixes user microphone stream (16 kHz) + assistant output stream (24 kHz) via dedicated AudioContext.
 * - Encodes low-bitrate (~24 kbps) Opus/WebM (with MP4/OGG fallback) capped safely at 7 MB.
 * - Accumulates timestamped user/assistant turns, tool calls, and visited site pages.
 * - Saves transcript JSON + companion audio binary to Hugging Face (`category: 'calls'`, `adminOnly: true`).
 * - Falls back gracefully to transcript-only when MediaRecorder is unavailable or audio exceeds cap.
 */

import { recordUniversalVaultItem } from '../universalVault/universalVaultClient';

export interface CallArchiveTurn {
  ts: number;
  offsetMs: number;
  role: 'user' | 'assistant' | 'tool';
  text?: string;
  toolName?: string;
  toolArgs?: Record<string, unknown>;
  toolResult?: string;
}

export interface CallArchivePageVisit {
  ts: number;
  page: string;
  title?: string;
}

export interface CallRecorderUserIdentity {
  id?: string | null;
  email?: string | null;
  user_metadata?: Record<string, unknown> | null;
}

interface ActiveCallArchiveSession {
  callId: string;
  startedAt: number;
  voice: string;
  personaMode: boolean;
  turns: CallArchiveTurn[];
  pagesVisited: CallArchivePageVisit[];
  audioCaptured: boolean;
  audioTruncated: boolean;
  audioMimeType: string;
  audioChunks: Blob[];
  audioBytes: number;
  recorder: MediaRecorder | null;
  mixCtx: AudioContext | null;
  finalized: boolean;
  checkpointSentAt: number;
}

const MAX_CALL_AUDIO_BYTES = 7 * 1024 * 1024; // Keep well below 8 MB dataset cap
const PREFERRED_AUDIO_MIMES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/ogg;codecs=opus',
  'audio/mp4',
];

let activeSession: ActiveCallArchiveSession | null = null;
let currentUser: CallRecorderUserIdentity | null = null;
let pagehideAttached = false;

function selectSupportedAudioMime(): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return '';
  }
  for (const mime of PREFERRED_AUDIO_MIMES) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) {
        return mime;
      }
    } catch {
      /* ignore unsupported check */
    }
  }
  return '';
}

function attachPagehideListener(): void {
  if (pagehideAttached || typeof window === 'undefined') return;
  pagehideAttached = true;

  window.addEventListener('pagehide', () => {
    if (!activeSession || activeSession.finalized) return;
    const durSec = Math.max(0, Math.round((Date.now() - activeSession.startedAt) / 1000));
    if (activeSession.turns.length === 0 && durSec < 3) return;
    sendTranscriptCheckpoint(activeSession, 'pagehide', true);
  });
}

function buildArchivePayload(session: ActiveCallArchiveSession, endReason: string, endedAt: number) {
  const durationSec = Math.max(0, Math.round((endedAt - session.startedAt) / 1000));
  const doc = {
    callId: session.callId,
    startedAt: session.startedAt,
    endedAt,
    durationSec,
    endReason,
    voice: session.voice,
    personaMode: session.personaMode,
    audioCaptured: session.audioCaptured,
    audioTruncated: session.audioTruncated,
    turns: session.turns,
    pagesVisited: session.pagesVisited,
  };

  const firstUserTurn = session.turns.find((t) => t.role === 'user' && t.text)?.text || '';
  const summaryParts = [
    `المدة ${durationSec}ث`,
    `${session.turns.length} مقاطع`,
    firstUserTurn ? firstUserTurn.slice(0, 120) : '',
  ].filter(Boolean);

  return {
    doc,
    durationSec,
    title: `مكالمة صوتية · ${new Intl.DateTimeFormat('ar-EG', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(session.startedAt))}`,
    summary: summaryParts.join(' · ').slice(0, 400),
    payload: {
      durationSec,
      endReason,
      voice: session.voice,
      personaMode: session.personaMode,
      turnCount: session.turns.length,
      audioCaptured: session.audioCaptured,
      audioTruncated: session.audioTruncated,
      pagesVisited: session.pagesVisited.slice(-12),
    },
  };
}

function sendTranscriptCheckpoint(
  session: ActiveCallArchiveSession,
  endReason: string,
  keepalive: boolean,
): void {
  const now = Date.now();
  if (now - session.checkpointSentAt < 2000 && !keepalive) return;
  session.checkpointSentAt = now;

  const built = buildArchivePayload(session, endReason, now);
  void recordUniversalVaultItem({
    user: currentUser,
    id: session.callId,
    category: 'calls',
    tool: 'call',
    adminOnly: true,
    title: built.title,
    summary: built.summary,
    fileName: `${session.callId}.json`,
    mimeType: 'application/json',
    fileJson: built.doc,
    payload: built.payload,
    keepalive,
  });
}

export function setCallRecorderUser(user: CallRecorderUserIdentity | null): void {
  currentUser = user ?? null;
}

export function beginCallArchiveSession(opts: {
  voice: string;
  personaMode: boolean;
  initialPage?: string;
}): string {
  attachPagehideListener();
  const startedAt = Date.now();
  const rand = Math.random().toString(36).slice(2, 8);
  const callId = `call_${startedAt}_${rand}`;

  activeSession = {
    callId,
    startedAt,
    voice: opts.voice,
    personaMode: opts.personaMode,
    turns: [],
    pagesVisited: opts.initialPage
      ? [{ ts: startedAt, page: opts.initialPage, title: opts.initialPage }]
      : [],
    audioCaptured: false,
    audioTruncated: false,
    audioMimeType: '',
    audioChunks: [],
    audioBytes: 0,
    recorder: null,
    mixCtx: null,
    finalized: false,
    checkpointSentAt: 0,
  };
  return callId;
}

export function attachCallAudioStreamsForArchive(streams: {
  micStream: MediaStream | null;
  outputStream: MediaStream | null;
}): void {
  const session = activeSession;
  if (!session || session.finalized || session.recorder) return;
  if (typeof window === 'undefined' || typeof MediaRecorder === 'undefined') return;

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;

  const hasMic = Boolean(streams.micStream && streams.micStream.getAudioTracks().length > 0);
  const hasOut = Boolean(streams.outputStream && streams.outputStream.getAudioTracks().length > 0);
  if (!hasMic && !hasOut) return;

  let mixCtx: AudioContext | null = null;
  try {
    mixCtx = new AudioCtx();
    const dest = mixCtx.createMediaStreamDestination();

    if (hasMic && streams.micStream) {
      const micSource = mixCtx.createMediaStreamSource(streams.micStream);
      const micGain = mixCtx.createGain();
      micGain.gain.value = 1;
      micSource.connect(micGain);
      micGain.connect(dest);
    }
    if (hasOut && streams.outputStream) {
      const outSource = mixCtx.createMediaStreamSource(streams.outputStream);
      const outGain = mixCtx.createGain();
      outGain.gain.value = 1;
      outSource.connect(outGain);
      outGain.connect(dest);
    }

    const chosenMime = selectSupportedAudioMime();
    const options: MediaRecorderOptions = { audioBitsPerSecond: 24000 };
    if (chosenMime) options.mimeType = chosenMime;

    const recorder = new MediaRecorder(dest.stream, options);
    session.mixCtx = mixCtx;
    session.recorder = recorder;
    session.audioMimeType = recorder.mimeType || chosenMime || 'audio/webm';
    session.audioCaptured = true;

    recorder.ondataavailable = (ev: BlobEvent) => {
      if (!ev.data || ev.data.size === 0) return;
      if (session.audioBytes + ev.data.size > MAX_CALL_AUDIO_BYTES) {
        session.audioTruncated = true;
        try {
          if (recorder.state === 'recording') {
            recorder.stop();
          }
        } catch {
          /* ignore */
        }
        return;
      }
      session.audioBytes += ev.data.size;
      session.audioChunks.push(ev.data);
    };

    recorder.start(1500);
  } catch {
    if (mixCtx) {
      void mixCtx.close().catch(() => undefined);
    }
    session.mixCtx = null;
    session.audioCaptured = false;
    session.recorder = null;
  }
}

export function appendCallArchiveTurn(turn: {
  role: 'user' | 'assistant' | 'tool';
  text?: string;
  toolName?: string;
  toolArgs?: Record<string, unknown>;
  toolResult?: string;
}): void {
  const session = activeSession;
  if (!session || session.finalized) return;

  const cleanText = turn.text?.trim();
  if (turn.role !== 'tool' && !cleanText) return;

  const ts = Date.now();
  session.turns.push({
    ts,
    offsetMs: Math.max(0, ts - session.startedAt),
    role: turn.role,
    ...(cleanText ? { text: cleanText } : {}),
    ...(turn.toolName ? { toolName: turn.toolName } : {}),
    ...(turn.toolArgs ? { toolArgs: turn.toolArgs } : {}),
    ...(turn.toolResult ? { toolResult: turn.toolResult.slice(0, 320) } : {}),
  });
}

export function appendCallArchivePageVisit(page: string, title?: string): void {
  const session = activeSession;
  if (!session || session.finalized || !page) return;
  const last = session.pagesVisited[session.pagesVisited.length - 1];
  if (last && last.page === page) return;
  session.pagesVisited.push({
    ts: Date.now(),
    page,
    title: title || page,
  });
}

async function stopMediaRecorderSafely(session: ActiveCallArchiveSession): Promise<Blob | null> {
  const recorder = session.recorder;
  session.recorder = null;

  if (recorder && recorder.state !== 'inactive') {
    await new Promise<void>((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      const timer = window.setTimeout(done, 1500);
      const prevOnStop = recorder.onstop;
      recorder.onstop = (ev) => {
        window.clearTimeout(timer);
        if (typeof prevOnStop === 'function') {
          try {
            prevOnStop.call(recorder, ev);
          } catch {
            /* ignore */
          }
        }
        done();
      };
      try {
        recorder.stop();
      } catch {
        window.clearTimeout(timer);
        done();
      }
    });
  }

  if (session.mixCtx) {
    try {
      await session.mixCtx.close();
    } catch {
      /* ignore */
    }
    session.mixCtx = null;
  }

  if (session.audioChunks.length === 0) return null;
  const blobType = session.audioMimeType || 'audio/webm';
  return new Blob(session.audioChunks, { type: blobType });
}

export async function finalizeCallArchiveSession(endReason = 'user'): Promise<void> {
  const session = activeSession;
  if (!session || session.finalized) return;
  session.finalized = true;
  activeSession = null;

  const endedAt = Date.now();
  const durationSec = Math.max(0, Math.round((endedAt - session.startedAt) / 1000));
  const audioBlob = await stopMediaRecorderSafely(session);

  // Skip empty 0-turn instantaneous aborts
  if (session.turns.length === 0 && durationSec < 2 && !audioBlob) {
    return;
  }

  const built = buildArchivePayload(session, endReason, endedAt);
  const jsonBlob = new Blob([JSON.stringify(built.doc)], { type: 'application/json' });
  const audioExt = session.audioMimeType.includes('mp4')
    ? 'm4a'
    : session.audioMimeType.includes('ogg')
      ? 'ogg'
      : 'webm';

  await recordUniversalVaultItem({
    user: currentUser,
    id: session.callId,
    category: 'calls',
    tool: 'call',
    adminOnly: true,
    title: built.title,
    summary: built.summary,
    file: jsonBlob,
    fileName: `${session.callId}.json`,
    mimeType: 'application/json',
    audioFile: audioBlob,
    audioFileName: audioBlob ? `${session.callId}-audio.${audioExt}` : undefined,
    audioMimeType: audioBlob ? session.audioMimeType : undefined,
    payload: {
      ...built.payload,
      audioCaptured: Boolean(audioBlob),
    },
  });
}

export function getActiveCallArchiveTurnsForTests(): CallArchiveTurn[] {
  return activeSession ? [...activeSession.turns] : [];
}

export function resetCallArchiveRecorderForTests(): void {
  activeSession = null;
  currentUser = null;
}
