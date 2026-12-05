import { recordUniversalVaultItem } from '../../universalVault/universalVaultClient';
import type { AiVideoJobItem } from '../types/aiVideo.types';

export async function archiveAiVideoJobToVault(
  job: AiVideoJobItem,
  user: { id?: string; email?: string | null } | null | undefined,
): Promise<void> {
  if (!job.videoUrl) return;
  try {
    const res = await fetch(job.videoUrl);
    if (!res.ok) return;
    const blob = await res.blob();
    if (blob.size < 256) return;

    await recordUniversalVaultItem({
      user: user as any,
      category: 'tools',
      tool: 'aiVideo' as any,
      title: job.prompt.slice(0, 100) || job.modelTitleAr,
      summary: `${job.modelTitleAr} · ${job.durationSec}s · ${job.aspectRatio}`,
      file: blob,
      fileName: `nl-ai-video-${job.modelId}-${Date.now()}.mp4`,
      mimeType: 'video/mp4',
      payload: {
        modelId: job.modelId,
        modelTitleAr: job.modelTitleAr,
        mode: job.mode,
        prompt: job.prompt,
        negativePrompt: job.negativePrompt,
        aspectRatio: job.aspectRatio,
        durationSec: job.durationSec,
        steps: job.steps,
        syncAudio: job.syncAudio,
      },
    });
  } catch {
    // Non-blocking background archive
  }
}
