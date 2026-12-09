import { useEffect, useState } from 'react';
import type { RoomClockAngles } from '../types/roomTypes';

function computeClockAngles(now: Date): RoomClockAngles {
  const sec = now.getSeconds();
  const min = now.getMinutes();
  const hours = now.getHours() % 12;

  return {
    secDeg: sec * 6,
    minDeg: min * 6 + sec * 0.1,
    hourDeg: hours * 30 + min * 0.5,
  };
}

export function useRoomClock(): RoomClockAngles {
  const [angles, setAngles] = useState<RoomClockAngles>(() =>
    computeClockAngles(new Date()),
  );

  useEffect(() => {
    const sync = () => {
      setAngles(computeClockAngles(new Date()));
    };
    sync();
    const timer = window.setInterval(sync, 1000);
    return () => {
      window.clearInterval(timer);
    };
  }, []);

  return angles;
}
