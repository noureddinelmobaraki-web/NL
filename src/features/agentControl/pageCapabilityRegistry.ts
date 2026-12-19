/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Progressive Disclosure Page Capability Registry, Live Command Handler Registry,
 * and Live Page State Reader Registry for the NL Agent Control Engine.
 *
 * Design guarantees:
 * - Static manifests resolve synchronously at t=0 (before lazy page chunks mount).
 * - Handler & state reader cleanups are identity-checked for React 18 StrictMode
 *   double-mounts and shared-wrapper page switches (e.g. CraftLabPage).
 * - Registering a live command handler immediately drains any queued commands from
 *   `pageCommandBus` that arrived while the page chunk was loading.
 */

import {
  ackPageCommand,
  consumePendingPageCommands,
  createPageCommandId,
  enqueuePageCommand,
  type AgentPageCommandAck,
} from './pageCommandBus';

export interface CompactCommandSpec {
  name: string;
  args?: string;
  tier?: 0 | 1 | 2;
  note?: string;
}

export interface CompactPageManifest {
  page: string;
  canonicalId?: string;
  inherits?: string | readonly string[];
  commands: readonly (string | CompactCommandSpec)[];
  confirmRequired?: readonly string[];
  forbidden?: readonly string[];
  limits?: readonly string[];
  modes?: readonly string[];
}

export type PageStateReader = (
  scope?: string,
) => Record<string, unknown> | Promise<Record<string, unknown>>;

export type PageCommandHandler = (
  command: string,
  params?: Record<string, unknown>,
  ctx?: { id?: string; signal?: AbortSignal },
) => AgentPageCommandAck | Promise<AgentPageCommandAck>;

export interface ExecutePageCommandOptions {
  ackTimeoutMs?: number;
  signal?: AbortSignal;
}

export interface PageCommandExecutionResult extends AgentPageCommandAck {
  errorCode?: 'TIMEOUT' | 'ABORTED' | 'CAPABILITY_NOT_FOUND' | 'EXECUTION_FAILED';
}

export interface PageStateReadResult {
  ok: boolean;
  state?: Record<string, unknown>;
  message: string;
  errorCode?: 'CAPABILITY_NOT_FOUND' | 'EXECUTION_FAILED';
}

const DEFAULT_HANDLER_TIMEOUT_MS = 3_500;

const PAGE_KEY_ALIASES: Record<string, string> = {
  movies: 'cinema',
  series: 'cinema',
  books: 'liquid_glass',
  audiobooks: 'liquid_glass',
  albums: 'liquid_glass',
  videos: 'liquid_glass',
  orbs: 'liquid_glass',
  three_d_lab: '3d_lab',
  threedlab: '3d_lab',
  nl_tv: 'tv',
  retro_world: 'retro',
};

const staticManifests = new Map<string, CompactPageManifest>();
const runtimeManifests = new Map<string, CompactPageManifest>();
const commandHandlers = new Map<string, PageCommandHandler>();
const stateReaders = new Map<string, PageStateReader>();

/**
 * Normalizes both snake_case canonical IDs (`ai_images`, `music_battle`, `3d_lab`)
 * and camelCase `PageId` values (`aiImages`, `musicBattle`, `threeDLab`) to one key.
 */
export function normalizeCapabilityPageKey(raw: string): string {
  const normalized = raw
    .trim()
    .replace(/([a-z\d])([A-Z])/g, '$1_$2')
    .toLowerCase()
    .replace(/^\/+/, '')
    .replace(/[\s-]+/g, '_');
  if (!normalized) return '';
  return PAGE_KEY_ALIASES[normalized] ?? normalized;
}

/**
 * Registers a pure-data static page manifest so `getPageCapabilities(page)` resolves
 * synchronously at t=0 even before a lazy-loaded React page mounts.
 */
export function registerStaticManifest(manifest: CompactPageManifest): void {
  const key = normalizeCapabilityPageKey(manifest.page);
  if (!key) return;
  staticManifests.set(key, manifest);
  if (manifest.canonicalId) {
    const canonicalKey = normalizeCapabilityPageKey(manifest.canonicalId);
    if (canonicalKey && canonicalKey !== key) {
      staticManifests.set(canonicalKey, manifest);
    }
  }
}

/**
 * Registers a live command handler for a mounted page and immediately drains
 * any pending commands queued in `pageCommandBus` during lazy chunk load.
 * Returns an identity-checked unregister function safe under React 18 StrictMode.
 */
export function registerPageCommandHandler(
  page: string,
  handler: PageCommandHandler,
): () => void {
  const key = normalizeCapabilityPageKey(page);
  if (!key) return () => {};

  commandHandlers.set(key, handler);

  const drained = consumePendingPageCommands(key);
  if (page !== key) {
    drained.push(...consumePendingPageCommands(page));
  }

  for (const cmd of drained) {
    void Promise.resolve()
      .then(() => handler(cmd.command, cmd.params, { id: cmd.id }))
      .then(
        (ack) => {
          ackPageCommand(cmd.id, ack);
        },
        (err: unknown) => {
          ackPageCommand(cmd.id, {
            ok: false,
            message: err instanceof Error ? err.message : 'Page command handler threw an error.',
          });
        },
      );
  }

  return () => {
    if (commandHandlers.get(key) === handler) {
      commandHandlers.delete(key);
    }
  };
}

/**
 * Convenience wrapper registering both a runtime manifest override and a live command handler.
 * Both registrations use identity-checked cleanup.
 */
export function registerPageCapabilities(
  manifest: CompactPageManifest,
  handler: PageCommandHandler,
): () => void {
  const key = normalizeCapabilityPageKey(manifest.page);
  if (!key) return () => {};

  runtimeManifests.set(key, manifest);
  const unregisterHandler = registerPageCommandHandler(key, handler);

  return () => {
    unregisterHandler();
    if (runtimeManifests.get(key) === manifest) {
      runtimeManifests.delete(key);
    }
  };
}

/**
 * Registers a live state reader for a mounted page.
 * Returns an identity-checked unregister function safe under React 18 StrictMode.
 */
export function registerPageStateReader(
  page: string,
  reader: PageStateReader,
): () => void {
  const key = normalizeCapabilityPageKey(page);
  if (!key) return () => {};

  stateReaders.set(key, reader);

  return () => {
    if (stateReaders.get(key) === reader) {
      stateReaders.delete(key);
    }
  };
}

/**
 * Synchronously retrieves the compact capability manifest for a page.
 * Prefers a mounted runtime manifest if present, falling back to the static catalog.
 */
export function getPageCapabilities(page: string): CompactPageManifest | null {
  const key = normalizeCapabilityPageKey(page);
  if (!key) return null;
  return runtimeManifests.get(key) ?? staticManifests.get(key) ?? null;
}

/**
 * Executes a semantic page command.
 * - If a live handler is mounted, invokes it directly with timeout + AbortSignal guards.
 * - Otherwise enqueues the command in `pageCommandBus` so a lazy-loading page drains it on mount.
 */
export async function executePageCommand(
  page: string,
  command: string,
  params?: Record<string, unknown>,
  options: ExecutePageCommandOptions = {},
): Promise<PageCommandExecutionResult> {
  const key = normalizeCapabilityPageKey(page);
  const trimmedCommand = command.trim();
  const ackTimeoutMs = Math.max(100, options.ackTimeoutMs ?? DEFAULT_HANDLER_TIMEOUT_MS);
  const signal = options.signal;

  if (!key || !trimmedCommand) {
    return {
      ok: false,
      message: 'Missing target page or command name.',
      errorCode: 'CAPABILITY_NOT_FOUND',
    };
  }

  if (signal?.aborted) {
    return {
      ok: false,
      message: 'aborted',
      errorCode: 'ABORTED',
    };
  }

  const handler = commandHandlers.get(key);
  if (handler) {
    return new Promise<PageCommandExecutionResult>((resolve) => {
      let settled = false;

      const finish = (result: PageCommandExecutionResult) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
        resolve(result);
      };

      const onAbort = () => {
        finish({
          ok: false,
          message: 'aborted',
          errorCode: 'ABORTED',
        });
      };

      const timer = setTimeout(() => {
        finish({
          ok: false,
          message: `Command "${trimmedCommand}" on "${key}" timed out after ${ackTimeoutMs}ms.`,
          errorCode: 'TIMEOUT',
        });
      }, ackTimeoutMs);

      if (signal) {
        signal.addEventListener('abort', onAbort, { once: true });
      }

      void Promise.resolve()
        .then(() => handler(trimmedCommand, params, { signal }))
        .then(
          (ack) => {
            finish(
              ack.ok
                ? ack
                : {
                    ...ack,
                    errorCode: 'EXECUTION_FAILED',
                  },
            );
          },
          (err: unknown) => {
            finish({
              ok: false,
              message: err instanceof Error ? err.message : 'Page command execution failed.',
              errorCode: 'EXECUTION_FAILED',
            });
          },
        );
    });
  }

  const ack = await enqueuePageCommand(
    {
      id: createPageCommandId(key, trimmedCommand),
      page: key,
      command: trimmedCommand,
      params,
      createdAt: Date.now(),
    },
    ackTimeoutMs,
    signal,
  );

  if (ack.ok) {
    return ack;
  }

  if (ack.message === 'aborted') {
    return { ...ack, errorCode: 'ABORTED' };
  }

  if (ack.message.includes('timed out')) {
    return { ...ack, errorCode: 'TIMEOUT' };
  }

  return { ...ack, errorCode: 'EXECUTION_FAILED' };
}

/**
 * Reads a compact live state snapshot from a mounted page's registered state reader.
 */
export async function readPageState(
  page: string,
  scope?: string,
): Promise<PageStateReadResult> {
  const key = normalizeCapabilityPageKey(page);
  if (!key) {
    return {
      ok: false,
      message: 'Missing target page for read_state.',
      errorCode: 'CAPABILITY_NOT_FOUND',
    };
  }

  const reader = stateReaders.get(key);
  if (!reader) {
    return {
      ok: false,
      message: `No live state reader is mounted for "${key}".`,
      errorCode: 'CAPABILITY_NOT_FOUND',
    };
  }

  try {
    const state = await reader(scope);
    return {
      ok: true,
      state,
      message: `Read live state for "${key}".`,
    };
  } catch (err: unknown) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : `Failed to read state for "${key}".`,
      errorCode: 'EXECUTION_FAILED',
    };
  }
}

export function hasLivePageHandler(page: string): boolean {
  const key = normalizeCapabilityPageKey(page);
  return key ? commandHandlers.has(key) : false;
}

export function hasLiveStateReader(page: string): boolean {
  const key = normalizeCapabilityPageKey(page);
  return key ? stateReaders.has(key) : false;
}

export function listRegisteredManifestPages(): string[] {
  const keys = new Set<string>([...staticManifests.keys(), ...runtimeManifests.keys()]);
  return Array.from(keys);
}

/**
 * Clears runtime handlers, state readers, and runtime manifest overrides (used in tests).
 * Static catalog manifests are preserved by default unless `clearStatic: true` is passed.
 */
export function resetPageCapabilityRegistry(options?: { clearStatic?: boolean }): void {
  runtimeManifests.clear();
  commandHandlers.clear();
  stateReaders.clear();
  if (options?.clearStatic) {
    staticManifests.clear();
  }
}
