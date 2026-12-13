import React, { useEffect, useState } from 'react';
import { Globe } from 'lucide-react';

export type CountryFlagSize = 'sm' | 'md' | 'lg';

export interface CountryFlagBadgeProps {
  code: string;
  size?: CountryFlagSize;
  label?: string;
  className?: string;
}

const SIZE_CLASSES: Record<CountryFlagSize, { box: string; icon: string; pill: string }> = {
  sm: { box: 'w-4 h-3', icon: 'w-3.5 h-3.5', pill: 'text-[9px] px-1' },
  md: { box: 'w-5 h-[15px]', icon: 'w-4 h-4', pill: 'text-[10px] px-1.5' },
  lg: { box: 'w-6 h-[18px]', icon: 'w-[18px] h-[18px]', pill: 'text-[11px] px-1.5' },
};

const DIMENSIONS: Record<CountryFlagSize, { w: number; h: number }> = {
  sm: { w: 16, h: 12 },
  md: { w: 20, h: 15 },
  lg: { w: 24, h: 18 },
};

export function getCountryFlagSvgUrl(rawCode: string): string | null {
  const upper = (rawCode || '').trim().toUpperCase();
  if (!upper || upper === 'ALL' || !/^[A-Z]{2}$/.test(upper)) {
    return null;
  }
  const normalized = upper === 'UK' ? 'gb' : upper.toLowerCase();
  return `https://cdn.jsdelivr.net/gh/lipis/flag-icons@7.2.3/flags/4x3/${normalized}.svg`;
}

export const CountryFlagBadge: React.FC<CountryFlagBadgeProps> = ({
  code,
  size = 'md',
  label,
  className = '',
}) => {
  const upper = (code || 'ALL').trim().toUpperCase();
  const svgUrl = getCountryFlagSvgUrl(upper);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [upper]);

  const dims = DIMENSIONS[size];
  const styles = SIZE_CLASSES[size];

  if (!svgUrl) {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-[4px] bg-[#21394e] border border-[#66c5e0]/70 text-[#7cd3e8] shrink-0 ${styles.box} ${className}`}
        aria-label={label ?? 'Global Arena'}
        title={label ?? 'Global Arena'}
      >
        <Globe className={styles.icon} strokeWidth={2} aria-hidden="true" />
      </span>
    );
  }

  if (failed) {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-[4px] bg-[#21394e] border border-[#8fa6bc] text-[#e5f4fa] font-mono font-bold leading-none shrink-0 ${styles.pill} ${className}`}
        aria-label={label ?? upper}
        title={label ?? upper}
      >
        {upper}
      </span>
    );
  }

  return (
    <img
      src={svgUrl}
      alt={label ?? `${upper} flag`}
      width={dims.w}
      height={dims.h}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`inline-block rounded-[3px] object-cover border border-[#8fa6bc]/80 shadow-[0_1px_2px_rgba(22,39,54,0.22)] shrink-0 ${styles.box} ${className}`}
    />
  );
};
