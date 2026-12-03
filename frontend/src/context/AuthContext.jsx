import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { authApi } from '../api/lumenApi';
import { tokenStorage } from '../api/httpClient';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [initialising, setInitialising] = useState(Boolean(tokenStorage.get()));

  const logout = useCallback(() => {
    tokenStorage.clear();
    setUser(null);
  }, []);

  const startSession = useCallback(({ token, user: sessionUser }) => {
    tokenStorage.set(token);
    setUser(sessionUser);
  }, []);

  useEffect(() => {
    if (!tokenStorage.get()) return;
    authApi
      .me()
      .then(({ user: me }) => setUser(me))
      .catch(() => tokenStorage.clear())
      .finally(() => setInitialising(false));
  }, []);

  useEffect(() => {
    const handler = () => logout();
    window.addEventListener('lumendx:unauthorized', handler);
    return () => window.removeEventListener('lumendx:unauthorized', handler);
  }, [logout]);

  const value = useMemo(() => ({ user, setUser, initialising, startSession, logout }), [user, initialising, startSession, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
