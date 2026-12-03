import { createContext, ReactNode, useContext, useEffect, useMemo, useState } from 'react';
import { User } from '../models/models';
import { api, SessionResponse } from './api';
import { t } from '../i18n/i18n';
import { session } from './session';
import { useToasts } from './toast';

interface Auth {
  user: User | null;
  /** `false` mientras se recupera la sesión guardada al abrir la app. */
  ready: boolean;
  login(email: string, password: string, remember: boolean): Promise<User>;
  /** Abre la sesión con una respuesta que ya trae el token (p. ej. al verificar el correo). */
  startSession(response: SessionResponse, remember: boolean): Promise<User>;
  setUser(user: User): void;
  logout(): void;
}

const AuthContext = createContext<Auth | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const toasts = useToasts();

  useEffect(() => {
    session.onExpired(() => {
      setUser(null);
      toasts.info(t('core.session.expired'));
    });
    session
      .load()
      .then((token) => (token ? api.me().then(setUser) : undefined))
      // Token vencido o servidor caído: se continúa sin sesión.
      .catch(() => undefined)
      .finally(() => setReady(true));
  }, [toasts]);

  const auth = useMemo<Auth>(() => {
    const startSession = async (response: SessionResponse, remember: boolean) => {
      await session.save(response.accessToken, remember);
      await session.rememberEmail(remember ? response.user.email : null);
      setUser(response.user);
      return response.user;
    };
    return {
      user,
      ready,
      login: async (email, password, remember) =>
        startSession(await api.login(email, password, remember), remember),
      startSession,
      setUser,
      logout: () => {
        session.clear().catch(() => undefined);
        setUser(null);
      },
    };
  }, [user, ready]);

  return <AuthContext.Provider value={auth}>{children}</AuthContext.Provider>;
}

export function useAuth(): Auth {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error('useAuth requiere <AuthProvider>');
  return auth;
}
