import type {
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

export interface BattleCatalogResult {
  competitors: BattleCompetitor[];
  provider: BattleProvider;
  fromCache: boolean;
  fetchedAt: number;
  eraExpandedNotice?: string;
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
