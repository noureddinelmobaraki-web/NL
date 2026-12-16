import type { SpiritCardRegistryMap } from '../spiritCardTypes';
import { BooksSpiritCard } from '../cards/read/BooksSpiritCard';
import { PoetrySpiritCard } from '../cards/read/PoetrySpiritCard';
import { MangaSpiritCard } from '../cards/read/MangaSpiritCard';
import { MagazinesSpiritCard } from '../cards/read/MagazinesSpiritCard';
import { PhotosMuseumsSpiritCard } from '../cards/read/PhotosMuseumsSpiritCard';

const readSliceCards: SpiritCardRegistryMap = {
  books: BooksSpiritCard,
  poetry: PoetrySpiritCard,
  manga: MangaSpiritCard,
  magazines: MagazinesSpiritCard,
  'photos-museums': PhotosMuseumsSpiritCard,
};

export default readSliceCards;
