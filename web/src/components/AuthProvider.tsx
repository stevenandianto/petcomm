"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api, ApiError } from "@/lib/api";
import type { User } from "@/lib/types";

/**
 * The JWT is an httpOnly cookie (PRD §6.1), which means JavaScript cannot read it —
 * by design, so XSS cannot steal it. The consequence is that the client cannot know
 * whether it is signed in without asking: this provider calls GET /auth/me once on
 * mount and holds the answer.
 *
 * `status` is three-valued on purpose. Collapsing "loading" into "signed out" is what
 * makes an authenticated header flicker through a signed-out state on every page load.
 */
type AuthStatus = "loading" | "authenticated" | "anonymous";

export interface SignUpInput {
  name: string;
  email: string;
  password: string;
  phone?: string;
  city?: string;
  marketingOptIn?: boolean;
}

interface AuthState {
  user: User | null;
  status: AuthStatus;
  signIn: (email: string, password: string, keepSignedIn?: boolean) => Promise<User>;
  signUp: (input: SignUpInput) => Promise<User>;
  signOut: () => Promise<void>;
  /** Re-reads the session, e.g. after adding a pet elsewhere. */
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<AuthStatus>("loading");

  const load = useCallback(async () => {
    try {
      const { user } = await api.me();
      setUser(user);
      setStatus("authenticated");
    } catch (err) {
      // 401 is the ordinary "not signed in" answer, not a failure worth surfacing.
      // Anything else (server down, CORS) also leaves us anonymous, but the caller
      // will find out when it tries to act.
      if (!(err instanceof ApiError) || !err.isUnauthorized) {
        console.warn("session check failed:", err);
      }
      setUser(null);
      setStatus("anonymous");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const signIn = useCallback(
    async (email: string, password: string, keepSignedIn = true) => {
      const { user } = await api.login({ email, password, keepSignedIn });
      setUser(user);
      setStatus("authenticated");
      return user;
    },
    []
  );

  const signUp = useCallback(async (input: SignUpInput) => {
    const { user } = await api.register(input);
    setUser(user);
    setStatus("authenticated");
    return user;
  }, []);

  const signOut = useCallback(async () => {
    try {
      await api.logout();
    } finally {
      // Clear locally even if the request failed — leaving the UI signed in after the
      // user asked to leave is the worse outcome.
      setUser(null);
      setStatus("anonymous");
    }
  }, []);

  return (
    <AuthContext.Provider value={{ user, status, signIn, signUp, signOut, refresh: load }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside <AuthProvider>");
  }
  return ctx;
}
