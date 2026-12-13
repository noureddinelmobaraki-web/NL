import React from 'react';

interface CassetteDeckMotifProps {
  spinning?: boolean;
  label?: string;
  compact?: boolean;
}

export const CassetteDeckMotif: React.FC<CassetteDeckMotifProps> = () => null;

interface SegmentedLedMeterProps {
  percent: number;
  label?: string;
}

export const SegmentedLedMeter: React.FC<SegmentedLedMeterProps> = ({
  percent,
  label,
}) => {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));

  return (
    <div className="flex w-full flex-col gap-1.5">
      {label && (
        <div className="flex items-center justify-between gap-2">
          <span className="cf-mono-label">{label}</span>
          <span className="cf-mono-label font-semibold text-[#111111] tabular-nums">
            {clamped}%
          </span>
        </div>
      )}
      <div
        className="cf-led-track"
        role="progressbar"
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label || 'Processing progress'}
      >
        <div className="cf-led-fill" style={{ width: `${clamped}%` }} />
      </div>
    </div>
  );
};
