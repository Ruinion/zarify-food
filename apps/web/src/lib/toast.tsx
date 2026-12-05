"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

const Ctx = createContext<(message: string) => void>(() => {});

/** Short confirmation at the bottom of the screen ("Saved", "Courier assigned"). */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<{ text: string; id: number } | null>(null);
  const show = useCallback((text: string) => setMessage({ text, id: Date.now() }), []);
  useEffect(() => {
    if (!message) return;
    const id = setTimeout(() => setMessage(null), 3000);
    return () => clearTimeout(id);
  }, [message]);
  return (
    <Ctx.Provider value={show}>
      {children}
      {message && (
        <div key={message.id} className="toast" role="status">
          {message.text}
        </div>
      )}
    </Ctx.Provider>
  );
}

export const useToast = () => useContext(Ctx);
