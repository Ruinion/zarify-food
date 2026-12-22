"use client";

import { useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { api, ApiError, setOnUnauthorized, tokenStore } from "./api";
import { useI18n } from "./i18n";
import type { User } from "./types";

interface Auth {
  /** undefined while reading the saved session (for as long as the server cannot be reached). */
  user: User | null | undefined;
  signIn: (token: string, user: User) => void;
  signOut: () => void;
}

const Ctx = createContext<Auth | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const { t } = useI18n();
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [offline, setOffline] = useState(false);

  const signOut = useCallback(() => {
    tokenStore.set(null);
    qc.clear();
    setUser(null);
  }, [qc]);

  useEffect(() => {
    setOnUnauthorized(signOut);
    if (!tokenStore.get()) return setUser(null);
    // Re-read the user so a changed role takes effect. Only the server's "no" (401) signs out: without a
    // connection the session is kept, and asked about again until there is an answer.
    let done = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const load = async () => {
      clearTimeout(timer);
      try {
        const me = await api<User>("/me");
        if (done) return;
        done = true;
        setUser((u) => u ?? me); // unless someone has signed in meanwhile
        setOffline(false);
      } catch (e) {
        if (done) return;
        if (e instanceof ApiError && e.status === 401) return setOffline(false);
        setOffline(true);
        timer = setTimeout(load, 5000);
      }
    };
    const now = () => void (done || load());
    void load();
    window.addEventListener("online", now);
    return () => {
      done = true;
      clearTimeout(timer);
      window.removeEventListener("online", now);
    };
  }, [signOut]);

  const signIn = useCallback((token: string, u: User) => {
    tokenStore.set(token);
    setUser(u);
    setOffline(false);
  }, []);

  return (
    <Ctx.Provider value={{ user, signIn, signOut }}>
      {offline && user === undefined && (
        <p className="offline" role="status">
          {t("app.offline")}
        </p>
      )}
      {children}
    </Ctx.Provider>
  );
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth outside AuthProvider");
  return v;
}
