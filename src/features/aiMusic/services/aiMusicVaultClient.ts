import { recordUniversalVaultItem } from '../../universalVault/universalVaultClient';
import type { AiMusicJob } from '../types/aiMusic.types';

export async function archiveAiMusicJobToVault(
  job: AiMusicJob,
  user: { id?: string; email?: string | null } | null | undefined,
): Promise<Blob | null> {
  if (!job.audioUrl) return null;
  try {
    const res = await fetch(job.audioUrl);
    if (!res.ok) return null;
    const blob = await res.blob();
    if (blob.size < 128) return null;

    const cleanLyricsLine = job.lyrics
      .replace(/\[[^\]]+\]/g, '')
      .trim()
      .slice(0, 90);

    await recordUniversalVaultItem({
      user: user as any,
      category: 'tools',
      tool: 'aiMusic' as any,
      title: cleanLyricsLine || job.stylePrompt.slice(0, 90) || job.modelTitleAr,
      summary: `${job.modelTitleAr} · ${job.bpm} BPM · ${job.musicalKey}`,
      file: blob,
      fileName: `nl-ai-music-${job.modelId}-${Date.now()}.wav`,
      mimeType: blob.type || 'audio/wav',
      payload: {
        modelId: job.modelId,
        modelTitleAr: job.modelTitleAr,
        mode: job.mode,
        stylePrompt: job.stylePrompt,
        lyrics: job.lyrics,
        durationSec: job.durationSec,
        bpm: job.bpm,
        musicalKey: job.musicalKey,
      },
    });
    return blob;
  } catch {
    return null;
  }
}
