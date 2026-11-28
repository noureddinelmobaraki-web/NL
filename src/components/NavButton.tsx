import { useState } from 'react';
import { LucideIcon } from 'lucide-react';
import { SmartLink } from './common/SmartLink';

interface NavButtonProps {
  icon: LucideIcon;
  label: string;
  onClick: (e: React.MouseEvent<HTMLElement>) => void;
  theme: string;
  href?: string;
  fullWidthOnMobile?: boolean;
  onMouseEnter?: () => void;
  onPointerDown?: () => void;
  index?: number;
}

export const NavButton = ({
  icon: Icon,
  label,
  onClick,
  theme,
  href,
  onMouseEnter,
  onPointerDown,
  index = 0,
}: NavButtonProps) => {
  const [expanded, setExpanded] = useState(false);

  const sharedProps = {
    onMouseEnter: () => {
      setExpanded(true);
      onMouseEnter?.();
    },
    onMouseLeave: () => {
      setExpanded(false);
    },
    onFocus: () => setExpanded(true),
    onBlur: () => setExpanded(false),
    onPointerDown: () => {
      setExpanded(true);
      onPointerDown?.();
    },
    'data-theme-variant': theme,
    'data-expanded': expanded ? 'true' : 'false',
    'aria-label': label,
    style: { ['--worm-idx' as string]: index } as React.CSSProperties,
  };

  const inner = (
    <>
      <span className="nl-top-nav__icon-wrap">
        <Icon className="nl-top-nav__icon" aria-hidden="true" />
      </span>
      <span className="nl-top-nav__label">{label}</span>
    </>
  );

  if (href) {
    return (
      <SmartLink
        href={href}
        onNavigate={(e) => {
          setExpanded(true);
          onClick(e);
        }}
        className={`nl-top-nav__button nl-liquid-interactive no-underline${expanded ? ' is-expanded' : ''}`}
        {...sharedProps}
      >
        {inner}
      </SmartLink>
    );
  }

  return (
    <button
      onClick={(e) => {
        setExpanded(true);
        onClick(e);
      }}
      className={`nl-top-nav__button nl-liquid-interactive${expanded ? ' is-expanded' : ''}`}
      type="button"
      {...sharedProps}
    >
      {inner}
    </button>
  );
};

