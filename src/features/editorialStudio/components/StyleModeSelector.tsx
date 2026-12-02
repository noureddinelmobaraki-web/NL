import React, { useMemo, useState } from 'react';
import type { StyleId, StyleRendererPlugin } from '../types/editorial.types';
import { ensureAllStylesRegistered } from '../styles/registerAllStyles';
import { listStyles } from '../styles/styleRegistry';

export interface StyleModeSelectorProps {
  activeStyleId: StyleId;
  onSelectStyle: (id: StyleId) => void;
}

type CategoryFilter = 'all' | StyleRendererPlugin['category'];

const CATEGORY_TABS: ReadonlyArray<{ id: CategoryFilter; label: string }> = [
  { id: 'all', label: 'الكل (18)' },
  { id: 'glass', label: 'زجاج مقسّم' },
  { id: 'cinematic', label: 'سينمائي' },
  { id: 'retro', label: 'ريترو / VHS' },
  { id: 'experimental', label: 'تجريبي 3D' },
];

export const StyleModeSelector: React.FC<StyleModeSelectorProps> = ({
  activeStyleId,
  onSelectStyle,
}) => {
  const [category, setCategory] = useState<CategoryFilter>('all');

  const allStyles = useMemo(() => {
    ensureAllStylesRegistered();
    return listStyles();
  }, []);

  const visibleStyles = useMemo(() => {
    if (category === 'all') return allStyles;
    return allStyles.filter((s) => s.category === category);
  }, [allStyles, category]);

  return (
    <section className="space-y-2.5">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1.5 flex-wrap">
          {CATEGORY_TABS.map((tab) => {
            const active = category === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCategory(tab.id)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-white text-black'
                    : 'bg-[#111113] text-neutral-400 border border-white/10 hover:text-white hover:border-white/25'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
        <span className="text-[11px] text-neutral-500 tabular-nums">
          {visibleStyles.length} نمط
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-1.5">
        {visibleStyles.map((style) => {
          const idx = allStyles.findIndex((s) => s.id === style.id) + 1;
          const isActive = style.id === activeStyleId;
          return (
            <button
              key={style.id}
              type="button"
              onClick={() => onSelectStyle(style.id)}
              className={`group text-right px-2.5 py-2 rounded-lg border transition-all cursor-pointer ${
                isActive
                  ? 'bg-white text-black border-white shadow-[0_0_24px_rgba(255,255,255,0.16)]'
                  : 'bg-[#09090b] text-neutral-200 border-white/10 hover:border-white/30 hover:bg-[#111113]'
              }`}
            >
              <div className="flex items-center justify-between gap-1 mb-0.5">
                <span
                  className={`text-[10px] font-bold tabular-nums ${
                    isActive ? 'text-black/65' : 'text-neutral-500'
                  }`}
                >
                  {String(idx).padStart(2, '0')}
                </span>
                {style.usesWebGL && (
                  <span
                    className={`text-[9px] font-mono uppercase tracking-wider ${
                      isActive ? 'text-black/70' : 'text-neutral-500'
                    }`}
                  >
                    GL
                  </span>
                )}
              </div>
              <div className="text-[11px] font-bold leading-snug truncate">
                {style.arabicLabel}
              </div>
              <div
                className={`text-[10px] truncate mt-0.5 ${
                  isActive ? 'text-black/70' : 'text-neutral-500'
                }`}
              >
                {style.name}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
};
