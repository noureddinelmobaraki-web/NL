/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import { NlStagLoader } from '../common/NlStagLoader';

interface PageLoaderProps {
  pageType: 'cinema' | 'tv' | 'games' | 'retro';
}

export function PageLoader({ pageType }: PageLoaderProps) {
  void pageType;
  return <NlStagLoader variant="fullscreen" />;
}

