/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * High-Precision Chat Vault Archiving Helper.
 * - Uses the exact canonical conversation ID (`conv.id`) so `chat/index.json` and
 *   `master_activity_index.json` stay single-entry with ZERO duplicate rows.
 * - Supports instant `keepalive` fallback if the user closes/leaves within the
 *   900ms cloud-sync debounce window after finishing a turn.
 */

import { recordUniversalVaultItem } from '../universalVault/universalVaultClient';
import { sanitizeConversationForCloud } from './chatCloudSync';
import type { ChatConversation } from './chatTypes';

export interface ArchiveChatTurnParams {
  conv: ChatConversation;
  user?: {
    id?: string | null;
    email?: string | null;
    user_metadata?: Record<string, unknown> | null;
  } | null;
  activeSkillsCount?: number;
  keepalive?: boolean;
}

export async function archiveChatConversationSnapshot(
  params: ArchiveChatTurnParams,
): Promise<boolean> {
  const { conv } = params;
  if (!conv?.id || conv.cloudStub || conv.messages.length === 0) return false;
  if (!/^[a-zA-Z0-9_-]{4,112}$/.test(conv.id)) return false;

  const sanitized = sanitizeConversationForCloud(conv);
  const lastUser = [...sanitized.messages].reverse().find((m) => m.role === 'user');
  const lastAssistant = [...sanitized.messages].reverse().find((m) => m.role === 'assistant');
  const generatedCount = sanitized.messages.reduce(
    (acc, m) => acc + (m.generatedImages?.length || 0),
    0,
  );
  const attachmentsCount = sanitized.messages.reduce(
    (acc, m) => acc + (m.attachments?.length || 0),
    0,
  );

  const summary =
    lastAssistant?.content?.slice(0, 240) ||
    lastUser?.content?.slice(0, 240) ||
    `${sanitized.messages.length} رسالة`;

  const res = await recordUniversalVaultItem({
    user: params.user,
    id: conv.id,
    category: 'chat',
    tool: 'chat',
    title: conv.title || 'محادثة جديدة',
    summary,
    mimeType: 'application/json',
    fileName: `${conv.id}.json`,
    fileJson: sanitized,
    keepalive: Boolean(params.keepalive),
    payload: {
      model: conv.modelId || 'auto',
      messageCount: sanitized.messages.length,
      generatedCount,
      attachmentsCount,
      activeSkillsCount: params.activeSkillsCount ?? 0,
      lastUserPrompt: (lastUser?.content || '').slice(0, 220),
      lastAssistantReply: (lastAssistant?.content || '').slice(0, 220),
    },
  });

  return Boolean(res);
}
