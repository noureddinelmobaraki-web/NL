import { recordUniversalVaultItem } from '../../universalVault/universalVaultClient';
import type { VoiceCloneJobItem } from '../types/voiceCloning.types';

export async function archiveVoiceCloneJobToVault(
  job: VoiceCloneJobItem,
  user: { id?: string; email?: string | null } | null | undefined,
): Promise<Blob | null> {
  if (!job.audioUrl) return null;
  try {
    const res = await fetch(job.audioUrl);
    if (!res.ok) return null;
    const blob = await res.blob();
    if (blob.size < 128) return null;

    await recordUniversalVaultItem({
      user: user as any,
      category: 'tts',
      tool: 'voiceCloning' as any,
      title: job.script.slice(0, 100) || job.modelTitleAr,
      summary: `${job.profileName ? `${job.profileName} · ` : ''}${job.modelTitleAr}`,
      file: blob,
      fileName: `nl-voice-clone-${job.modelId}-${Date.now()}.wav`,
      mimeType: blob.type || 'audio/wav',
      payload: {
        modelId: job.modelId,
        modelTitleAr: job.modelTitleAr,
        profileName: job.profileName,
        script: job.script,
        language: job.language,
      },
    });
    return blob;
  } catch {
    return null;
  }
}
