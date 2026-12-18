import { useCallback, useEffect, useRef, useState } from 'react';

export function useStyleLabMediaInputs() {
  const [primaryImageFile, setPrimaryImageFile] = useState<File | null>(null);
  const [primaryPreviewUrl, setPrimaryPreviewUrl] = useState<string | null>(null);

  const [secondaryImageFile, setSecondaryImageFile] = useState<File | null>(null);
  const [secondaryPreviewUrl, setSecondaryPreviewUrl] = useState<string | null>(null);

  const [drivingVideoFile, setDrivingVideoFile] = useState<File | null>(null);
  const [drivingVideoPreviewUrl, setDrivingVideoPreviewUrl] = useState<string | null>(null);

  const urlsRef = useRef<{
    primary: string | null;
    secondary: string | null;
    driving: string | null;
  }>({
    primary: null,
    secondary: null,
    driving: null,
  });

  const updatePrimaryImage = useCallback((file: File | null) => {
    if (urlsRef.current.primary) {
      URL.revokeObjectURL(urlsRef.current.primary);
      urlsRef.current.primary = null;
    }
    const nextUrl = file ? URL.createObjectURL(file) : null;
    urlsRef.current.primary = nextUrl;
    setPrimaryImageFile(file);
    setPrimaryPreviewUrl(nextUrl);
  }, []);

  const updateSecondaryImage = useCallback((file: File | null) => {
    if (urlsRef.current.secondary) {
      URL.revokeObjectURL(urlsRef.current.secondary);
      urlsRef.current.secondary = null;
    }
    const nextUrl = file ? URL.createObjectURL(file) : null;
    urlsRef.current.secondary = nextUrl;
    setSecondaryImageFile(file);
    setSecondaryPreviewUrl(nextUrl);
  }, []);

  const updateDrivingVideo = useCallback((file: File | null) => {
    if (urlsRef.current.driving) {
      URL.revokeObjectURL(urlsRef.current.driving);
      urlsRef.current.driving = null;
    }
    const nextUrl = file ? URL.createObjectURL(file) : null;
    urlsRef.current.driving = nextUrl;
    setDrivingVideoFile(file);
    setDrivingVideoPreviewUrl(nextUrl);
  }, []);

  useEffect(() => {
    return () => {
      if (urlsRef.current.primary) URL.revokeObjectURL(urlsRef.current.primary);
      if (urlsRef.current.secondary) URL.revokeObjectURL(urlsRef.current.secondary);
      if (urlsRef.current.driving) URL.revokeObjectURL(urlsRef.current.driving);
      urlsRef.current = { primary: null, secondary: null, driving: null };
    };
  }, []);

  return {
    primaryImageFile,
    primaryPreviewUrl,
    updatePrimaryImage,
    secondaryImageFile,
    secondaryPreviewUrl,
    updateSecondaryImage,
    drivingVideoFile,
    drivingVideoPreviewUrl,
    updateDrivingVideo,
  };
}
