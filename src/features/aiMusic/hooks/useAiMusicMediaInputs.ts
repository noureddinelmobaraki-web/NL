import { useCallback, useEffect, useState } from 'react';

export interface MusicAudioSlot {
  file: File | Blob | null;
  url: string | null;
  name: string;
}

export function useAiMusicMediaInputs() {
  const [sourceAudio, setSourceAudio] = useState<MusicAudioSlot>({
    file: null,
    url: null,
    name: '',
  });
  const [referenceAudio, setReferenceAudio] = useState<MusicAudioSlot>({
    file: null,
    url: null,
    name: '',
  });
  const [melodyAudio, setMelodyAudio] = useState<MusicAudioSlot>({
    file: null,
    url: null,
    name: '',
  });

  useEffect(() => {
    return () => {
      if (sourceAudio.url && sourceAudio.url.startsWith('blob:')) {
        URL.revokeObjectURL(sourceAudio.url);
      }
      if (referenceAudio.url && referenceAudio.url.startsWith('blob:')) {
        URL.revokeObjectURL(referenceAudio.url);
      }
      if (melodyAudio.url && melodyAudio.url.startsWith('blob:')) {
        URL.revokeObjectURL(melodyAudio.url);
      }
    };
  }, [melodyAudio.url, referenceAudio.url, sourceAudio.url]);

  const updateSourceAudio = useCallback(
    (file: File | Blob | null, labelName?: string) => {
      setSourceAudio((prev) => {
        if (prev.url && prev.url.startsWith('blob:')) {
          URL.revokeObjectURL(prev.url);
        }
        if (!file) return { file: null, url: null, name: '' };
        return {
          file,
          url: URL.createObjectURL(file),
          name:
            labelName ||
            (file instanceof File && file.name ? file.name : 'مسار صوتي مصدر'),
        };
      });
    },
    [],
  );

  const updateReferenceAudio = useCallback(
    (file: File | Blob | null, labelName?: string) => {
      setReferenceAudio((prev) => {
        if (prev.url && prev.url.startsWith('blob:')) {
          URL.revokeObjectURL(prev.url);
        }
        if (!file) return { file: null, url: null, name: '' };
        return {
          file,
          url: URL.createObjectURL(file),
          name:
            labelName ||
            (file instanceof File && file.name ? file.name : 'عينة صوتية مرجعية'),
        };
      });
    },
    [],
  );

  const updateMelodyAudio = useCallback(
    (file: File | Blob | null, labelName?: string) => {
      setMelodyAudio((prev) => {
        if (prev.url && prev.url.startsWith('blob:')) {
          URL.revokeObjectURL(prev.url);
        }
        if (!file) return { file: null, url: null, name: '' };
        return {
          file,
          url: URL.createObjectURL(file),
          name:
            labelName ||
            (file instanceof File && file.name ? file.name : 'لحن مرجعي (Melody)'),
        };
      });
    },
    [],
  );

  return {
    sourceAudio,
    referenceAudio,
    melodyAudio,
    updateSourceAudio,
    updateReferenceAudio,
    updateMelodyAudio,
  };
}
