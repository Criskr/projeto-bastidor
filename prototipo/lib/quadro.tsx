"use client";

import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { criarConteudo, atualizarConteudo, excluirConteudo } from "@/lib/conteudos/operacoes";
import { calcularPosicao } from "@/lib/conteudos/posicao";
import { useToasts } from "@/lib/toasts";
import { useLoja, type Status } from "@/lib/loja";
import type { Conteudo } from "@/lib/conteudos/tipos";

export type Anexo = { id: string; tipo: "imagem" | "link"; nome: string; url: string };
export type Comentario = { id: string; autor: string; inicial: string; texto: string; quando: string };

export type CampoEditavel = Partial<
  Pick<Conteudo, "titulo" | "tipoId" | "notas" | "roteiro" | "publicarEm">
>;

/** Devolve só as chaves de `campos` lidas de `conteudo`, para poder reverter
 * exatamente o que um lote de autosave alterou — nunca o card inteiro. */
export function extrairCamposAnteriores(conteudo: Conteudo, campos: CampoEditavel): CampoEditavel {
  const resultado: Record<string, unknown> = {};
  for (const chave of Object.keys(campos) as (keyof CampoEditavel)[]) {
    resultado[chave] = conteudo[chave];
  }
  return resultado as CampoEditavel;
}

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

const ATRASO_AUTOSAVE_MS = 500;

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
  const { usuarioId } = useLoja();
  const [supabase] = useState(() => criarClienteNavegador());

  // Por card: campos ainda não persistidos (acumulados durante o debounce) e
  // o valor desses mesmos campos ANTES do lote começar — para reverter só o
  // que falhou, nunca o array inteiro (que pode ter mudado por outra ação
  // nesse meio-tempo).
  const pendentes = useRef<Record<string, CampoEditavel>>({});
  const antesDoLote = useRef<Record<string, CampoEditavel>>({});
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  // Ao desmontar (ex.: trocar de canal, o que agora força remontagem via
  // key={id}), cancela os timers de autosave pendentes — sem isso, um
  // debounce em andamento continuaria persistindo (e podendo mostrar um
  // toast de erro) para um quadro que o usuário já deixou.
  useEffect(() => {
    return () => {
      for (const timer of Object.values(timers.current)) clearTimeout(timer);
    };
  }, []);

  const valor = useMemo<Ctx>(
    () => ({
      conteudos,
      aberto,
      abrir,

      mover: (id, status, indice) => {
        const alvo = conteudos.find((c) => c.id === id);
        if (!alvo) return;
        const anterior: Pick<Conteudo, "status" | "posicao"> = { status: alvo.status, posicao: alvo.posicao };

        const naColunaDestino = conteudos
          .filter((c) => c.id !== id && c.canalId === alvo.canalId && c.status === status)
          .sort((a, b) => a.posicao - b.posicao);
        const posicao = calcularPosicao(
          naColunaDestino.map((c) => c.posicao),
          indice,
        );

        setConteudos((atual) => atual.map((c) => (c.id === id ? { ...c, status, posicao } : c)));

        atualizarConteudo(supabase, id, { status, posicao }).catch(() => {
          setConteudos((atual) => atual.map((c) => (c.id === id ? { ...c, ...anterior } : c)));
          mostrar("Não foi possível mover o card. Tente novamente.");
        });
      },

      atualizar: (id, campos) => {
        setConteudos((atual) => atual.map((c) => (c.id === id ? { ...c, ...campos } : c)));

        if (!pendentes.current[id]) {
          const atual = conteudos.find((c) => c.id === id);
          antesDoLote.current[id] = atual ? extrairCamposAnteriores(atual, campos) : {};
          pendentes.current[id] = {};
        }
        pendentes.current[id] = { ...pendentes.current[id], ...campos };

        if (timers.current[id]) clearTimeout(timers.current[id]);
        timers.current[id] = setTimeout(() => {
          const paraSalvar = pendentes.current[id];
          const paraReverter = antesDoLote.current[id];
          delete pendentes.current[id];
          delete antesDoLote.current[id];
          delete timers.current[id];

          atualizarConteudo(supabase, id, paraSalvar).catch(() => {
            setConteudos((atual) => atual.map((c) => (c.id === id ? { ...c, ...paraReverter } : c)));
            mostrar("Não foi possível salvar. Tente novamente.");
          });
        }, ATRASO_AUTOSAVE_MS);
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
            criadoPor: usuarioId ?? "",
          };
          setConteudos((atual) => [...atual, novo]);
          return id;
        } catch {
          mostrar("Não foi possível criar o card. Tente novamente.");
          return null;
        }
      },

      remover: (id) => {
        const removido = conteudos.find((c) => c.id === id);
        if (!removido) return;
        setConteudos((atual) => atual.filter((c) => c.id !== id));

        excluirConteudo(supabase, id).catch(() => {
          setConteudos((atual) => (atual.some((c) => c.id === id) ? atual : [...atual, removido]));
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
    [conteudos, aberto, comentariosEfemeros, canalId, supabase, mostrar, usuarioId],
  );

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useQuadro() {
  const ctx = useContext(Contexto);
  if (!ctx) throw new Error("useQuadro fora de QuadroCanal");
  return ctx;
}
