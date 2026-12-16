import type { SpiritCardRegistryMap } from '../spiritCardTypes';
import { PdfLabCard } from '../cards/utilities/PdfLabCard';
import { DeckLabCard } from '../cards/utilities/DeckLabCard';
import { SheetLabCard } from '../cards/utilities/SheetLabCard';
import { WordLabCard } from '../cards/utilities/WordLabCard';
import { CadLabCard } from '../cards/utilities/CadLabCard';
import { BgReCard } from '../cards/utilities/BgReCard';
import { ConverterCard } from '../cards/utilities/ConverterCard';
import { SubCard } from '../cards/utilities/SubCard';

const utilitiesSliceCards: SpiritCardRegistryMap = {
  'pdf-lab': PdfLabCard,
  'deck-lab': DeckLabCard,
  'sheet-lab': SheetLabCard,
  'word-lab': WordLabCard,
  'cad-lab': CadLabCard,
  'bg-re': BgReCard,
  converter: ConverterCard,
  sub: SubCard,
};

export default utilitiesSliceCards;
