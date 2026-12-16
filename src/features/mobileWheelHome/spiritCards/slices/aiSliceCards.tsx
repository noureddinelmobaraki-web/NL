import type { SpiritCardRegistryMap } from '../spiritCardTypes';
import { AiImagesCard } from '../cards/ai/AiImagesCard';
import { AiVideoCard } from '../cards/ai/AiVideoCard';
import { AiStyleLabCard } from '../cards/ai/AiStyleLabCard';
import { VoiceCloningCard } from '../cards/ai/VoiceCloningCard';
import { TxtToAudioCard } from '../cards/ai/TxtToAudioCard';
import { ChatCard } from '../cards/ai/ChatCard';
import { CallCard } from '../cards/ai/CallCard';

const aiSliceCards: SpiritCardRegistryMap = {
  'ai-images': AiImagesCard,
  'ai-video': AiVideoCard,
  'ai-style-lab': AiStyleLabCard,
  'voice-cloning': VoiceCloningCard,
  'txt-to-audio': TxtToAudioCard,
  chat: ChatCard,
  call: CallCard,
};

export default aiSliceCards;
