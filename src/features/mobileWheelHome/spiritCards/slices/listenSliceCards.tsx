import type { SpiritCardRegistryMap } from '../spiritCardTypes';
import { MusicSpiritCard } from '../cards/listen/MusicSpiritCard';
import { MusicBattleSpiritCard } from '../cards/listen/MusicBattleSpiritCard';
import { RadioSpiritCard } from '../cards/listen/RadioSpiritCard';
import { OgAlbumsSpiritCard } from '../cards/listen/OgAlbumsSpiritCard';
import { AudiobooksSpiritCard } from '../cards/listen/AudiobooksSpiritCard';
import { QuranSpiritCard } from '../cards/listen/QuranSpiritCard';
import { AiMusicSpiritCard } from '../cards/listen/AiMusicSpiritCard';

const listenSliceCards: SpiritCardRegistryMap = {
  music: MusicSpiritCard,
  'music-battle': MusicBattleSpiritCard,
  radio: RadioSpiritCard,
  'og-albums': OgAlbumsSpiritCard,
  audiobooks: AudiobooksSpiritCard,
  quran: QuranSpiritCard,
  'ai-music': AiMusicSpiritCard,
};

export default listenSliceCards;
