import type { SpiritCardRegistryMap } from '../spiritCardTypes';
import { GamesCard } from '../cards/worlds/GamesCard';
import { RoomCard } from '../cards/worlds/RoomCard';
import { EarthCard } from '../cards/worlds/EarthCard';
import { XpCard } from '../cards/worlds/XpCard';
import { RetroCard } from '../cards/worlds/RetroCard';

const worldsSliceCards: SpiritCardRegistryMap = {
  games: GamesCard,
  room: RoomCard,
  earth: EarthCard,
  xp: XpCard,
  retro: RetroCard,
};

export default worldsSliceCards;
