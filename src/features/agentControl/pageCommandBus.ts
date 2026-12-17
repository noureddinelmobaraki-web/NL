/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Pending Command Queue & Event Bus for deep React-state `page_command` execution
 * across lazy-loaded NL pages (Cinema, AI Images Studio, Quran).
 */

export const AGENT_PAGE_COMMAND_EVENT = 'nl:agent-page-command';
export const AGENT_TASK_COMPLETED_EVENT = 'nl:agent-task-completed';

export type AgentCommandPage = 'cinema' | 'ai_images' | 'quran' | 'vocal_remover';

export interface AgentPageCommandDetail {
  id: string;
  page: AgentCommandPage;
  command: string;
  params?: Record<string, unknown>;
  createdAt: number;
}

export interface AgentPageCommandAck {
  ok: boolean;
  message: string;
  data?: Record<string, unknown>;
}

export interface AgentTaskCompletedDetail {
  page: AgentCommandPage;
  status: 'success' | 'error';
  summary: string;
}

const PENDING_COMMAND_TTL_MS = 12_000;
const DEFAULT_ACK_TIMEOUT_MS = 3_500;

interface PendingResolverEntry {
  resolve: (result: AgentPageCommandAck) => void;
  timer: ReturnType<typeof setTimeout>;
}

const pendingQueue: AgentPageCommandDetail[] = [];
const pendingResolvers = new Map<string, PendingResolverEntry>();

function pruneExpiredCommands(now = Date.now()): void {
  for (let i = pendingQueue.length - 1; i >= 0; i -= 1) {
    if (now - pendingQueue[i].createdAt > PENDING_COMMAND_TTL_MS) {
      pendingQueue.splice(i, 1);
    }
  }
}

export function createPageCommandId(page: AgentCommandPage, command: string): string {
  return `pcmd_${page}_${command}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Enqueues a deep page command (TTL 12s), dispatches `AGENT_PAGE_COMMAND_EVENT`,
 * and awaits acknowledgement from the target page (with a 3.5s safety fallback timeout).
 */
export function enqueuePageCommand(
  detail: AgentPageCommandDetail,
  ackTimeoutMs = DEFAULT_ACK_TIMEOUT_MS,
): Promise<AgentPageCommandAck> {
  pruneExpiredCommands();
  pendingQueue.push(detail);

  return new Promise<AgentPageCommandAck>((resolve) => {
    const timer = setTimeout(() => {
      pendingResolvers.delete(detail.id);
      resolve({
        ok: false,
        message: `Command "${detail.command}" was queued for ${detail.page} but timed out awaiting confirmation.`,
      });
    }, Math.max(100, ackTimeoutMs));

    pendingResolvers.set(detail.id, { resolve, timer });

    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent<AgentPageCommandDetail>(AGENT_PAGE_COMMAND_EVENT, { detail }),
      );
    }
  });
}

/**
 * Called by target pages on mount to immediately drain and execute any commands
 * that were dispatched while the lazy chunk was still loading.
 */
export function consumePendingPageCommands(page: AgentCommandPage): AgentPageCommandDetail[] {
  pruneExpiredCommands();
  const matched: AgentPageCommandDetail[] = [];
  for (let i = pendingQueue.length - 1; i >= 0; i -= 1) {
    if (pendingQueue[i].page === page) {
      matched.unshift(pendingQueue[i]);
      pendingQueue.splice(i, 1);
    }
  }
  return matched;
}

/**
 * Acknowledges a handled page command, removing it from any pending queue
 * and resolving the dispatcher's waiting promise.
 */
export function ackPageCommand(id: string, result: AgentPageCommandAck): void {
  for (let i = pendingQueue.length - 1; i >= 0; i -= 1) {
    if (pendingQueue[i].id === id) {
      pendingQueue.splice(i, 1);
    }
  }
  const entry = pendingResolvers.get(id);
  if (entry) {
    clearTimeout(entry.timer);
    pendingResolvers.delete(id);
    entry.resolve(result);
  }
}

/**
 * Broadcasts an asynchronous background task completion (e.g., AI image generation done)
 * so CallEngineHost can update the Live Action HUD and inject a Live event to Elohim.
 */
export function emitAgentTaskCompleted(detail: AgentTaskCompletedDetail): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<AgentTaskCompletedDetail>(AGENT_TASK_COMPLETED_EVENT, { detail }),
  );
}

/**
 * Clears internal queues and pending timers (used in unit tests).
 */
export function resetPageCommandBus(): void {
  pendingQueue.length = 0;
  for (const [, entry] of pendingResolvers) {
    clearTimeout(entry.timer);
  }
  pendingResolvers.clear();
}
