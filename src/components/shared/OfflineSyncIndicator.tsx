import { useEffect, useRef, useState } from 'react';
import { useAppStore, isAdminUser } from '../../store/useAppStore';
import { subscribeToSyncState, processSyncQueue, retryFailedSyncItems } from '../../services/syncService';
import { getSyncQueueCount, getSyncQueue, clearSyncQueue, removeFromSyncQueue } from '../../services/offlineStorage';

export default function OfflineSyncIndicator() {
  const user = useAppStore((s) => s.user);
  const settings = useAppStore((s) => s.settings);
  const isOnline = useAppStore((s) => s.isOnline);
  const setIsOnline = useAppStore((s) => s.setIsOnline);
  const pendingSyncCount = useAppStore((s) => s.pendingSyncCount);
  const setPendingSyncCount = useAppStore((s) => s.setPendingSyncCount);
  const [isSyncing, setIsSyncing] = useState(false);
  const [showSyncedSuccess, setShowSyncedSuccess] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const successTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wasActiveRef = useRef(false);

  useEffect(() => {
    if (user?.id) {
      const initialCount = getSyncQueueCount(user.id);
      setPendingSyncCount(initialCount);
    }

    const handleOnline = () => {
      setIsOnline(true);
      if (user?.id) {
        processSyncQueue(user.id);
      }
    };

    const handleOffline = () => {
      setIsOnline(false);
    };

    const handleQueueUpdated = (e: Event) => {
      const customEvent = e as CustomEvent<{ count?: number }>;
      const count = customEvent?.detail?.count ?? (user?.id ? getSyncQueueCount(user.id) : 0);
      setPendingSyncCount(count);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('vardiyo-sync-queue-updated', handleQueueUpdated);

    const unsubscribe = subscribeToSyncState(({ isSyncing: syncing, pendingCount }) => {
      setIsSyncing(syncing);
      setPendingSyncCount(pendingCount);

      if (syncing || pendingCount > 0) {
        wasActiveRef.current = true;
      } else if (wasActiveRef.current && !syncing && pendingCount === 0) {
        wasActiveRef.current = false;
        setShowSyncedSuccess(true);
        if (successTimerRef.current) clearTimeout(successTimerRef.current);
        successTimerRef.current = setTimeout(() => setShowSyncedSuccess(false), 2500);
      }
    });

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('vardiyo-sync-queue-updated', handleQueueUpdated);
      unsubscribe();
      if (successTimerRef.current) {
        clearTimeout(successTimerRef.current);
      }
    };
  }, [user?.id, setIsOnline, setPendingSyncCount]);

  // Durum 1: İnternet var ve bekleyen hiçbir işlem yok
  if (isOnline && pendingSyncCount === 0 && !isSyncing && !showSyncedSuccess) {
    return null;
  }

  // Durum 2: Yeni eşitlendi, geçici başarı rozeti
  if (showSyncedSuccess && isOnline && pendingSyncCount === 0) {
    return (
      <div
        className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-900/30 text-emerald-300 border border-emerald-500/40 shadow-sm animate-fade-in"
        title="Tüm yerel işlemler başarıyla buluta eşitlendi."
      >
        <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span>
        <span>Eşitlendi</span>
      </div>
    );
  }

  // Durum 3: Eşitleniyor
  if (isSyncing) {
    return (
      <div
        className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-indigo-900/40 text-indigo-300 border border-indigo-500/40 shadow-sm animate-pulse"
        title="Kuyruktaki veriler buluta aktarılıyor..."
      >
        <span className="loading loading-spinner loading-xs text-indigo-400"></span>
        <span>Eşitleniyor ({pendingSyncCount})</span>
      </div>
    );
  }

  // Durum 4: Çevrimdışı (Offline) veya Hata Durumunda Bekleyen
  const queue = user?.id ? getSyncQueue(user.id) : [];
  const hasFailed = queue.some((i) => i.status === 'failed');

  return (
    <>
      <button
        onClick={() => {
          if (isOnline && user?.id) {
            processSyncQueue(user.id);
          }
          setShowModal(true);
        }}
        className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-900/30 text-amber-300 border border-amber-500/40 shadow-sm hover:bg-amber-900/50 transition-all cursor-pointer"
        title="Bekleyen işlemler var. Tıklayarak detay görebilirsiniz."
      >
        <span className="relative flex h-2 w-2">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
          <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500"></span>
        </span>
        <span>{pendingSyncCount} İşlem Çevrimiçi Bekliyor</span>
      </button>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-[#16191d] rounded-2xl border border-base-300 p-6 max-w-sm w-full shadow-2xl">
            <h3 className="text-lg font-bold text-base-content mb-2 flex items-center gap-2">
              <span className="text-amber-400">⚠️</span> Bekleyen İşlemler
            </h3>
            <p className="text-sm text-base-content/70 mb-4">
              Aşağıdaki işlemler cihazınızda kaydedildi ancak henüz buluta aktarılamadı. Hatalı bir kaydı listeden kaldırarak diğerlerinin eşitlenmesini sağlayabilirsiniz.
            </p>

            <ul className="text-xs space-y-2 mb-6 max-h-48 overflow-y-auto">
              {queue.map((item) => (
                <li
                  key={item.id}
                  className={`bg-base-200 p-2 rounded border font-mono text-base-content/80 flex flex-col gap-1 ${
                    item.status === 'failed' ? 'border-red-500/50' : 'border-base-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`font-bold ${item.status === 'failed' ? 'text-red-400' : 'text-amber-500'}`}>
                      {item.type} {item.status === 'failed' ? '(Hatalı)' : ''}
                    </span>
                    {user?.id && (
                      <button
                        type="button"
                        onClick={() => removeFromSyncQueue(user.id, item.id)}
                        className="text-[10px] text-red-400 hover:text-red-300 underline"
                      >
                        Kaldır
                      </button>
                    )}
                  </div>
                  {item.lastError && (
                    <span className="text-[10px] text-red-300/90 break-words">{item.lastError}</span>
                  )}
                  <span className="text-[10px] text-base-content/50 truncate">
                    {JSON.stringify(item.payload)}
                  </span>
                </li>
              ))}
            </ul>

            <div className="flex flex-col gap-2">
              <button
                className="btn btn-warning w-full shadow-lg shadow-warning/20"
                onClick={() => {
                  if (user?.id) {
                    if (hasFailed) retryFailedSyncItems(user.id);
                    else processSyncQueue(user.id);
                  }
                }}
              >
                Tekrar Senkronize Etmeyi Dene
              </button>
              {isAdminUser(user, settings) && (
                <button
                  className="btn btn-error w-full shadow-lg shadow-error/20"
                  onClick={() => {
                    if (window.confirm('DİKKAT: Kuyruktaki tüm işlemleri silmek üzeresiniz. Bu işlem geri alınamaz. Emin misiniz?')) {
                      if (user?.id) {
                        clearSyncQueue(user.id);
                        setShowModal(false);
                      }
                    }
                  }}
                >
                  Kuyruğu Zorla Temizle (Yönetici)
                </button>
              )}
              <button
                className="btn btn-outline border-base-300 text-base-content/70 w-full"
                onClick={() => setShowModal(false)}
              >
                Kapat
              </button>
              <div className="divider my-1"></div>
              <p className="text-xs text-base-content/50 text-center px-2">
                Hala hata alıyorsanız, lütfen bize bildirin:
              </p>
              <a href="/contact" className="btn btn-sm btn-ghost text-primary w-full">
                Destek & Geri Bildirim'e Git
              </a>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

