import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { api, setUnauthorizedHandler } from "./api";
import type { User } from "./types";

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  debugMode: boolean;
  login: (email: string, password: string) => Promise<User>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [debugMode, setDebugMode] = useState(false);

  useEffect(() => {
    let active = true;

    setUnauthorizedHandler(() => {
      if (active) {
        setUser(null);
      }
    });

    api
      .config()
      .then((cfg) => {
        if (active) setDebugMode(!!cfg.debugMode);
      })
      .catch(() => {
        /* ignore */
      });

    api
      .me()
      .then((value) => {
        if (active) {
          setUser(value);
          if (value && typeof value.debugMode === "boolean") {
            setDebugMode(value.debugMode);
          }
        }
      })
      .catch(() => {
        if (active) {
          setUser(null);
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
      setUnauthorizedHandler(null);
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const value = await api.login(email, password);
    setUser(value);
    if (value && typeof value.debugMode === "boolean") {
      setDebugMode(value.debugMode);
    }
    return value;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } finally {
      setUser(null);
    }
  }, []);

  const refresh = useCallback(async () => {
    const value = await api.me();
    setUser(value);
  }, []);

  const value = useMemo(
    () => ({ user, loading, debugMode, login, logout, refresh }),
    [user, loading, debugMode, login, logout, refresh],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth deve ser usado dentro de AuthProvider.");
  }
  return context;
}
