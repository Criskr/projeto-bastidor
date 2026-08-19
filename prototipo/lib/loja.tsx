"use client";

import { createContext, useContext, useMemo, useState } from "react";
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

export type Anexo = { id: string; tipo: "imagem" | "link"; nome: string; url: string };
export type Comentario = { id: string; autor: string; inicial: string; texto: string; quando: string };

export type Conteudo = {
  id: string;
  canalId: string;
  titulo: string;
  tipo: string | null;
  notas: string;
  roteiro: string;
  status: Status;
  publicarEm: string | null;
  anexos: Anexo[];
  comentarios: Comentario[];
};

const INICIAL: Conteudo[] = [];

type Ctx = {
  canais: Canal[];
  canalPorId: (id: string) => Canal | undefined;
  usuarioId: string | null;
  conteudos: Conteudo[];
  mover: (id: string, status: Status, indice: number) => void;
  atualizar: (id: string, campos: Partial<Conteudo>) => void;
  criar: (canalId: string, status: Status) => string;
  remover: (id: string) => void;
  comentar: (id: string, texto: string) => void;
  aberto: string | null;
  abrir: (id: string | null) => void;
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
  const [conteudos, setConteudos] = useState<Conteudo[]>(INICIAL);
  const [aberto, abrir] = useState<string | null>(null);

  const valor = useMemo<Ctx>(
    () => ({
      canais,
      canalPorId: (id) => canais.find((c) => c.id === id),
      usuarioId,
      conteudos,
      aberto,
      abrir,
      mover: (id, status, indice) =>
        setConteudos((atual) => {
          const alvo = atual.find((c) => c.id === id);
          if (!alvo) return atual;
          const resto = atual.filter((c) => c.id !== id);
          const naColuna = resto.filter((c) => c.canalId === alvo.canalId && c.status === status);
          const vizinho = naColuna[indice];
          const posicao = vizinho ? resto.indexOf(vizinho) : resto.length;
          resto.splice(posicao, 0, { ...alvo, status });
          return resto;
        }),
      atualizar: (id, campos) =>
        setConteudos((atual) => atual.map((c) => (c.id === id ? { ...c, ...campos } : c))),
      criar: (canalId, status) => {
        const id = `n${Date.now()}`;
        setConteudos((atual) => [
          ...atual,
          {
            id,
            canalId,
            titulo: "",
            tipo: null,
            notas: "",
            roteiro: "",
            status,
            publicarEm: null,
            anexos: [],
            comentarios: [],
          },
        ]);
        return id;
      },
      remover: (id) => setConteudos((atual) => atual.filter((c) => c.id !== id)),
      comentar: (id, texto) =>
        setConteudos((atual) =>
          atual.map((c) =>
            c.id === id
              ? {
                  ...c,
                  comentarios: [
                    ...c.comentarios,
                    { id: `k${Date.now()}`, autor: "Você", inicial: "VC", texto, quando: "agora" },
                  ],
                }
              : c,
          ),
        ),
    }),
    [canais, usuarioId, conteudos, aberto],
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
