import type {
  SavedVoiceProfile,
  SerializedVoiceProfileExport,
} from '../types/voiceCloning.types';

const DB_NAME = 'nl_voice_profiles_db';
const DB_VERSION = 1;
const STORE_NAME = 'voice_profiles';

// In-memory fallback map for environments where IndexedDB is unavailable or blocked
const memoryFallbackStore = new Map<string, SavedVoiceProfile>();

function isIndexedDbSupported(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

function openProfilesDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!isIndexedDbSupported()) {
      reject(new Error('INDEXEDDB_UNAVAILABLE'));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('INDEXEDDB_OPEN_FAILED'));
  });
}

export async function listSavedVoiceProfiles(): Promise<SavedVoiceProfile[]> {
  try {
    const db = await openProfilesDb();
    return await new Promise<SavedVoiceProfile[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const items = Array.isArray(req.result) ? (req.result as SavedVoiceProfile[]) : [];
        items.sort((a, b) => b.updatedAt - a.updatedAt);
        resolve(items);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return Array.from(memoryFallbackStore.values()).sort(
      (a, b) => b.updatedAt - a.updatedAt,
    );
  }
}

export async function saveVoiceProfileToDb(
  profile: SavedVoiceProfile,
): Promise<SavedVoiceProfile> {
  memoryFallbackStore.set(profile.id, profile);
  try {
    const db = await openProfilesDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(profile);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // Fallback store already updated
  }
  return profile;
}

export async function deleteVoiceProfileFromDb(id: string): Promise<void> {
  memoryFallbackStore.delete(id);
  try {
    const db = await openProfilesDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // Fallback store already updated
  }
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const res = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = res.indexOf(',');
      resolve(commaIdx >= 0 ? res.slice(commaIdx + 1) : res);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function base64ToBlob(base64: string, mimeType: string): Blob {
  const clean = base64.includes(',') ? base64.split(',')[1] : base64;
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType || 'audio/wav' });
}

export async function serializeVoiceProfileToJson(
  profile: SavedVoiceProfile,
): Promise<string> {
  const audioBase64 = await blobToBase64(profile.audioBlob);
  const { audioBlob: _ignored, ...rest } = profile;
  const payload: SerializedVoiceProfileExport = {
    version: 1,
    profile: {
      ...rest,
      audioBase64,
    },
  };
  return JSON.stringify(payload, null, 2);
}

export async function importVoiceProfileFromJson(
  rawJson: string,
): Promise<SavedVoiceProfile> {
  const parsed = JSON.parse(rawJson) as SerializedVoiceProfileExport;
  if (!parsed || parsed.version !== 1 || !parsed.profile?.audioBase64) {
    throw new Error('ملف الشخصية الصوتية غير صالح.');
  }
  const { audioBase64, ...rest } = parsed.profile;
  const audioBlob = base64ToBlob(audioBase64, rest.audioMimeType || 'audio/wav');
  const now = Date.now();
  const imported: SavedVoiceProfile = {
    ...rest,
    id: rest.id || `vp_${now}_${Math.random().toString(36).slice(2, 7)}`,
    audioBlob,
    updatedAt: now,
  };
  await saveVoiceProfileToDb(imported);
  return imported;
}
