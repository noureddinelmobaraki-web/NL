import { recordUniversalVaultItem } from '../../universalVault/universalVaultClient';
import type { StyleLabJob } from '../types/aiStyleLab.types';

export async function archiveStyleLabJobToVault(
  job: StyleLabJob,
  user: { id?: string; email?: string | null } | null | undefined,
): Promise<void> {
  if (!job.outputUrl) return;
  try {
    const res = await fetch(job.outputUrl);
    if (!res.ok) return;
    const blob = await res.blob();
    if (blob.size < 128) return;

    const ext =
      job.outputFormat === 'model/gltf-binary'
        ? 'glb'
        : job.outputFormat === 'video/mp4'
          ? 'mp4'
          : 'png';

    await recordUniversalVaultItem({
      user: user as any,
      category: 'tools',
      tool: 'aiStyleLab',
      title: job.prompt.slice(0, 100) || job.modelTitleAr,
      summary: `${job.modelTitleAr} · ${job.window}`,
      file: blob,
      fileName: `nl-style-lab-${job.modelId}-${Date.now()}.${ext}`,
      mimeType: job.outputFormat,
      payload: {
        modelId: job.modelId,
        modelTitleAr: job.modelTitleAr,
        window: job.window,
        prompt: job.prompt,
        negativePrompt: job.negativePrompt,
        outputFormat: job.outputFormat,
      },
    });
  } catch {
    // Non-blocking background archive
  }
}
