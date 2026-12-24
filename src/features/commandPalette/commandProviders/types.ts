/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import type { CinemaTab, PageId } from '../../../context/navigationController';
import type { MediaKind } from '../../../core/routeCapabilityGraph';

export type CommandCategory = 'routes' | 'content' | 'actions' | 'recent' | 'handoff';

export interface CommandItem {
  readonly id: string;
  readonly category: CommandCategory;
  readonly title: string;
  readonly subtitle?: string;
  readonly keywords?: readonly string[];
  readonly score: number;
  readonly targetPage?: PageId;
  readonly cinemaTab?: CinemaTab;
  readonly liquidGlassMode?: 'orbs' | 'video' | 'sun' | 'books' | 'audiobooks';
  readonly targetRoute?: string;
  readonly itemId?: string;
  readonly mediaKind?: MediaKind;
  readonly commandPage?: string;
  readonly commandName?: string;
  readonly badge?: string;
}

export interface CommandQueryContext {
  readonly query: string;
  readonly activePage: PageId;
  readonly liquidGlassMode?: string;
  readonly isRtl: boolean;
  readonly signal?: AbortSignal;
}

export interface CommandProvider {
  readonly id: string;
  readonly category: CommandCategory;
  readonly isAsync?: boolean;
  readonly timeoutMs?: number;
  query(ctx: CommandQueryContext): Promise<readonly CommandItem[]> | readonly CommandItem[];
}
