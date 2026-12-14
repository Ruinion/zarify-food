"use client";

import { useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { api, setOnUnauthorized, tokenStore } from "./api";
import type { User } from "./types";

interface Auth {
  /** undefined while reading the saved session. */
  user: User | null | undefined;
  signIn: (token: string, user: User) => void;
  signOut: () => void;
}

const Ctx = createContext<Auth | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [user, setUser] = useState<User | null | undefined>(undefined);

  const signOut = useCallback(() => {
    tokenStore.set(null);
    qc.clear();
    setUser(null);
  }, [qc]);

  useEffect(() => {
    setOnUnauthorized(signOut);
    if (!tokenStore.get()) return setUser(null);
    // Re-read the user so a changed role takes effect.
    api<User>("/me")
      .then(setUser)
      .catch(() => setUser(null));
  }, [signOut]);

  const signIn = useCallback((token: string, u: User) => {
    tokenStore.set(token);
    setUser(u);
  }, []);

  return <Ctx.Provider value={{ user, signIn, signOut }}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth outside AuthProvider");
  return v;
}
