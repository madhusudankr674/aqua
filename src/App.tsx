import React, { useCallback, useEffect, useState } from 'react';
import { Droplets, Loader2 } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginPage } from './components/LoginPage';
import { DashboardShell, type WorkspaceTab } from './components/DashboardShell';

function parseRoute(pathname: string): {
  kind: 'login' | 'signup' | 'overview' | 'reports' | 'profile' | 'complaint';
  complaintId: string | null;
} {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/login') return { kind: 'login', complaintId: null };
  if (clean === '/signup') return { kind: 'signup', complaintId: null };
  if (clean === '/reports') return { kind: 'reports', complaintId: null };
  if (clean === '/profile') return { kind: 'profile', complaintId: null };
  if (clean.startsWith('/complaints/')) {
    const id = decodeURIComponent(clean.slice('/complaints/'.length));
    if (id) return { kind: 'complaint', complaintId: id };
  }
  return { kind: 'overview', complaintId: null };
}

function navigateTo(path: string, replace = false) {
  if (window.location.pathname === path) return;
  if (replace) {
    window.history.replaceState({}, '', path);
  } else {
    window.history.pushState({}, '', path);
  }
}

function AquaConnectApp() {
  const { user, authReady } = useAuth();
  const [pathname, setPathname] = useState<string>(() => window.location.pathname);

  useEffect(() => {
    const handlePopState = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const pushPath = useCallback((path: string, replace = false) => {
    navigateTo(path, replace);
    setPathname(path);
  }, []);

  const route = parseRoute(pathname);

  // Sync URL cleanly for signed-out vs signed-in states
  useEffect(() => {
    if (!authReady) return;
    if (!user && route.kind !== 'login' && route.kind !== 'signup') {
      pushPath('/login', true);
    } else if (user && (route.kind === 'login' || route.kind === 'signup')) {
      pushPath('/', true);
    }
  }, [authReady, user, route.kind, pushPath]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#070D14] text-slate-100 flex flex-col items-center justify-center gap-3">
        <div className="inline-flex items-center gap-2 text-slate-200">
          <Droplets className="w-5 h-5 text-sky-400" />
          <span className="font-display text-lg font-semibold tracking-tight">Aqua Connect</span>
        </div>
        <Loader2 className="w-4 h-4 animate-spin text-slate-500" />
      </div>
    );
  }

  if (!user) {
    return (
      <LoginPage
        initialMode={route.kind === 'signup' ? 'signup' : 'signin'}
        onModeChange={(next) => pushPath(next === 'signup' ? '/signup' : '/login', true)}
      />
    );
  }

  const activeTab: WorkspaceTab =
    route.kind === 'reports' || route.kind === 'complaint'
      ? 'reports'
      : route.kind === 'profile'
      ? 'profile'
      : 'overview';

  return (
    <DashboardShell
      activeTab={activeTab}
      selectedComplaintId={route.complaintId}
      onNavigateTab={(tab) => {
        if (tab === 'overview') pushPath('/');
        else if (tab === 'reports') pushPath('/reports');
        else pushPath('/profile');
      }}
      onSelectComplaint={(id) => {
        if (id) pushPath(`/complaints/${encodeURIComponent(id)}`);
        else pushPath('/reports');
      }}
    />
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <AquaConnectApp />
      </AuthProvider>
    </ErrorBoundary>
  );
}
