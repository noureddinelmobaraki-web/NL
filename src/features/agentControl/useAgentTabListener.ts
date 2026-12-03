/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import { useEffect, useRef } from 'react';
import type { PageId } from '../../context/navigationController';
import { AGENT_SWITCH_TAB_EVENT, type DispatchAgentEventDetail } from './types';

export function useAgentTabListener(
  page: PageId,
  onTabSwitch: (tab: string) => void,
): void {
  const cbRef = useRef(onTabSwitch);
  cbRef.current = onTabSwitch;

  useEffect(() => {
    const onEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<DispatchAgentEventDetail>).detail;
      if (detail?.page === page && detail.tab) {
        cbRef.current(detail.tab);
      }
    };
    window.addEventListener(AGENT_SWITCH_TAB_EVENT, onEvent);
    return () => window.removeEventListener(AGENT_SWITCH_TAB_EVENT, onEvent);
  }, [page]);
}
