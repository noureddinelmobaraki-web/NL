import React, { useState } from 'react';
import { Star } from 'lucide-react';

interface StarGlyphProps {
  fillState: 'empty' | 'half' | 'full';
  size: number;
}

function StarGlyph({ fillState, size }: StarGlyphProps) {
  return (
    <span
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <Star
        size={size}
        strokeWidth={1.9}
        className="text-white/25"
      />
      {fillState !== 'empty' && (
        <span
          className="absolute inset-y-0 left-0 overflow-hidden pointer-events-none"
          style={{ width: fillState === 'full' ? '100%' : '50%' }}
        >
          <Star
            size={size}
            strokeWidth={1.9}
            className="text-amber-400 fill-amber-400"
          />
        </span>
      )}
    </span>
  );
}

export interface HalfStarDisplayProps {
  rating: number;
  size?: number;
  showNumeric?: boolean;
}

export const HalfStarDisplay: React.FC<HalfStarDisplayProps> = ({
  rating,
  size = 13,
  showNumeric = false,
}) => {
  const clamped = Math.min(5, Math.max(0, rating));

  return (
    <div
      className="inline-flex items-center gap-0.5"
      dir="ltr"
      aria-label={`${clamped.toFixed(1)} out of 5`}
    >
      {[1, 2, 3, 4, 5].map((starIndex) => {
        const diff = clamped - (starIndex - 1);
        const fillState: 'empty' | 'half' | 'full' =
          diff >= 0.9 ? 'full' : diff >= 0.4 ? 'half' : 'empty';
        return <StarGlyph key={starIndex} fillState={fillState} size={size} />;
      })}
      {showNumeric && (
        <span className="ms-1.5 text-[11px] font-extrabold text-amber-300 tabular-nums">
          {clamped.toFixed(1)}
        </span>
      )}
    </div>
  );
};

export interface HalfStarPickerProps {
  value: number;
  onChange: (nextRating: number) => void;
  size?: number;
  disabled?: boolean;
  ariaLabel?: string;
}

export const HalfStarPicker: React.FC<HalfStarPickerProps> = ({
  value,
  onChange,
  size = 22,
  disabled = false,
  ariaLabel = 'Select rating from 0.5 to 5 stars',
}) => {
  const [hoverValue, setHoverValue] = useState<number | null>(null);
  const displayValue = hoverValue ?? value;

  const computeHalfFromPointer = (
    e: React.MouseEvent<HTMLButtonElement>,
    starIndex: number,
  ): number => {
    const rect = e.currentTarget.getBoundingClientRect();
    const offsetX = e.clientX - rect.left;
    return offsetX <= rect.width / 2 ? starIndex - 0.5 : starIndex;
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      onChange(Math.min(5, +(Math.max(0, value) + 0.5).toFixed(1)));
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      onChange(Math.max(0.5, +((value || 1) - 0.5).toFixed(1)));
    } else if (e.key === 'Home') {
      e.preventDefault();
      onChange(0.5);
    } else if (e.key === 'End') {
      e.preventDefault();
      onChange(5);
    }
  };

  return (
    <div className="inline-flex items-center gap-2.5" dir="ltr">
      <div
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={ariaLabel}
        aria-valuemin={0.5}
        aria-valuemax={5}
        aria-valuenow={value || 0}
        aria-valuetext={value > 0 ? `${value.toFixed(1)} out of 5` : 'Not rated'}
        onKeyDown={handleKeyDown}
        onMouseLeave={() => setHoverValue(null)}
        className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 bg-white/[0.05] border border-white/15 focus:outline-none focus:ring-2 focus:ring-amber-400/60"
      >
        {[1, 2, 3, 4, 5].map((starIndex) => {
          const diff = displayValue - (starIndex - 1);
          const fillState: 'empty' | 'half' | 'full' =
            diff >= 0.9 ? 'full' : diff >= 0.4 ? 'half' : 'empty';
          return (
            <button
              key={starIndex}
              type="button"
              disabled={disabled}
              data-compact-touch="true"
              data-no-min="true"
              onMouseMove={(e) => {
                if (!disabled) setHoverValue(computeHalfFromPointer(e, starIndex));
              }}
              onClick={(e) => {
                if (disabled) return;
                onChange(computeHalfFromPointer(e, starIndex));
              }}
              aria-label={`${starIndex} stars`}
              className="p-0.5 cursor-pointer transition-transform hover:scale-110 active:scale-95 disabled:opacity-50"
            >
              <StarGlyph fillState={fillState} size={size} />
            </button>
          );
        })}
      </div>
      <span className="text-xs font-extrabold text-amber-300 tabular-nums min-w-[56px]">
        {displayValue > 0 ? `${displayValue.toFixed(1)} / 5.0` : '0.0 / 5.0'}
      </span>
    </div>
  );
};
