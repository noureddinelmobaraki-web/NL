import { useCallback, useEffect, useRef, useState } from 'react';

export interface MusicAudioSlot {
  file: File | Blob | null;
  url: string | null;
  name: string;
}

function revokeIfBlob(url: string | null) {
  if (url && url.startsWith('blob:')) {
    URL.revokeObjectURL(url);
  }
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

  const urlsRef = useRef<{
    source: string | null;
    reference: string | null;
    melody: string | null;
  }>({
    source: null,
    reference: null,
    melody: null,
  });

  useEffect(() => {
    return () => {
      revokeIfBlob(urlsRef.current.source);
      revokeIfBlob(urlsRef.current.reference);
      revokeIfBlob(urlsRef.current.melody);
      urlsRef.current = { source: null, reference: null, melody: null };
    };
  }, []);

  const updateSourceAudio = useCallback(
    (file: File | Blob | null, labelName?: string) => {
      revokeIfBlob(urlsRef.current.source);
      if (!file) {
        urlsRef.current.source = null;
        setSourceAudio({ file: null, url: null, name: '' });
        return;
      }
      const nextUrl = URL.createObjectURL(file);
      urlsRef.current.source = nextUrl;
      setSourceAudio({
        file,
        url: nextUrl,
        name:
          labelName ||
          (file instanceof File && file.name ? file.name : 'مسار صوتي مصدر'),
      });
    },
    [],
  );

  const updateReferenceAudio = useCallback(
    (file: File | Blob | null, labelName?: string) => {
      revokeIfBlob(urlsRef.current.reference);
      if (!file) {
        urlsRef.current.reference = null;
        setReferenceAudio({ file: null, url: null, name: '' });
        return;
      }
      const nextUrl = URL.createObjectURL(file);
      urlsRef.current.reference = nextUrl;
      setReferenceAudio({
        file,
        url: nextUrl,
        name:
          labelName ||
          (file instanceof File && file.name ? file.name : 'عينة صوتية مرجعية'),
      });
    },
    [],
  );

  const updateMelodyAudio = useCallback(
    (file: File | Blob | null, labelName?: string) => {
      revokeIfBlob(urlsRef.current.melody);
      if (!file) {
        urlsRef.current.melody = null;
        setMelodyAudio({ file: null, url: null, name: '' });
        return;
      }
      const nextUrl = URL.createObjectURL(file);
      urlsRef.current.melody = nextUrl;
      setMelodyAudio({
        file,
        url: nextUrl,
        name:
          labelName ||
          (file instanceof File && file.name ? file.name : 'لحن مرجعي (Melody)'),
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
