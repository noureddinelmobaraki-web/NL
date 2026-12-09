import { memo } from 'react';
import { useRoomClock } from '../hooks/useRoomClock';

export const RoomWallClock = memo(function RoomWallClock() {
  const { hourDeg, minDeg, secDeg } = useRoomClock();

  return (
    <div className="nl-clock-mount" aria-label="Wall Clock">
      <div className="watch-face">
        <p className="v-index">II</p>
        <p className="h-index">II</p>
        <div className="hour" style={{ transform: `rotate(${hourDeg}deg)` }} />
        <div className="minute" style={{ transform: `rotate(${minDeg}deg)` }} />
        <div className="second" style={{ transform: `rotate(${secDeg}deg)` }} />
      </div>
    </div>
  );
});
