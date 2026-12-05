import { useCallback, useEffect, useState } from 'react';
import {
  deleteVoiceProfileFromDb,
  importVoiceProfileFromJson,
  listSavedVoiceProfiles,
  saveVoiceProfileToDb,
  serializeVoiceProfileToJson,
} from '../services/voiceProfileStorage';
import type {
  ExternalVoiceProviderKey,
  SavedVoiceProfile,
  VoiceCloningModelId,
} from '../types/voiceCloning.types';

export function useVoiceProfiles() {
  const [profiles, setProfiles] = useState<SavedVoiceProfile[]>([]);
  const [activeProfileId, setActiveProfileId] = useState<string | null>(null);
  const [isLoadingProfiles, setIsLoadingProfiles] = useState<boolean>(true);

  const refreshProfiles = useCallback(async () => {
    setIsLoadingProfiles(true);
    try {
      const items = await listSavedVoiceProfiles();
      setProfiles(items);
    } finally {
      setIsLoadingProfiles(false);
    }
  }, []);

  useEffect(() => {
    void refreshProfiles();
  }, [refreshProfiles]);

  const createOrUpdateProfile = useCallback(
    async (params: {
      id?: string;
      name: string;
      avatarEmojiOrColor: string;
      category: SavedVoiceProfile['category'];
      language: string;
      referenceTranscript: string;
      preferredModelId: VoiceCloningModelId;
      audioBlob: Blob;
      durationSec: number;
      defaultSettings: SavedVoiceProfile['defaultSettings'];
      providerVoiceIds?: SavedVoiceProfile['providerVoiceIds'];
    }) => {
      const now = Date.now();
      const id =
        params.id || `vp_${now}_${Math.random().toString(36).slice(2, 7)}`;
      const existing = profiles.find((p) => p.id === id);
      const profile: SavedVoiceProfile = {
        id,
        name: params.name.trim() || 'شخصية صوتية مخصصة',
        avatarEmojiOrColor: params.avatarEmojiOrColor || '#e11d48',
        category: params.category,
        language: params.language || 'ar',
        referenceTranscript: params.referenceTranscript.trim(),
        preferredModelId: params.preferredModelId,
        audioBlob: params.audioBlob,
        audioMimeType: params.audioBlob.type || 'audio/wav',
        durationSec: params.durationSec || 5,
        defaultSettings: params.defaultSettings,
        providerVoiceIds: params.providerVoiceIds ?? existing?.providerVoiceIds ?? {},
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };
      await saveVoiceProfileToDb(profile);
      await refreshProfiles();
      setActiveProfileId(id);
      return profile;
    },
    [profiles, refreshProfiles],
  );

  const cacheProviderVoiceId = useCallback(
    async (
      profileId: string,
      providerKey: ExternalVoiceProviderKey,
      voiceId: string,
    ) => {
      if (!profileId || !providerKey || !voiceId.trim()) return;
      const items = await listSavedVoiceProfiles();
      const existing = items.find((p) => p.id === profileId);
      if (!existing) return;
      if (existing.providerVoiceIds?.[providerKey] === voiceId.trim()) return;
      const updated: SavedVoiceProfile = {
        ...existing,
        providerVoiceIds: {
          ...(existing.providerVoiceIds || {}),
          [providerKey]: voiceId.trim(),
        },
        updatedAt: Date.now(),
      };
      await saveVoiceProfileToDb(updated);
      await refreshProfiles();
    },
    [refreshProfiles],
  );

  const deleteProfile = useCallback(
    async (id: string) => {
      await deleteVoiceProfileFromDb(id);
      if (activeProfileId === id) {
        setActiveProfileId(null);
      }
      await refreshProfiles();
    },
    [activeProfileId, refreshProfiles],
  );

  const exportProfileJson = useCallback(async (profile: SavedVoiceProfile) => {
    const json = await serializeVoiceProfileToJson(profile);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${profile.name.replace(/\s+/g, '_')}.nlvoice.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1800);
  }, []);

  const importProfileJsonFile = useCallback(
    async (file: File) => {
      const text = await file.text();
      const imported = await importVoiceProfileFromJson(text);
      await refreshProfiles();
      setActiveProfileId(imported.id);
      return imported;
    },
    [refreshProfiles],
  );

  const activeProfile =
    profiles.find((p) => p.id === activeProfileId) ?? null;

  return {
    profiles,
    activeProfile,
    activeProfileId,
    setActiveProfileId,
    isLoadingProfiles,
    refreshProfiles,
    createOrUpdateProfile,
    cacheProviderVoiceId,
    deleteProfile,
    exportProfileJson,
    importProfileJsonFile,
  };
}
