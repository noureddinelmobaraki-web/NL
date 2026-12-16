import type { SpiritCardRegistryMap } from '../spiritCardTypes';
import { MoviesSpiritCard } from '../cards/watch/MoviesSpiritCard';
import { AnimeSpiritCard } from '../cards/watch/AnimeSpiritCard';
import { CartoonSpiritCard } from '../cards/watch/CartoonSpiritCard';
import { SharatSpiritCard } from '../cards/watch/SharatSpiritCard';
import { TvSpiritCard } from '../cards/watch/TvSpiritCard';
import { NoirSpiritCard } from '../cards/watch/NoirSpiritCard';
import { CommercialsSpiritCard } from '../cards/watch/CommercialsSpiritCard';

const watchSliceCards: SpiritCardRegistryMap = {
  movies: MoviesSpiritCard,
  anime: AnimeSpiritCard,
  cartoon: CartoonSpiritCard,
  sharat: SharatSpiritCard,
  tv: TvSpiritCard,
  noir: NoirSpiritCard,
  commercials: CommercialsSpiritCard,
};

export default watchSliceCards;
