"use client";

import { createContext, useCallback, useContext, useState } from "react";

type Toast = { id: number; mensagem: string };

type Ctx = { mostrar: (mensagem: string) => void };

const Contexto = createContext<Ctx | null>(null);

export function Toasts({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const mostrar = useCallback((mensagem: string) => {
    const id = Date.now() + Math.random();
    setToasts((atual) => [...atual, { id, mensagem }]);
    setTimeout(() => {
      setToasts((atual) => atual.filter((t) => t.id !== id));
    }, 5000);
  }, []);

  return (
    <Contexto.Provider value={{ mostrar }}>
      {children}
      <div className="pointer-events-none fixed bottom-5 left-1/2 z-[100] flex -translate-x-1/2 flex-col items-center gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            className="pointer-events-auto rounded-lg border border-linha bg-tinta px-4 py-2.5 text-sm text-papel shadow-[0_12px_32px_-12px_rgba(20,22,26,0.5)]"
          >
            {t.mensagem}
          </div>
        ))}
      </div>
    </Contexto.Provider>
  );
}

export function useToasts() {
  const ctx = useContext(Contexto);
  if (!ctx) throw new Error("useToasts fora de Toasts");
  return ctx;
}
