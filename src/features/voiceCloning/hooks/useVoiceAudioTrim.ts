import { useCallback, useEffect, useState } from 'react';

export function useVoiceAudioTrim() {
  const [referenceBlob, setReferenceBlob] = useState<Blob | null>(null);
  const [referenceUrl, setReferenceUrl] = useState<string | null>(null);
  const [referenceName, setReferenceName] = useState<string>('');
  const [durationSec, setDurationSec] = useState<number>(0);

  useEffect(() => {
    return () => {
      if (referenceUrl) {
        try {
          URL.revokeObjectURL(referenceUrl);
        } catch {
          // ignore
        }
      }
    };
  }, [referenceUrl]);

  const setReferenceSample = useCallback(
    (blob: Blob | null, name = 'عينة صوتية مرجعية', approxDurationSec = 6) => {
      if (referenceUrl) {
        try {
          URL.revokeObjectURL(referenceUrl);
        } catch {
          // ignore
        }
      }
      if (!blob) {
        setReferenceBlob(null);
        setReferenceUrl(null);
        setReferenceName('');
        setDurationSec(0);
        return;
      }
      const nextUrl = URL.createObjectURL(blob);
      setReferenceBlob(blob);
      setReferenceUrl(nextUrl);
      setReferenceName(name);
      setDurationSec(approxDurationSec);
    },
    [referenceUrl],
  );

  return {
    referenceBlob,
    referenceUrl,
    referenceName,
    durationSec,
    setDurationSec,
    setReferenceSample,
  };
}
