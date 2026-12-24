export type PlayItemType = 'song' | 'movie' | 'series';

const PLAY_ITEM_COOLDOWN_MS = 60_000;
const GLOBAL_PLAY_MIN_GAP_MS = 3_000;
const recentPlayAt = new Map<string, number>();
let lastAnyPlayAt = 0;

/**
 * تسجيل نقرة/فتح للترتيب. fire-and-forget:
 * لا يوقف ولا يرمي خطأً إلى الواجهة — لا يؤثر أبدًا على التشغيل.
 */
export function logPlay(p: {
  item_type: PlayItemType;
  item_id: string;
  media_type?: string | null;
  title?: string | null;
  seconds?: number;
}): void {
  const cleanId = String(p.item_id || '').trim();
  if (!cleanId) return;

  const now = Date.now();
  const key = `${p.item_type}:${cleanId}`;
  const prevItemAt = recentPlayAt.get(key) ?? 0;
  if (now - prevItemAt < PLAY_ITEM_COOLDOWN_MS) return;
  if (now - lastAnyPlayAt < GLOBAL_PLAY_MIN_GAP_MS) return;

  recentPlayAt.set(key, now);
  lastAnyPlayAt = now;
  if (recentPlayAt.size > 200) {
    const oldestKey = recentPlayAt.keys().next().value;
    if (oldestKey) recentPlayAt.delete(oldestKey);
  }

  void (async () => {
    try {
      const { supabase } = await import('../../../config/supabase');
      const { error } = await supabase.rpc('log_play', {
        p_item_type: p.item_type,
        p_item_id: cleanId,
        p_media_type: p.media_type ?? null,
        p_title: p.title ?? null,
        p_seconds: Math.max(0, Math.round(p.seconds ?? 0)),
      });
      if (error) console.debug('[logPlay]', error.message);
    } catch { /* noop */ }
  })();
}
