import { m } from 'framer-motion';
import { Volume2, VolumeX } from 'lucide-react';
import { useIntroMusic } from '../../hooks/useIntroMusic';
import { useGlassTier } from './glass/useGlassTier';

const LIQUID_HOVER = { scale: 1.05 };
const LIQUID_TAP = { scale: 0.93 };
const LIQUID_SPRING = { type: 'spring' as const, stiffness: 520, damping: 24, mass: 0.6 };

const FROST_TAP = { scale: 0.94 };
const FROST_TWEEN = { type: 'tween' as const, duration: 0.12 };

const LITE_TAP = { opacity: 0.8 };
const LITE_TWEEN = { type: 'tween' as const, duration: 0.08 };

export function LauncherSound() {
  const { isIntroPlaying, toggleIntro } = useIntroMusic(0.6);
  const glassTier = useGlassTier();

  const hoverProps = glassTier === 'liquid' ? LIQUID_HOVER : undefined;
  const tapProps =
    glassTier === 'liquid' ? LIQUID_TAP : glassTier === 'frost' ? FROST_TAP : LITE_TAP;
  const transitionProps =
    glassTier === 'liquid' ? LIQUID_SPRING : glassTier === 'frost' ? FROST_TWEEN : LITE_TWEEN;

  return (
    <m.button
      type="button"
      className={`nl-sound-btn ${isIntroPlaying ? 'is-on' : ''}`}
      onClick={toggleIntro}
      whileHover={hoverProps}
      whileTap={tapProps}
      transition={transitionProps}
      aria-pressed={isIntroPlaying}
      aria-label={isIntroPlaying ? 'Mute music' : 'Enable sound and play intro music'}
      title={isIntroPlaying ? 'Sound on' : 'Tap for sound'}
    >
      <span className="nl-sound-ico" aria-hidden="true">
        {isIntroPlaying ? <Volume2 size={17} /> : <VolumeX size={17} />}
      </span>
    </m.button>
  );
}
