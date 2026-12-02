import { useEffect, useState } from 'react';
import type { HardwareProfile } from '../types/editorial.types';
import { detectHardwareProfile } from '../utils/hardwareDetector';

export function useHardwareProfile(): {
  profile: HardwareProfile | null;
  isLoading: boolean;
} {
  const [profile, setProfile] = useState<HardwareProfile | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    let mounted = true;
    void detectHardwareProfile()
      .then((detected) => {
        if (mounted) {
          setProfile(detected);
        }
      })
      .finally(() => {
        if (mounted) {
          setIsLoading(false);
        }
      });

    return () => {
      mounted = false;
    };
  }, []);

  return { profile, isLoading };
}
