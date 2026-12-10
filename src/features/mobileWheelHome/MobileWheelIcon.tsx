import { memo, useEffect } from 'react';
import { AnimatedIcon } from '../../components/launcher/icons/AnimatedIcon';
import { ensureAnimatedIconStyles } from '../../components/launcher/icons/iconRegistry';

export interface MobileWheelIconProps {
  name: string;
  size?: number;
  active?: boolean;
  className?: string;
}

export const MobileWheelIcon = memo(function MobileWheelIcon({
  name,
  size = 22,
  active = false,
  className = '',
}: MobileWheelIconProps) {
  useEffect(() => {
    ensureAnimatedIconStyles();
  }, []);

  return (
    <AnimatedIcon
      name={name}
      size={size}
      variant="orb"
      hovered={active}
      className={className}
    />
  );
});
