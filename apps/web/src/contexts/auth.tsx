import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { endpoints, refreshSession, setAccessToken } from '../lib/api';
import type { User } from '../lib/types';

type AuthContextValue = { user: User | null; loading: boolean; signIn: (email: string, password: string) => Promise<User>; signOut: () => Promise<void>; reload: () => Promise<void> };
const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const reload = useCallback(async () => {
    const session = await refreshSession();
    setUser(session?.user ?? null);
  }, []);
  useEffect(() => { reload().finally(() => setLoading(false)); }, [reload]);
  const signIn = useCallback(async (email: string, password: string) => {
    const session = await endpoints.login(email, password);
    setAccessToken(session.accessToken); setUser(session.user); return session.user;
  }, []);
  const signOut = useCallback(async () => {
    try { await endpoints.logout(); } finally { setAccessToken(null); setUser(null); }
  }, []);
  const value = useMemo(() => ({ user, loading, signIn, signOut, reload }), [user, loading, signIn, signOut, reload]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
export function useAuth() { const value = useContext(AuthContext); if (!value) throw new Error('useAuth must be inside AuthProvider'); return value; }
