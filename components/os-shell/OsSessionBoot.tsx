'use client';
import { useEffect, useLayoutEffect } from 'react';
import { useUserProfile } from '@/lib/queries/useUserProfile';
import { mapProfileToUser } from '@/lib/hooks/useAuthBootstrapper';
import { useSessionStore } from '@/lib/store/sessionStore';
import { useNavStore } from '@/lib/store/navStore';
import { useDemoStore } from '@/lib/demo/demoStore';
import { isLocalDemoFallback, readCookie } from '@/lib/api/http';
import { finishOnboarding } from '@/lib/os-prototype/onboarding';
import { isLocalPreview, isVercelPreviewHost } from '@/lib/os-prototype/flags';

/**
 * V1.6: /os lädt die CORE-Sitzung jetzt selbst (vorher nur über die klassische
 * Oberfläche „/“ – direkt geöffnet blieb /os ohne Nutzer). Liest nur das Profil,
 * keine Weiterleitungen, kein Logout – das bleibt Sache der klassischen Shell.
 */
export function OsSessionBoot() {
  const { data: profile } = useUserProfile();
  const setUser = useSessionStore((s) => s.setUser);
  const hasUser = useSessionStore((s) => Boolean(s.user));
  const activeCompanyId = useNavStore((s) => s.activeCompanyId);
  const setActiveCompany = useNavStore((s) => s.setActiveCompany);

  useLayoutEffect(() => {
    if (typeof window === 'undefined') return;
    const isLocalhost =
      process.env.NODE_ENV !== 'test' &&
      (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
    // Geschützte Vercel-Preview mit Beispieldaten (siehe flags.ts): wie lokal, aber ohne Cookies.
    const isPreviewHost = process.env.NODE_ENV !== 'test' && isVercelPreviewHost(window.location.hostname);
    if (
      isLocalhost &&
      useDemoStore.getState().demoCompanyId &&
      !new URLSearchParams(window.location.search).get('firma')
    ) {
      useDemoStore.getState().setDemoCompany(null);
    }
    const isLocalFallback =
      ((isLocalhost || isPreviewHost) && isLocalPreview()) ||
      isLocalDemoFallback() ||
      readCookie('mora_session') === 'local_demo_fallback' ||
      readCookie('mora_auth_token') === 'local_demo_fallback';
    const currentUser = useSessionStore.getState().user;
    if (isLocalFallback && (!currentUser || !currentUser.active_company_id || isLocalDemoFallback())) {
      if (isLocalhost || isPreviewHost) finishOnboarding();
      if (isLocalhost) {
        if (!readCookie('mora_auth_token')) {
          document.cookie = 'mora_session=local_demo_fallback; path=/; max-age=2592000; SameSite=Lax';
          document.cookie = 'mora_auth_token=local_demo_fallback; path=/; max-age=2592000; SameSite=Lax';
        }
      }
      setUser({
        id: currentUser?.id || 'user-demo-local',
        name: currentUser?.name || 'Marius',
        email: currentUser?.email || 'marius@saimor.world',
        role: currentUser?.role || 'owner',
        tenant_id: currentUser?.tenant_id || 'tenant-demo',
        is_demo: false,
        operational_state: 'operational',
        setup_required: false,
        active_company_id: 'company-local-demo',
        active_company_name: 'SAIMÔR HQ',
        company_count: 1,
        scope_source: 'persisted',
      });
      setActiveCompany('company-local-demo');
    }
  }, [setUser, setActiveCompany]);

  useEffect(() => {
    if (!profile) return;
    if (!hasUser || profile.user_id !== 'local-demo-user') {
      setUser(mapProfileToUser(profile));
    }
    if (profile.active_company_id && (!activeCompanyId || profile.user_id === 'local-demo-user')) {
      setActiveCompany(profile.active_company_id);
    }
  }, [profile, hasUser, setUser, activeCompanyId, setActiveCompany]);
  return null;
}
