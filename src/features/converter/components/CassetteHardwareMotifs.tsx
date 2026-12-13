import React from 'react';

interface CassetteDeckMotifProps {
  spinning?: boolean;
  label?: string;
  compact?: boolean;
}

export const CassetteDeckMotif: React.FC<CassetteDeckMotifProps> = ({
  spinning = false,
  label = 'NL-90 CHROME TYPE II',
  compact = false,
}) => {
  const width = compact ? 156 : 220;
  const height = compact ? 92 : 128;

  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 220 128"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={spinning ? 'Cassette tape deck running' : 'Cassette tape deck ready'}
    >
      {/* Outer cassette shell */}
      <rect
        x="4"
        y="4"
        width="212"
        height="120"
        rx="4"
        fill="#ECE8DE"
        stroke="#1C1B18"
        strokeWidth="3"
      />
      {/* Corner hardware screws */}
      <circle cx="15" cy="15" r="3" fill="#B9B3A4" stroke="#1C1B18" strokeWidth="1.5" />
      <circle cx="205" cy="15" r="3" fill="#B9B3A4" stroke="#1C1B18" strokeWidth="1.5" />
      <circle cx="15" cy="113" r="3" fill="#B9B3A4" stroke="#1C1B18" strokeWidth="1.5" />
      <circle cx="205" cy="113" r="3" fill="#B9B3A4" stroke="#1C1B18" strokeWidth="1.5" />

      {/* Upper label plate with signal orange stripe */}
      <rect x="22" y="16" width="176" height="24" fill="#F8F5EE" stroke="#1C1B18" strokeWidth="2" />
      <rect x="22" y="16" width="176" height="7" fill="#B53508" />
      <text
        x="30"
        y="34"
        fill="#1C1B18"
        fontFamily="'Share Tech Mono', monospace"
        fontSize="9"
        fontWeight="700"
        letterSpacing="1.2"
      >
        {label}
      </text>

      {/* Recessed tape bay window */}
      <rect x="28" y="48" width="164" height="44" rx="2" fill="#171D18" stroke="#1C1B18" strokeWidth="2.5" />

      {/* Center tape gauge ticks */}
      <line x1="94" y1="62" x2="126" y2="62" stroke="#5CE6A0" strokeWidth="1.5" strokeDasharray="3 3" />
      <line x1="94" y1="78" x2="126" y2="78" stroke="#399667" strokeWidth="1.2" />

      {/* Left reel */}
      <g className={spinning ? 'cf-reel-spinning' : undefined}>
        <circle cx="64" cy="70" r="15" fill="#29302B" stroke="#E6E2D8" strokeWidth="2" />
        <circle cx="64" cy="70" r="6" fill="#E6E2D8" />
        <line x1="64" y1="55" x2="64" y2="62" stroke="#5CE6A0" strokeWidth="2" />
        <line x1="64" y1="78" x2="64" y2="85" stroke="#5CE6A0" strokeWidth="2" />
        <line x1="49" y1="70" x2="56" y2="70" stroke="#5CE6A0" strokeWidth="2" />
        <line x1="72" y1="70" x2="79" y2="70" stroke="#5CE6A0" strokeWidth="2" />
      </g>

      {/* Right reel */}
      <g className={spinning ? 'cf-reel-spinning' : undefined}>
        <circle cx="156" cy="70" r="15" fill="#29302B" stroke="#E6E2D8" strokeWidth="2" />
        <circle cx="156" cy="70" r="6" fill="#E6E2D8" />
        <line x1="156" y1="55" x2="156" y2="62" stroke="#5CE6A0" strokeWidth="2" />
        <line x1="156" y1="78" x2="156" y2="85" stroke="#5CE6A0" strokeWidth="2" />
        <line x1="141" y1="70" x2="148" y2="70" stroke="#5CE6A0" strokeWidth="2" />
        <line x1="164" y1="70" x2="171" y2="70" stroke="#5CE6A0" strokeWidth="2" />
      </g>

      {/* Bottom trapezoid drive bridge */}
      <path
        d="M48 124L58 100H162L172 124H48Z"
        fill="#DCD7CB"
        stroke="#1C1B18"
        strokeWidth="2"
      />
      <circle cx="80" cy="112" r="4" fill="#1C1B18" />
      <circle cx="140" cy="112" r="4" fill="#1C1B18" />
      <rect x="100" y="108" width="20" height="8" fill="#1C1B18" />
    </svg>
  );
};

interface SegmentedLedMeterProps {
  percent: number;
  label?: string;
}

export const SegmentedLedMeter: React.FC<SegmentedLedMeterProps> = ({
  percent,
  label,
}) => {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const activeCount = Math.round((clamped / 100) * 20);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', width: '100%' }}>
      {label && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <span className="cf-mono-label">{label}</span>
          <span className="cf-mono-label" style={{ color: '#1C1B18', fontWeight: 700 }}>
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
        {Array.from({ length: 20 }, (_, idx) => {
          const isLit = idx < activeCount;
          const colorClass = !isLit
            ? ''
            : idx < 13
              ? 'is-on-green'
              : idx < 17
                ? 'is-on-amber'
                : 'is-on-orange';
          return <div key={idx} className={`cf-led-cell ${colorClass}`} />;
        })}
      </div>
    </div>
  );
};
