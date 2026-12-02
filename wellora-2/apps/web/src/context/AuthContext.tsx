"use client";

import type { AuthUserDTO, LoginInput, RegisterInput } from "@wellora/shared";
import { useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { ApiClientError, welloraApi } from "@/lib/api";

interface AuthContextValue {
  user: AuthUserDTO | null;
  loading: boolean;
  refreshUser: () => Promise<AuthUserDTO | null>;
  login: (input: LoginInput) => Promise<AuthUserDTO>;
  register: (input: RegisterInput) => Promise<AuthUserDTO>;
  logout: () => Promise<void>;
  setUser: React.Dispatch<React.SetStateAction<AuthUserDTO | null>>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUserDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  const refreshUser = useCallback(async (): Promise<AuthUserDTO | null> => {
    try {
      const data = await welloraApi.auth.me();
      setUser(data.user);
      return data.user;
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        setUser(null);
        return null;
      }
      setUser(null);
      return null;
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      await refreshUser();
      if (active) setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [refreshUser]);

  const login = useCallback(async (input: LoginInput) => {
    const data = await welloraApi.auth.login(input);
    setUser(data.user);
    return data.user;
  }, []);

  const register = useCallback(async (input: RegisterInput) => {
    const data = await welloraApi.auth.register(input);
    setUser(data.user);
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await welloraApi.auth.logout();
    } finally {
      setUser(null);
      router.push("/login");
    }
  }, [router]);

  return (
    <AuthContext.Provider
      value={{ user, loading, refreshUser, login, register, logout, setUser }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
