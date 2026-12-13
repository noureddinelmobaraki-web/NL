import type {
  BattleBracketSize,
  BattleCompetitor,
  BattleCompetitorScope,
  BattleProvider,
  BattleYearFilter,
} from '../types/battleTypes';

export interface BattleCatalogQuery {
  countryCode: string;
  genreId: string;
  searchTerm?: string;
  scope: BattleCompetitorScope;
  limit: number;
  yearFilter?: BattleYearFilter | null;
  signal?: AbortSignal;
}

export interface InsufficientVerifiedPoolInfo {
  foundCount: number;
  requiredCount: number;
  countryCode: string;
  genreId: string;
  scope: BattleCompetitorScope;
  hasYearFilter: boolean;
}

export interface BattleCatalogResult {
  competitors: BattleCompetitor[];
  provider: BattleProvider;
  fromCache: boolean;
  fetchedAt: number;
  eraExpandedNotice?: string;
  downsizedBracketSize?: BattleBracketSize;
  autoDownsizeNotice?: string;
  insufficientVerifiedPool?: InsufficientVerifiedPoolInfo;
}

export interface BattleCatalogProvider {
  readonly id: BattleProvider;
  readonly priority: number;
  fetchCatalog(query: BattleCatalogQuery): Promise<BattleCompetitor[]>;
  resolveFreshPreview?(
    competitor: BattleCompetitor,
    signal?: AbortSignal,
  ): Promise<string | null>;
}
