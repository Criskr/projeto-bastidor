"use client";

import { createContext, useContext, useMemo, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { criarConteudo, atualizarConteudo, excluirConteudo } from "@/lib/conteudos/operacoes";
import { calcularPosicao } from "@/lib/conteudos/posicao";
import { useToasts } from "@/lib/toasts";
import type { Conteudo } from "@/lib/conteudos/tipos";
import type { Status } from "@/lib/loja";

export type Anexo = { id: string; tipo: "imagem" | "link"; nome: string; url: string };
export type Comentario = { id: string; autor: string; inicial: string; texto: string; quando: string };

type CampoEditavel = Partial<
  Pick<Conteudo, "titulo" | "tipoId" | "notas" | "roteiro" | "publicarEm">
>;

type Ctx = {
  conteudos: Conteudo[];
  mover: (id: string, status: Status, indice: number) => void;
  atualizar: (id: string, campos: CampoEditavel) => void;
  criar: (status: Status) => Promise<string | null>;
  remover: (id: string) => void;
  aberto: string | null;
  abrir: (id: string | null) => void;
  anexosPorConteudo: (id: string) => Anexo[];
  comentariosPorConteudo: (id: string) => Comentario[];
  comentar: (id: string, texto: string) => void;
};

const Contexto = createContext<Ctx | null>(null);

export function QuadroCanal({
  canalId,
  conteudosIniciais,
  children,
}: {
  canalId: string;
  conteudosIniciais: Conteudo[];
  children: React.ReactNode;
}) {
  const [conteudos, setConteudos] = useState<Conteudo[]>(conteudosIniciais);
  const [aberto, abrir] = useState<string | null>(null);
  const [comentariosEfemeros, setComentariosEfemeros] = useState<Record<string, Comentario[]>>({});
  const { mostrar } = useToasts();
  const [supabase] = useState(() => criarClienteNavegador());

  const valor = useMemo<Ctx>(
    () => ({
      conteudos,
      aberto,
      abrir,

      mover: (id, status, indice) => {
        const anterior = conteudos;
        const alvo = anterior.find((c) => c.id === id);
        if (!alvo) return;

        const naColunaDestino = anterior
          .filter((c) => c.id !== id && c.canalId === alvo.canalId && c.status === status)
          .sort((a, b) => a.posicao - b.posicao);
        const posicao = calcularPosicao(
          naColunaDestino.map((c) => c.posicao),
          indice,
        );

        setConteudos((atual) => atual.map((c) => (c.id === id ? { ...c, status, posicao } : c)));

        atualizarConteudo(supabase, id, { status, posicao }).catch(() => {
          setConteudos(anterior);
          mostrar("Não foi possível mover o card. Tente novamente.");
        });
      },

      atualizar: (id, campos) => {
        const anterior = conteudos;
        setConteudos((atual) => atual.map((c) => (c.id === id ? { ...c, ...campos } : c)));

        atualizarConteudo(supabase, id, campos).catch(() => {
          setConteudos(anterior);
          mostrar("Não foi possível salvar. Tente novamente.");
        });
      },

      criar: async (status) => {
        const naColuna = conteudos
          .filter((c) => c.canalId === canalId && c.status === status)
          .sort((a, b) => a.posicao - b.posicao);
        const posicao = calcularPosicao(
          naColuna.map((c) => c.posicao),
          naColuna.length,
        );

        try {
          const id = await criarConteudo(supabase, { canalId, status, posicao });
          const novo: Conteudo = {
            id,
            canalId,
            tipoId: null,
            titulo: "",
            notas: "",
            roteiro: "",
            status,
            publicarEm: null,
            posicao,
            criadoPor: "",
          };
          setConteudos((atual) => [...atual, novo]);
          return id;
        } catch {
          mostrar("Não foi possível criar o card. Tente novamente.");
          return null;
        }
      },

      remover: (id) => {
        const anterior = conteudos;
        setConteudos((atual) => atual.filter((c) => c.id !== id));

        excluirConteudo(supabase, id).catch(() => {
          setConteudos(anterior);
          mostrar("Não foi possível excluir o card. Tente novamente.");
        });
      },

      anexosPorConteudo: () => [],

      comentariosPorConteudo: (id) => comentariosEfemeros[id] ?? [],

      comentar: (id, texto) =>
        setComentariosEfemeros((atual) => ({
          ...atual,
          [id]: [
            ...(atual[id] ?? []),
            { id: `k${Date.now()}`, autor: "Você", inicial: "VC", texto, quando: "agora" },
          ],
        })),
    }),
    [conteudos, aberto, comentariosEfemeros, canalId, supabase, mostrar],
  );

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useQuadro() {
  const ctx = useContext(Contexto);
  if (!ctx) throw new Error("useQuadro fora de QuadroCanal");
  return ctx;
}
