import type { SpiritCardRegistryMap } from '../spiritCardTypes';
import { PhotoLabCard } from '../cards/labs/PhotoLabCard';
import { VideoLabCard } from '../cards/labs/VideoLabCard';
import { AudioLabCard } from '../cards/labs/AudioLabCard';
import { DesignLabCard } from '../cards/labs/DesignLabCard';
import { MotionLabCard } from '../cards/labs/MotionLabCard';
import { VectorLabCard } from '../cards/labs/VectorLabCard';
import { ThreeDLabCard } from '../cards/labs/ThreeDLabCard';

const labsSliceCards: SpiritCardRegistryMap = {
  'photo-lab': PhotoLabCard,
  'video-lab': VideoLabCard,
  'audio-lab': AudioLabCard,
  'design-lab': DesignLabCard,
  'motion-lab': MotionLabCard,
  'vector-lab': VectorLabCard,
  '3d-lab': ThreeDLabCard,
};

export default labsSliceCards;
