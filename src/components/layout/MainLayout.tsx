import { useEffect, Suspense } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import PageLoader from '../shared/PageLoader';
import { useShiftCalculator } from '../../hooks/useShiftCalculator';
import { supabase } from '../../lib/supabaseClient';
import { useAppStore, isAdminUser } from '../../store/useAppStore';
import { fetchUserSettings } from '../../services/dbService';
import { processSyncQueue } from '../../services/syncService';
import { clearUserOfflineData, getCachedAuthUser, setCachedAuthUser } from '../../services/offlineStorage';
import { useCVStore } from '../../store/useCVStore';

import Navbar from './Navbar';
import Sidebar from './SidebarMobile';
import Footer from './Footer';
import CookieBanner from '../shared/CookieBanner';
import PWAInstallPrompt from '../shared/PWAInstallPrompt';
import InAppReviewPrompt from '../shared/InAppReviewPrompt';
import PwaUpdatePrompt from '../shared/PwaUpdatePrompt';
import ToastContainer from '../shared/ToastContainer';
import ErrorBoundary from '../shared/ErrorBoundary';
import { useMobileBackHandler } from '../../hooks/useMobileBackHandler';
import { useInAppUpdate } from '../../hooks/useInAppUpdate';
import { useToastStore } from '../../store/useToastStore';
import { isNative } from '../../utils/isNative';
import { initNativePushNotifications } from '../../lib/fcmPush';
import { LocalNotifications } from '@capacitor/local-notifications';

export default function MainLayout() {
  useMobileBackHandler();
  useInAppUpdate();

  const shiftContext = useShiftCalculator();
  const user = useAppStore((s) => s.user);
  const settings = useAppStore((s) => s.settings);
  const setUser = useAppStore((s) => s.setUser);
  const setSession = useAppStore((s) => s.setSession);
  const setSettings = useAppStore((s) => s.setSettings);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const handleFocusIn = (e: FocusEvent) => {
      const target = e.target as HTMLElement;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        setTimeout(() => {
          target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 300);
      }
    };

    window.addEventListener('focusin', handleFocusIn);
    return () => window.removeEventListener('focusin', handleFocusIn);
  }, []);

  useEffect(() => {
    let unreadSub: any;

    const loadSettings = async (userId: string) => {
      const settingsData = await fetchUserSettings(userId);
      if (settingsData) {
        setSettings(settingsData);
      }
      processSyncQueue(userId);
      if (isNative()) {
        initNativePushNotifications(userId).catch(() => {});
      }

      // Fetch initial unread count
      const fetchInitial = async () => {
        const { count } = await supabase
          .from('contact_messages')
          .select('*', { count: 'exact', head: true })
          .eq('user_id', userId)
          .eq('is_read_by_user', false);

        if (count !== null) {
          useAppStore.getState().setUnreadTicketCount(count);
        }
      };
      fetchInitial();

      // Realtime subscription for unread count
      if (unreadSub) {
        supabase.removeChannel(unreadSub);
      }

      unreadSub = supabase
        .channel(`main_layout_unread_${userId}_${Date.now()}`)
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'ticket_replies', filter: `user_id=eq.${userId}` },
          (payload) => {
            if (payload.new.sender_id !== userId) {
              const fetchCount = async () => {
                const { count } = await supabase
                  .from('contact_messages')
                  .select('*', { count: 'exact', head: true })
                  .eq('user_id', userId)
                  .eq('is_read_by_user', false);

                if (count !== null) {
                  const current = useAppStore.getState().unreadTicketCount;
                  useAppStore.getState().setUnreadTicketCount(count);
                  if (count > current) {
                    const { addToast } = useToastStore.getState();
                    addToast('Destek talebinize yanıt geldi!', 'info');
                  }
                }
              };
              fetchCount();
            }
          }
        )
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` },
          async (payload: any) => {
            const notif = payload.new;
            if (notif) {
              const { addToast } = useToastStore.getState();
              addToast(`${notif.title}: ${notif.message}`, 'info');

              if (isNative()) {
                try {
                  await LocalNotifications.schedule({
                    notifications: [
                      {
                        id: Math.floor(Math.random() * 100000),
                        title: notif.title || 'Vardiyo Bildirimi',
                        body: notif.message || '',
                      }
                    ]
                  });
                } catch (e) {
                  console.warn('Local notification error:', e);
                }
              }
            }
          }
        )
        .subscribe();
    };

    let lastLoadedUserId: string | null = null;
    const ensureSettingsLoaded = (userId: string) => {
      if (lastLoadedUserId === userId) return;
      lastLoadedUserId = userId;
      loadSettings(userId);
    };

    supabase.auth.getSession()
      .then(({ data: { session } }) => {
        if (session?.user) {
          setCachedAuthUser(session.user);
          setSession(session);
          setUser(session.user);
          ensureSettingsLoaded(session.user.id);
        } else if (typeof navigator !== 'undefined' && !navigator.onLine) {
          const cachedUser = getCachedAuthUser();
          if (cachedUser) {
            setUser(cachedUser);
            ensureSettingsLoaded(cachedUser.id);
          }
        } else {
          setSession(null);
          setUser(null);
        }
      })
      .catch(() => {
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          const cachedUser = getCachedAuthUser();
          if (cachedUser) {
            setUser(cachedUser);
            ensureSettingsLoaded(cachedUser.id);
          }
        }
      });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (session?.user) {
        setCachedAuthUser(session.user);
        setSession(session);
        setUser(session.user);
        ensureSettingsLoaded(session.user.id);
      } else if (event !== 'SIGNED_OUT' && typeof navigator !== 'undefined' && !navigator.onLine) {
        const cachedUser = getCachedAuthUser();
        if (cachedUser) {
          setUser(cachedUser);
          ensureSettingsLoaded(cachedUser.id);
        }
      } else {
        lastLoadedUserId = null;
        setSession(null);
        setUser(null);
        setSettings(null);
        useCVStore.getState().resetForm();
        if (event === 'SIGNED_OUT') {
          clearUserOfflineData();
        }

        if (unreadSub) {
          supabase.removeChannel(unreadSub);
          unreadSub = null;
        }
      }
    });

    return () => {
      subscription.unsubscribe();
      if (unreadSub) supabase.removeChannel(unreadSub);
    };
  }, [setUser, setSession, setSettings]);

  const closeDrawer = () => {
    const drawer = document.getElementById('mobile-drawer') as HTMLInputElement;
    if (drawer) drawer.checked = false;
  };

  const handleLogout = async () => {
    clearUserOfflineData(user?.id);
    useCVStore.getState().resetForm();
    await supabase.auth.signOut();
    closeDrawer();
    navigate('/login');
  };

  const isFounder = isAdminUser(user, settings);

  return (
    <div className="drawer">
      <input id="mobile-drawer" type="checkbox" className="drawer-toggle" />

      <div className="drawer-content relative flex flex-col min-h-screen bg-base-300 items-center pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
        <Navbar user={user} isFounder={isFounder} onLogout={handleLogout} />

        <div className={`w-full pb-12 flex flex-col items-center flex-grow ${location.pathname === '/' ? '' : 'max-w-5xl px-4 sm:px-6'}`}>
          <ErrorBoundary resetKey={location.pathname}>
            <Suspense fallback={<PageLoader />}>
              <Outlet context={shiftContext} />
            </Suspense>
          </ErrorBoundary>
        </div>

        <Footer />
      </div>

      <Sidebar user={user} isFounder={isFounder} onLogout={handleLogout} onClose={closeDrawer} />

      <CookieBanner />
      <PWAInstallPrompt />
      <InAppReviewPrompt />
      <PwaUpdatePrompt />
      <ToastContainer />
    </div>
  );
}
