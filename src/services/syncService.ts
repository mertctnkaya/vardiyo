import { supabase } from '../lib/supabaseClient';
import { isPermanentDbError } from './dbService';
import {
  getSyncQueue,
  removeFromSyncQueue,
  updateSyncQueueItem,
  rewriteQueueReminderId,
  getCachedReminders,
  setCachedReminders,
  type SyncQueueItem,
} from './offlineStorage';

const MAX_SYNC_RETRIES = 5;

let isSyncing = false;
type SyncListener = (status: { isSyncing: boolean; pendingCount: number; failedCount: number }) => void;
const listeners: Set<SyncListener> = new Set();

export const subscribeToSyncState = (listener: SyncListener): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

const getQueueCounts = (userId: string) => {
  const queue = getSyncQueue(userId);
  const failedCount = queue.filter((i) => i.status === 'failed').length;
  return {
    pendingCount: queue.length,
    failedCount,
  };
};

const notifyListeners = (userId: string) => {
  const { pendingCount, failedCount } = getQueueCounts(userId);
  listeners.forEach((fn) => fn({ isSyncing, pendingCount, failedCount }));
};

export const processSyncQueue = async (userId: string): Promise<boolean> => {
  if (!userId || isSyncing || !navigator.onLine) {
    return false;
  }

  const queue = getSyncQueue(userId).filter((item) => item.status !== 'failed');
  if (queue.length === 0) {
    notifyListeners(userId);
    return getSyncQueue(userId).length === 0;
  }

  isSyncing = true;
  notifyListeners(userId);

  try {
    for (const item of queue) {
      if (!navigator.onLine) {
        break;
      }

      const result = await executeSyncItem(item);
      if (result.ok) {
        removeFromSyncQueue(userId, item.id);
        notifyListeners(userId);
      } else {
        const nextRetry = (item.retryCount || 0) + 1;
        if (result.permanent || nextRetry >= MAX_SYNC_RETRIES) {
          updateSyncQueueItem(userId, item.id, {
            status: 'failed',
            retryCount: nextRetry,
            lastError: result.message,
          });
          notifyListeners(userId);
          continue;
        }

        updateSyncQueueItem(userId, item.id, {
          retryCount: nextRetry,
          lastError: result.message,
        });
        break;
      }
    }
  } catch (err) {
    console.error('[SyncService] Queue processing error:', err);
  } finally {
    isSyncing = false;
    notifyListeners(userId);
  }

  return getSyncQueue(userId).length === 0;
};

export const retryFailedSyncItems = async (userId: string): Promise<boolean> => {
  if (!userId) return false;
  const queue = getSyncQueue(userId);
  queue
    .filter((i) => i.status === 'failed')
    .forEach((i) => {
      updateSyncQueueItem(userId, i.id, { status: 'pending', retryCount: 0, lastError: undefined });
    });
  return processSyncQueue(userId);
};

type SyncExecResult = { ok: true } | { ok: false; permanent: boolean; message: string };

const toFailure = (err: unknown): SyncExecResult => {
  const message =
    err && typeof err === 'object' && 'message' in err && typeof (err as { message?: unknown }).message === 'string'
      ? (err as { message: string }).message
      : 'Bilinmeyen senkronizasyon hatası';
  return {
    ok: false,
    permanent: isPermanentDbError(err),
    message,
  };
};

const executeSyncItem = async (item: SyncQueueItem): Promise<SyncExecResult> => {
  try {
    switch (item.type) {
      case 'SAVE_WORK_LOG': {
        const { error } = await supabase
          .from('work_logs')
          .upsert(item.payload, { onConflict: 'user_id,log_date' });
        return error ? toFailure(error) : { ok: true };
      }

      case 'DELETE_WORK_LOG': {
        const { error } = await supabase
          .from('work_logs')
          .delete()
          .eq('user_id', item.userId)
          .eq('log_date', item.payload.dateKey);
        return error ? toFailure(error) : { ok: true };
      }

      case 'SAVE_WORK_LOG_BATCH': {
        const { error } = await supabase
          .from('work_logs')
          .upsert(item.payload.dates, { onConflict: 'user_id,log_date' });
        return error ? toFailure(error) : { ok: true };
      }

      case 'CLEAR_MONTH_LOGS': {
        const { error } = await supabase
          .from('work_logs')
          .delete()
          .eq('user_id', item.userId)
          .gte('log_date', item.payload.firstDay)
          .lte('log_date', item.payload.lastDay);
        return error ? toFailure(error) : { ok: true };
      }

      case 'UPDATE_SETTINGS': {
        const { role: _ignoredRole, premium_until: _ignoredPremium, ...safePayload } = item.payload || {};
        const { error } = await supabase
          .from('user_settings')
          .upsert(
            { user_id: item.userId, ...safePayload, updated_at: new Date().toISOString() },
            { onConflict: 'user_id' }
          );
        return error ? toFailure(error) : { ok: true };
      }

      case 'ADD_REMINDER': {
        const { _tempId, ...cleanPayload } = item.payload || {};
        const { data, error } = await supabase
          .from('reminders')
          .insert(cleanPayload)
          .select('id')
          .single();
        if (error) return toFailure(error);

        if (typeof _tempId === 'number' && data?.id) {
          rewriteQueueReminderId(item.userId, _tempId, data.id);
          const cached = getCachedReminders(item.userId);
          setCachedReminders(
            item.userId,
            cached.map((r) => (r.id === _tempId ? { ...r, id: data.id } : r))
          );
        }
        return { ok: true };
      }

      case 'TOGGLE_REMINDER': {
        const { error } = await supabase
          .from('reminders')
          .update({ is_completed: item.payload.is_completed })
          .eq('id', item.payload.id)
          .eq('user_id', item.userId);
        return error ? toFailure(error) : { ok: true };
      }

      case 'DELETE_REMINDER': {
        const { error } = await supabase
          .from('reminders')
          .delete()
          .eq('id', item.payload.id)
          .eq('user_id', item.userId);
        return error ? toFailure(error) : { ok: true };
      }

      default:
        console.warn('[SyncService] Unknown action type:', item);
        return { ok: true };
    }
  } catch (err) {
    console.error(`[SyncService] Failed to execute ${item.type}:`, err);
    return toFailure(err);
  }
};

