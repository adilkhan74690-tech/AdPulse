import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { createApiClient } from '../lib/api';
import { DEMO_SESSION_STORAGE_KEY } from '../lib/constants';
import { Sentry } from '../instrument';

const AppContext = createContext(null);

export function AppProvider({
  children,
  clerkEnabled = false,
  authLoaded = true,
  isClerkSignedIn = false,
  clerkUserId = null,
  getToken = null,
}) {
  const [isDemoSession, setIsDemoSession] = useState(() => {
    try {
      return sessionStorage.getItem(DEMO_SESSION_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const [userProfile, setUserProfile] = useState(null);
  const [creditsBalance, setCreditsBalance] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [serverHealth, setServerHealth] = useState(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState(null);

  const isAuthenticated = isClerkSignedIn || isDemoSession;
  const activeDemoOnly = !isClerkSignedIn && isDemoSession;

  const api = useMemo(
    () =>
      createApiClient({
        getToken: isClerkSignedIn ? getToken : null,
        isDemoSession: activeDemoOnly,
      }),
    [isClerkSignedIn, getToken, activeDemoOnly]
  );

  // Sync Sentry user context whenever auth state changes.
  useEffect(() => {
    if (isClerkSignedIn && clerkUserId) {
      Sentry.setUser({ id: clerkUserId });
    } else if (activeDemoOnly) {
      Sentry.setUser({ id: 'demo_portfolio_reviewer', username: 'demo-reviewer' });
    } else {
      Sentry.setUser(null);
    }
  }, [isClerkSignedIn, clerkUserId, activeDemoOnly]);

  // Fetch public health metadata once (to detect MOCK_AI_GENERATION status for UI badges).
  useEffect(() => {
    let cancelled = false;
    api
      .getHealth()
      .then((data) => {
        if (!cancelled) setServerHealth(data);
      })
      .catch(() => {
        if (!cancelled) setServerHealth(null);
      });
    return () => {
      cancelled = true;
    };
  }, [api]);

  const refreshProfile = useCallback(async () => {
    if (!isAuthenticated) {
      setUserProfile(null);
      setCreditsBalance(null);
      setTransactions([]);
      setProfileError(null);
      return null;
    }

    setProfileLoading(true);
    setProfileError(null);
    try {
      const data = await api.getMe();
      setUserProfile(data.user);
      setCreditsBalance(data.user.credits_balance);
      setTransactions(data.transactions || []);
      return data;
    } catch (err) {
      setProfileError(err.message);
      return null;
    } finally {
      setProfileLoading(false);
    }
  }, [api, isAuthenticated]);

  useEffect(() => {
    if (authLoaded && isAuthenticated) {
      refreshProfile();
    } else if (!isAuthenticated) {
      setUserProfile(null);
      setCreditsBalance(null);
      setTransactions([]);
    }
  }, [authLoaded, isAuthenticated, refreshProfile]);

  const enableDemoMode = useCallback(() => {
    try {
      sessionStorage.setItem(DEMO_SESSION_STORAGE_KEY, 'true');
    } catch {
      // ignore storage errors in restricted contexts
    }
    setIsDemoSession(true);
  }, []);

  const exitDemoMode = useCallback(() => {
    try {
      sessionStorage.removeItem(DEMO_SESSION_STORAGE_KEY);
    } catch {
      // ignore
    }
    setIsDemoSession(false);
    setUserProfile(null);
    setCreditsBalance(null);
    setTransactions([]);
  }, []);

  const value = useMemo(
    () => ({
      api,
      clerkEnabled,
      authLoaded,
      isClerkSignedIn,
      isDemoSession: activeDemoOnly,
      isAuthenticated,
      userProfile,
      creditsBalance,
      setCreditsBalance,
      transactions,
      serverHealth,
      mockModeEnabled: Boolean(serverHealth?.config?.mockAiGeneration),
      profileLoading,
      profileError,
      refreshProfile,
      enableDemoMode,
      exitDemoMode,
    }),
    [
      api,
      clerkEnabled,
      authLoaded,
      isClerkSignedIn,
      activeDemoOnly,
      isAuthenticated,
      userProfile,
      creditsBalance,
      transactions,
      serverHealth,
      profileLoading,
      profileError,
      refreshProfile,
      enableDemoMode,
      exitDemoMode,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside <AppProvider>.');
  }
  return ctx;
}
