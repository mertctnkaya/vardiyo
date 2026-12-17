import type { User } from '@supabase/supabase-js';
import type { UserSettings, WorkLog, Reminder } from '../types';

export type SyncActionType = 
  | 'SAVE_WORK_LOG' 
  | 'DELETE_WORK_LOG' 
  | 'SAVE_WORK_LOG_BATCH'  
  | 'CLEAR_MONTH_LOGS' 
  | 'UPDATE_SETTINGS'
  | 'ADD_REMINDER'
  | 'TOGGLE_REMINDER'
  | 'DELETE_REMINDER';

export interface SyncQueueItem {
  id: string;
  type: SyncActionType;
  payload: any;
  timestamp: number;
  userId: string;
  retryCount?: number;
  lastError?: string;
  status?: 'pending' | 'failed';
}

const STORAGE_PREFIX = 'vardiyo_offline_';

const safeGet = <T>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch (err) {
    console.error(`[OfflineStorage] Read error for key ${key}:`, err);
    return fallback;
  }
};

const safeSet = (key: string, value: any): boolean => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (err) {
    console.error(`[OfflineStorage] Write error for key ${key}:`, err);
    return false;
  }
};

// --- AUTH USER CACHE (Offline-First Session) ---
export const getCachedAuthUser = (): User | null => {
  return safeGet<User | null>(`${STORAGE_PREFIX}auth_user`, null);
};

export const setCachedAuthUser = (user: User | null): void => {
  const key = `${STORAGE_PREFIX}auth_user`;
  if (!user) {
    try {
      localStorage.removeItem(key);
    } catch {
      // Ignore storage error
    }
    return;
  }
  safeSet(key, user);
};

// --- SETTINGS CACHE ---
export const getCachedSettings = (userId?: string): UserSettings | null => {
  const key = userId ? `${STORAGE_PREFIX}settings_${userId}` : `${STORAGE_PREFIX}settings_guest`;
  return safeGet<UserSettings | null>(key, null);
};

export const setCachedSettings = (userId: string | undefined, settings: UserSettings | null): void => {
  const key = userId ? `${STORAGE_PREFIX}settings_${userId}` : `${STORAGE_PREFIX}settings_guest`;
  safeSet(key, settings);
};

// --- WORK LOGS CACHE ---
export const getCachedWorkLogs = (userId: string): Record<string, WorkLog> => {
  const key = `${STORAGE_PREFIX}work_logs_${userId}`;
  return safeGet<Record<string, WorkLog>>(key, {});
};

export const setCachedWorkLogs = (userId: string, logs: Record<string, WorkLog>): void => {
  const key = `${STORAGE_PREFIX}work_logs_${userId}`;
  safeSet(key, logs);
};

export const updateSingleCachedWorkLog = (userId: string, log: WorkLog & { log_date: string }): void => {
  const current = getCachedWorkLogs(userId);
  current[log.log_date] = log;
  setCachedWorkLogs(userId, current);
};

export const deleteSingleCachedWorkLog = (userId: string, dateKey: string): void => {
  const current = getCachedWorkLogs(userId);
  delete current[dateKey];
  setCachedWorkLogs(userId, current);
};

export const mergeCachedWorkLogs = (userId: string, newLogs: Record<string, WorkLog>): void => {
  const current = getCachedWorkLogs(userId);
  const merged = { ...current, ...newLogs };
  setCachedWorkLogs(userId, merged);
};

export const reconcileMonthCachedWorkLogs = (
  userId: string,
  firstDay: string,
  lastDay: string,
  serverLogs: Record<string, WorkLog>,
  pendingDates: Set<string>
): void => {
  const current = getCachedWorkLogs(userId);
  const next: Record<string, WorkLog> = {};

  Object.keys(current).forEach((dateKey) => {
    const inRange = dateKey >= firstDay && dateKey <= lastDay;
    if (!inRange) {
      next[dateKey] = current[dateKey];
    } else if (pendingDates.has(dateKey)) {
      // Kuyrukta bekleyen yerel değişiklik varsa sunucu silse bile yerel halini koru
      next[dateKey] = current[dateKey];
    }
  });

  Object.keys(serverLogs).forEach((dateKey) => {
    if (!pendingDates.has(dateKey)) {
      next[dateKey] = serverLogs[dateKey];
    }
  });

  setCachedWorkLogs(userId, next);
};

export const deleteCachedMonthWorkLogs = (userId: string, firstDay: string, lastDay: string): void => {
  const current = getCachedWorkLogs(userId);
  Object.keys(current).forEach((dateKey) => {
    if (dateKey >= firstDay && dateKey <= lastDay) {
      delete current[dateKey];
    }
  });
  setCachedWorkLogs(userId, current);
};

// --- REMINDERS CACHE ---
export const getCachedReminders = (userId: string): Reminder[] => {
  const key = `${STORAGE_PREFIX}reminders_${userId}`;
  return safeGet<Reminder[]>(key, []);
};

export const setCachedReminders = (userId: string, reminders: Reminder[]): void => {
  const key = `${STORAGE_PREFIX}reminders_${userId}`;
  safeSet(key, reminders);
};

// --- SYNC QUEUE (FIFO) ---
export const getSyncQueue = (userId: string): SyncQueueItem[] => {
  const key = `${STORAGE_PREFIX}sync_queue_${userId}`;
  return safeGet<SyncQueueItem[]>(key, []);
};

export const addToSyncQueue = (userId: string, actionType: SyncActionType, payload: any): SyncQueueItem => {
  const queue = getSyncQueue(userId);
  const newItem: SyncQueueItem = {
    id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}_${Math.random()}`,
    type: actionType,
    payload,
    timestamp: Date.now(),
    userId
  };
  queue.push(newItem);
  const key = `${STORAGE_PREFIX}sync_queue_${userId}`;
  safeSet(key, queue);
  window.dispatchEvent(new CustomEvent('vardiyo-sync-queue-updated', { detail: { count: queue.length, userId } }));
  return newItem;
};

export const removeFromSyncQueue = (userId: string, id: string): void => {
  let queue = getSyncQueue(userId);
  queue = queue.filter(item => item.id !== id);
  const key = `${STORAGE_PREFIX}sync_queue_${userId}`;
  safeSet(key, queue);
  window.dispatchEvent(new CustomEvent('vardiyo-sync-queue-updated', { detail: { count: queue.length, userId } }));
};

export const updateSyncQueueItem = (userId: string, id: string, patch: Partial<SyncQueueItem>): void => {
  const queue = getSyncQueue(userId).map((item) =>
    item.id === id ? { ...item, ...patch } : item
  );
  const key = `${STORAGE_PREFIX}sync_queue_${userId}`;
  safeSet(key, queue);
  window.dispatchEvent(new CustomEvent('vardiyo-sync-queue-updated', { detail: { count: queue.length, userId } }));
};

export const getPendingWorkLogDates = (userId: string): Set<string> => {
  const dates = new Set<string>();
  const queue = getSyncQueue(userId);
  for (const item of queue) {
    if (item.type === 'SAVE_WORK_LOG' && item.payload?.log_date) {
      dates.add(String(item.payload.log_date));
    } else if (item.type === 'DELETE_WORK_LOG' && item.payload?.dateKey) {
      dates.add(String(item.payload.dateKey));
    } else if (item.type === 'SAVE_WORK_LOG_BATCH' && Array.isArray(item.payload?.dates)) {
      for (const d of item.payload.dates) {
        if (d?.log_date) dates.add(String(d.log_date));
      }
    }
  }
  return dates;
};

export const rewriteQueueReminderId = (userId: string, tempId: number, serverId: number): void => {
  const queue = getSyncQueue(userId);
  let changed = false;
  const updated = queue.map((item) => {
    if (
      (item.type === 'TOGGLE_REMINDER' || item.type === 'DELETE_REMINDER') &&
      item.payload?.id === tempId
    ) {
      changed = true;
      return { ...item, payload: { ...item.payload, id: serverId } };
    }
    return item;
  });

  if (changed) {
    safeSet(`${STORAGE_PREFIX}sync_queue_${userId}`, updated);
  }
};

export const removePendingTempReminder = (userId: string, tempId: number): boolean => {
  const queue = getSyncQueue(userId);
  const hasUnsyncedAdd = queue.some(
    (item) => item.type === 'ADD_REMINDER' && item.payload?._tempId === tempId
  );
  if (!hasUnsyncedAdd) return false;

  const filtered = queue.filter((item) => {
    if (item.type === 'ADD_REMINDER' && item.payload?._tempId === tempId) return false;
    if (
      (item.type === 'TOGGLE_REMINDER' || item.type === 'DELETE_REMINDER') &&
      item.payload?.id === tempId
    ) {
      return false;
    }
    return true;
  });

  const key = `${STORAGE_PREFIX}sync_queue_${userId}`;
  safeSet(key, filtered);
  window.dispatchEvent(new CustomEvent('vardiyo-sync-queue-updated', { detail: { count: filtered.length, userId } }));
  return true;
};

export const getSyncQueueCount = (userId?: string): number => {
  if (!userId) return 0;
  return getSyncQueue(userId).length;
};

export const clearSyncQueue = (userId: string): void => {
  const key = `${STORAGE_PREFIX}sync_queue_${userId}`;
  safeSet(key, []);
  window.dispatchEvent(new CustomEvent('vardiyo-sync-queue-updated', { detail: { count: 0 } }));
};

export const clearUserOfflineData = (userId?: string): void => {
  try {
    if (userId) {
      localStorage.removeItem(`${STORAGE_PREFIX}settings_${userId}`);
      localStorage.removeItem(`${STORAGE_PREFIX}work_logs_${userId}`);
      localStorage.removeItem(`${STORAGE_PREFIX}reminders_${userId}`);
      localStorage.removeItem(`${STORAGE_PREFIX}sync_queue_${userId}`);
    }
    // Remove all vardiyo_offline_* keys on sign-out to prevent PII residue on shared devices
    Object.keys(localStorage).forEach((key) => {
      if (key.startsWith(STORAGE_PREFIX)) {
        localStorage.removeItem(key);
      }
    });
    window.dispatchEvent(new CustomEvent('vardiyo-sync-queue-updated', { detail: { count: 0 } }));
  } catch (err) {
    console.error('[OfflineStorage] Clear error:', err);
  }
};

