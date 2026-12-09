import { memo } from 'react';
import { useRoomClock } from '../hooks/useRoomClock';

const TICK_INDICES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] as const;

export const RoomWallClock = memo(function RoomWallClock() {
  const { hourDeg, minDeg, secDeg } = useRoomClock();

  return (
    <aside className="nl-clock-mount" aria-label="Wall clock">
      <div className="watch-bezel">
        <div className="watch-face">
          {TICK_INDICES.map((i) => (
            <span
              key={i}
              className="watch-tick"
              style={{ transform: `rotate(${i * 30}deg)` }}
              aria-hidden="true"
            />
          ))}
          <span className="watch-roman watch-index-12" aria-hidden="true">XII</span>
          <span className="watch-roman watch-index-3" aria-hidden="true">III</span>
          <span className="watch-roman watch-index-6" aria-hidden="true">VI</span>
          <span className="watch-roman watch-index-9" aria-hidden="true">IX</span>

          <div
            className="watch-hand watch-hand-hour"
            style={{ transform: `rotate(${hourDeg}deg)` }}
          />
          <div
            className="watch-hand watch-hand-min"
            style={{ transform: `rotate(${minDeg}deg)` }}
          />
          <div
            className="watch-hand watch-hand-sec"
            style={{ transform: `rotate(${secDeg}deg)` }}
          />
          <div className="watch-center" aria-hidden="true" />
        </div>
      </div>
    </aside>
  );
});
