/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Reusable React hook powering Admin ordering, inline renaming, Trash Bin hide/restore,
 * and instant global Supabase persistence for every NL creative studio.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { isAdmin } from '../../config/admin';
import { useAuthSessionOptional } from '../../context/AuthContext';
import {
  fetchAdminStudioRoutes,
  probeAdminSpaceRoute,
} from './studioAdminRoutesService';
import {
  OPAQUE_PINNED_ROUTE_KEY_RE,
  fetchStudioModelConfig,
  loadCachedStudioModelConfig,
  resolveBaseModelsForWindow,
  saveCachedStudioModelConfig,
  saveStudioModelConfig,
} from './studioModelConfigService';
import type {
  AdminActiveTestRoute,
  AdminModelRouteDescriptor,
  AdminRouteProbeResult,
  BaseStudioModelLike,
  ResolvedWindowModelsResult,
  StudioAdminModelConfig,
  StudioConfigId,
  StudioModelOverride,
  StudioSaveStatus,
} from './studioAdminTypes';

export interface UseStudioModelManagerOptions {
  onError?: (message: string) => void;
}

export interface StudioModelManagerHandle {
  studioId: StudioConfigId;
  config: StudioAdminModelConfig;
  isAdmin: boolean;
  isSaving: boolean;
  saveStatus: StudioSaveStatus;
  saveErrorMessage: string | null;
  lastSuccessToast: string | null;
  hasUnsavedChanges: boolean;
  isEditMode: boolean;
  setIsEditMode: React.Dispatch<React.SetStateAction<boolean>>;
  isTrashBinOpen: boolean;
  setIsTrashBinOpen: React.Dispatch<React.SetStateAction<boolean>>;
  adminRoutesByModel: Record<string, AdminModelRouteDescriptor[]>;
  isLoadingAdminRoutes: boolean;
  probeResultsBySpace: Record<string, AdminRouteProbeResult>;
  probingSpaceId: string | null;
  activeTestRoute: AdminActiveTestRoute | null;
  setActiveTestRoute: React.Dispatch<React.SetStateAction<AdminActiveTestRoute | null>>;
  refreshAdminRoutes: () => Promise<void>;
  probeRoute: (params: {
    spaceId?: string;
    modelId?: string;
    routeKey?: string;
  }) => Promise<AdminRouteProbeResult | null>;
  pinModelRoute: (modelId: string, routeKey: string) => Promise<boolean>;
  unpinModelRoute: (modelId: string) => Promise<boolean>;
  getPinnedRouteKey: (modelId: string) => string | undefined;
  moveModel: (
    windowKey: string,
    modelId: string,
    direction: 'up' | 'down',
    visibleModelIdsInWindow?: readonly string[],
  ) => void;
  updateModelOverride: (modelId: string, override: StudioModelOverride) => void;
  clearModelOverride: (modelId: string) => void;
  hideModelToTrash: (modelId: string) => void;
  restoreModelFromTrash: (modelId: string) => void;
  restoreAllFromTrash: () => void;
  resetWindowOrder: (windowKey: string) => void;
  saveChanges: (overrideConfig?: StudioAdminModelConfig) => Promise<boolean>;
  dismissFeedback: () => void;
  resolveModelsForWindow: <T extends BaseStudioModelLike>(
    windowKey: string,
    baseModels: readonly T[],
  ) => ResolvedWindowModelsResult<T>;
}

export function useStudioModelManager(
  studioId: StudioConfigId,
  options?: UseStudioModelManagerOptions,
): StudioModelManagerHandle {
  const auth = useAuthSessionOptional();
  const signedInEmail = auth?.user?.email?.trim() ?? '';
  const isAdminUser = isAdmin(signedInEmail);

  const [config, setConfig] = useState<StudioAdminModelConfig>(() =>
    loadCachedStudioModelConfig(studioId),
  );
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [saveStatus, setSaveStatus] = useState<StudioSaveStatus>('idle');
  const [saveErrorMessage, setSaveErrorMessage] = useState<string | null>(null);
  const [lastSuccessToast, setLastSuccessToast] = useState<string | null>(null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState<boolean>(false);
  const [isEditMode, setIsEditMode] = useState<boolean>(false);
  const [isTrashBinOpen, setIsTrashBinOpen] = useState<boolean>(false);

  const [adminRoutesByModel, setAdminRoutesByModel] = useState<
    Record<string, AdminModelRouteDescriptor[]>
  >({});
  const [isLoadingAdminRoutes, setIsLoadingAdminRoutes] = useState<boolean>(false);
  const [probeResultsBySpace, setProbeResultsBySpace] = useState<
    Record<string, AdminRouteProbeResult>
  >({});
  const [probingSpaceId, setProbingSpaceId] = useState<string | null>(null);
  const [activeTestRoute, setActiveTestRoute] =
    useState<AdminActiveTestRoute | null>(null);

  const toastTimerRef = useRef<number | null>(null);

  const showSuccessToast = useCallback((msg: string) => {
    setLastSuccessToast(msg);
    if (toastTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(toastTimerRef.current);
    }
    if (typeof window !== 'undefined') {
      toastTimerRef.current = window.setTimeout(() => {
        setLastSuccessToast(null);
        toastTimerRef.current = null;
      }, 4200);
    }
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isAdminUser) {
      setIsEditMode(false);
      setIsTrashBinOpen(false);
      setAdminRoutesByModel({});
      setProbeResultsBySpace({});
      setProbingSpaceId(null);
      setActiveTestRoute(null);
      return;
    }

    if (!signedInEmail) return;
    const controller = new AbortController();
    setIsLoadingAdminRoutes(true);

    void fetchAdminStudioRoutes(studioId, signedInEmail, controller.signal)
      .then((routes) => {
        if (!controller.signal.aborted) {
          setAdminRoutesByModel(routes);
        }
      })
      .catch(() => {
        /* non-fatal admin route discovery */
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoadingAdminRoutes(false);
        }
      });

    return () => controller.abort();
  }, [isAdminUser, signedInEmail, studioId]);

  useEffect(() => {
    const controller = new AbortController();
    setConfig(loadCachedStudioModelConfig(studioId));
    setHasUnsavedChanges(false);

    void fetchStudioModelConfig(studioId, controller.signal)
      .then((remote) => {
        if (!controller.signal.aborted) {
          setConfig(remote);
          setHasUnsavedChanges(false);
        }
      })
      .catch(() => {
        /* localStorage fallback already hydrated */
      });

    return () => controller.abort();
  }, [studioId]);

  const refreshAdminRoutes = useCallback(async () => {
    if (!isAdminUser || !signedInEmail) return;
    setIsLoadingAdminRoutes(true);
    try {
      const routes = await fetchAdminStudioRoutes(studioId, signedInEmail);
      setAdminRoutesByModel(routes);
    } catch {
      /* ignore transient fetch failure */
    } finally {
      setIsLoadingAdminRoutes(false);
    }
  }, [isAdminUser, signedInEmail, studioId]);

  const applyLocalMutation = useCallback(
    (updater: (prev: StudioAdminModelConfig) => StudioAdminModelConfig) => {
      setConfig((prev) => {
        const next = updater(prev);
        saveCachedStudioModelConfig(studioId, next);
        return next;
      });
      setHasUnsavedChanges(true);
      setSaveStatus('idle');
      setSaveErrorMessage(null);
    },
    [studioId],
  );

  const moveModel = useCallback(
    (
      windowKey: string,
      modelId: string,
      direction: 'up' | 'down',
      visibleModelIdsInWindow?: readonly string[],
    ) => {
      applyLocalMutation((prev) => {
        const baseList =
          visibleModelIdsInWindow && visibleModelIdsInWindow.length > 0
            ? [...visibleModelIdsInWindow]
            : [...(prev.windowOrders[windowKey] ?? [])];

        if (!baseList.includes(modelId)) {
          baseList.push(modelId);
        }
        const idx = baseList.indexOf(modelId);
        if (idx < 0) return prev;
        const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
        if (targetIdx < 0 || targetIdx >= baseList.length) return prev;

        const nextOrder = [...baseList];
        const tmp = nextOrder[idx];
        nextOrder[idx] = nextOrder[targetIdx];
        nextOrder[targetIdx] = tmp;

        return {
          ...prev,
          ...(windowKey === 'primary' ? { primaryOrder: nextOrder } : {}),
          ...(windowKey === 'extended' ? { extendedOrder: nextOrder } : {}),
          windowOrders: {
            ...prev.windowOrders,
            [windowKey]: nextOrder,
          },
        };
      });
    },
    [applyLocalMutation],
  );

  const updateModelOverride = useCallback(
    (modelId: string, override: StudioModelOverride) => {
      applyLocalMutation((prev) => {
        const nextOverrides = { ...prev.overrides };
        const existing = nextOverrides[modelId];
        const cleanName = override.customName?.trim().slice(0, 80) ?? '';
        const cleanDesc = override.customDescAr?.trim().slice(0, 220) ?? '';
        const pinnedRouteKey = existing?.pinnedRouteKey;
        const pinnedAt = existing?.pinnedAt;
        if (!cleanName && !cleanDesc && !pinnedRouteKey) {
          delete nextOverrides[modelId];
        } else {
          nextOverrides[modelId] = {
            ...(cleanName ? { customName: cleanName } : {}),
            ...(cleanDesc ? { customDescAr: cleanDesc } : {}),
            ...(pinnedRouteKey ? { pinnedRouteKey } : {}),
            ...(pinnedRouteKey && pinnedAt ? { pinnedAt } : {}),
          };
        }
        return {
          ...prev,
          overrides: nextOverrides,
        };
      });
    },
    [applyLocalMutation],
  );

  const clearModelOverride = useCallback(
    (modelId: string) => {
      applyLocalMutation((prev) => {
        const nextOverrides = { ...prev.overrides };
        delete nextOverrides[modelId];
        return {
          ...prev,
          overrides: nextOverrides,
        };
      });
    },
    [applyLocalMutation],
  );

  const hideModelToTrash = useCallback(
    (modelId: string) => {
      applyLocalMutation((prev) => {
        if (prev.hiddenModelIds.includes(modelId)) return prev;
        return {
          ...prev,
          hiddenModelIds: [...prev.hiddenModelIds, modelId],
        };
      });
    },
    [applyLocalMutation],
  );

  const restoreModelFromTrash = useCallback(
    (modelId: string) => {
      applyLocalMutation((prev) => ({
        ...prev,
        hiddenModelIds: prev.hiddenModelIds.filter((id) => id !== modelId),
      }));
    },
    [applyLocalMutation],
  );

  const restoreAllFromTrash = useCallback(() => {
    applyLocalMutation((prev) => ({
      ...prev,
      hiddenModelIds: [],
    }));
  }, [applyLocalMutation]);

  const resetWindowOrder = useCallback(
    (windowKey: string) => {
      applyLocalMutation((prev) => {
        const nextWindowOrders = { ...prev.windowOrders };
        delete nextWindowOrders[windowKey];
        return {
          ...prev,
          ...(windowKey === 'primary' ? { primaryOrder: [] } : {}),
          ...(windowKey === 'extended' ? { extendedOrder: [] } : {}),
          windowOrders: nextWindowOrders,
        };
      });
    },
    [applyLocalMutation],
  );

  const saveChanges = useCallback(
    async (overrideConfig?: StudioAdminModelConfig): Promise<boolean> => {
      if (!isAdminUser || !signedInEmail) {
        const msg = 'صلاحية الحفظ العالمي متاحة لحساب المسؤول المسجّل فقط.';
        setSaveErrorMessage(msg);
        setSaveStatus('error');
        options?.onError?.(msg);
        return false;
      }

      const targetConfig = overrideConfig ?? config;
      setIsSaving(true);
      setSaveStatus('saving');
      setSaveErrorMessage(null);

      try {
        const saved = await saveStudioModelConfig(
          studioId,
          targetConfig,
          signedInEmail,
        );
        setConfig(saved);
        setSaveStatus('saved');
        setHasUnsavedChanges(false);
        showSuccessToast('تم حفظ ترتيب وإعدادات الموديلات عالمياً في قاعدة البيانات.');
        return true;
      } catch (err) {
        const msg =
          err instanceof Error && err.message
            ? err.message
            : 'تعذر حفظ إعدادات الموديلات في Supabase.';
        setSaveStatus('error');
        setSaveErrorMessage(msg);
        options?.onError?.(msg);
        return false;
      } finally {
        setIsSaving(false);
      }
    },
    [config, isAdminUser, options, showSuccessToast, signedInEmail, studioId],
  );

  const probeRoute = useCallback(
    async (params: {
      spaceId?: string;
      modelId?: string;
      routeKey?: string;
    }): Promise<AdminRouteProbeResult | null> => {
      if (!isAdminUser || !signedInEmail) return null;
      const key =
        params.spaceId?.trim() ||
        (params.modelId && params.routeKey
          ? `${params.modelId}:${params.routeKey}`
          : 'probe');
      setProbingSpaceId(key);
      try {
        const result = await probeAdminSpaceRoute(
          { studioId, ...params },
          signedInEmail,
        );
        setProbeResultsBySpace((prev) => ({
          ...prev,
          ...(result.spaceId ? { [result.spaceId]: result } : {}),
          ...(params.spaceId ? { [params.spaceId]: result } : {}),
        }));
        return result;
      } catch (err) {
        const errResult: AdminRouteProbeResult = {
          ok: false,
          spaceId: params.spaceId || '',
          status: 'error',
          detail:
            err instanceof Error && err.message
              ? err.message
              : 'تعذر فحص المسار حالياً.',
        };
        if (params.spaceId) {
          setProbeResultsBySpace((prev) => ({
            ...prev,
            [params.spaceId!]: errResult,
          }));
        }
        return errResult;
      } finally {
        setProbingSpaceId(null);
      }
    },
    [isAdminUser, signedInEmail, studioId],
  );

  const pinModelRoute = useCallback(
    async (modelId: string, routeKey: string): Promise<boolean> => {
      if (!isAdminUser || !signedInEmail) return false;
      const cleanRouteKey = routeKey.trim();
      if (!OPAQUE_PINNED_ROUTE_KEY_RE.test(cleanRouteKey)) {
        return false;
      }
      const nextConfig: StudioAdminModelConfig = {
        ...config,
        overrides: {
          ...config.overrides,
          [modelId]: {
            ...config.overrides[modelId],
            pinnedRouteKey: cleanRouteKey,
            pinnedAt: new Date().toISOString(),
          },
        },
      };
      setConfig(nextConfig);
      saveCachedStudioModelConfig(studioId, nextConfig);
      setHasUnsavedChanges(true);
      return saveChanges(nextConfig);
    },
    [config, isAdminUser, saveChanges, signedInEmail, studioId],
  );

  const unpinModelRoute = useCallback(
    async (modelId: string): Promise<boolean> => {
      if (!isAdminUser || !signedInEmail) return false;
      const existing = config.overrides[modelId];
      if (!existing?.pinnedRouteKey) return true;
      const nextOverrides = { ...config.overrides };
      const { pinnedRouteKey: _rk, pinnedAt: _at, ...rest } = existing;
      if (rest.customName || rest.customDescAr) {
        nextOverrides[modelId] = rest;
      } else {
        delete nextOverrides[modelId];
      }
      const nextConfig: StudioAdminModelConfig = {
        ...config,
        overrides: nextOverrides,
      };
      setConfig(nextConfig);
      saveCachedStudioModelConfig(studioId, nextConfig);
      setHasUnsavedChanges(true);
      return saveChanges(nextConfig);
    },
    [config, isAdminUser, saveChanges, signedInEmail, studioId],
  );

  const getPinnedRouteKey = useCallback(
    (modelId: string): string | undefined => {
      const raw = config.overrides[modelId]?.pinnedRouteKey;
      return raw && OPAQUE_PINNED_ROUTE_KEY_RE.test(raw) ? raw : undefined;
    },
    [config.overrides],
  );

  const dismissFeedback = useCallback(() => {
    setSaveErrorMessage(null);
    setLastSuccessToast(null);
  }, []);

  const resolveModelsForWindow = useCallback(
    <T extends BaseStudioModelLike>(
      windowKey: string,
      baseModels: readonly T[],
    ): ResolvedWindowModelsResult<T> =>
      resolveBaseModelsForWindow(config, windowKey, baseModels),
    [config],
  );

  return {
    studioId,
    config,
    isAdmin: isAdminUser,
    isSaving,
    saveStatus,
    saveErrorMessage,
    lastSuccessToast,
    hasUnsavedChanges,
    isEditMode,
    setIsEditMode,
    isTrashBinOpen,
    setIsTrashBinOpen,
    adminRoutesByModel,
    isLoadingAdminRoutes,
    probeResultsBySpace,
    probingSpaceId,
    activeTestRoute,
    setActiveTestRoute,
    refreshAdminRoutes,
    probeRoute,
    pinModelRoute,
    unpinModelRoute,
    getPinnedRouteKey,
    moveModel,
    updateModelOverride,
    clearModelOverride,
    hideModelToTrash,
    restoreModelFromTrash,
    restoreAllFromTrash,
    resetWindowOrder,
    saveChanges,
    dismissFeedback,
    resolveModelsForWindow,
  };
}
