"use client";

import { createContext, useContext, useMemo } from "react";
import type { Canal } from "@/lib/canais/tipos";

export type { Canal };

export type Status = "ideia" | "roteiro" | "edicao" | "pronto" | "publicado";

export const COLUNAS: { id: Status; nome: string }[] = [
  { id: "ideia", nome: "Ideia" },
  { id: "roteiro", nome: "Roteiro" },
  { id: "edicao", nome: "Em edição" },
  { id: "pronto", nome: "Pronto para postar" },
  { id: "publicado", nome: "Publicado" },
];

type Ctx = {
  canais: Canal[];
  canalPorId: (id: string) => Canal | undefined;
  usuarioId: string | null;
};

const Contexto = createContext<Ctx | null>(null);

export function Loja({
  canais,
  usuarioId,
  children,
}: {
  canais: Canal[];
  usuarioId: string | null;
  children: React.ReactNode;
}) {
  const valor = useMemo<Ctx>(
    () => ({
      canais,
      canalPorId: (id) => canais.find((c) => c.id === id),
      usuarioId,
    }),
    [canais, usuarioId],
  );

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useLoja() {
  const ctx = useContext(Contexto);
  if (!ctx) throw new Error("useLoja fora da Loja");
  return ctx;
}

export function diasAte(iso: string | null) {
  if (!iso) return null;
  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);
  const alvo = new Date(`${iso}T12:00:00`);
  alvo.setHours(0, 0, 0, 0);
  return Math.round((alvo.getTime() - hoje.getTime()) / 86400000);
}
