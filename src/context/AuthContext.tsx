import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { apiFetch, setAuthToken } from '../lib/api.ts';
import type { AvailabilityStatus, SkillItem, UserProfile } from '../types/index.ts';

interface SignupInput {
  fullName: string;
  email: string;
  password: string;
  college: string;
  year: UserProfile['year'];
  major: string;
  availability: AvailabilityStatus;
  skills?: SkillItem[];
  interests?: string[];
}

interface AuthContextValue {
  user: UserProfile | null;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<void>;
  signup: (input: SignupInput) => Promise<void>;
  loginDemo: (userId?: string) => Promise<void>;
  logout: () => Promise<void>;
  deleteAccount: (payload: { confirmation: string; password?: string }) => Promise<void>;
  refreshUser: () => Promise<void>;
  updateUserLocal: (user: UserProfile) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);

  const login = useCallback(async (email: string, password: string) => {
    const res = await apiFetch<{ token: string; user: UserProfile }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setAuthToken(res.token);
    setUser(res.user);
  }, []);

  const signup = useCallback(async (input: SignupInput) => {
    const res = await apiFetch<{ token: string; user: UserProfile }>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    setAuthToken(res.token);
    setUser(res.user);
  }, []);

  const loginDemo = useCallback(async (userId?: string) => {
    const res = await apiFetch<{ token: string; user: UserProfile }>('/api/auth/demo', {
      method: 'POST',
      body: JSON.stringify({ userId }),
    });
    setAuthToken(res.token);
    setUser(res.user);
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Clear local session even if server request fails
    }
    setAuthToken(null);
    setUser(null);
  }, []);

  const deleteAccount = useCallback(async (payload: { confirmation: string; password?: string }) => {
    await apiFetch<{ ok: boolean }>('/api/profile/delete', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setAuthToken(null);
    setUser(null);
  }, []);

  const refreshUser = useCallback(async () => {
    const res = await apiFetch<{ user: UserProfile }>('/api/auth/me');
    setUser(res.user);
  }, []);

  const updateUserLocal = useCallback((updated: UserProfile) => {
    setUser(updated);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        login,
        signup,
        loginDemo,
        logout,
        deleteAccount,
        refreshUser,
        updateUserLocal,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
