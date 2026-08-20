"use client";

import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { criarConteudo, atualizarConteudo, excluirConteudo } from "@/lib/conteudos/operacoes";
import { calcularPosicao } from "@/lib/conteudos/posicao";
import { useToasts } from "@/lib/toasts";
import { useLoja, type Status } from "@/lib/loja";
import type { Conteudo } from "@/lib/conteudos/tipos";
import { listarAnexos } from "@/lib/anexos/consultas";
import { criarAnexoImagem, criarAnexoLink, excluirAnexo } from "@/lib/anexos/operacoes";
import { validarImagem } from "@/lib/anexos/validacao";
import { gerarUrlAssinadaAction } from "@/lib/anexos/acoes";
import type { Anexo } from "@/lib/anexos/tipos";
import { listarComentarios } from "@/lib/comentarios/consultas";
import { criarComentario } from "@/lib/comentarios/operacoes";
import type { Comentario } from "@/lib/comentarios/tipos";

export type { Anexo } from "@/lib/anexos/tipos";
export type { Comentario } from "@/lib/comentarios/tipos";

/** Anexo em cache no quadro: `url` continua sendo o caminho bruto no Storage
 * (imagem) ou a URL externa (link) — o valor que finding 4 precisa para
 * saber o que apagar do Storage. `urlExibicao` é o que de fato deve ir num
 * `src`/`href`: a URL assinada para imagens, ou a própria `url` para links. */
export type AnexoExibicao = Anexo & { urlExibicao: string };

function extensaoSegura(nomeArquivo: string): string {
  const bruta = nomeArquivo.includes(".") ? (nomeArquivo.split(".").pop() ?? "") : "";
  const limpa = bruta.replace(/[^a-z0-9]/gi, "").toLowerCase();
  return limpa.slice(0, 8) || "png";
}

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
  anexosPorConteudo: (id: string) => AnexoExibicao[];
  carregarAnexos: (id: string) => Promise<void>;
  enviarImagem: (id: string, arquivo: File) => Promise<void>;
  adicionarLink: (id: string, dados: { url: string; nome: string }) => Promise<void>;
  removerAnexo: (id: string, anexoId: string) => Promise<void>;
  comentariosPorConteudo: (id: string) => Comentario[];
  carregarComentarios: (id: string) => Promise<void>;
  comentar: (id: string, texto: string) => Promise<void>;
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
  const [comentariosPorId, setComentariosPorId] = useState<Record<string, Comentario[]>>({});
  const [carregandoComentarios, setCarregandoComentarios] = useState<Record<string, boolean>>({});
  const [anexosPorId, setAnexosPorId] = useState<Record<string, AnexoExibicao[]>>({});
  const [carregandoAnexos, setCarregandoAnexos] = useState<Record<string, boolean>>({});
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

  async function recarregarAnexos(id: string) {
    setCarregandoAnexos((atual) => ({ ...atual, [id]: true }));
    try {
      const anexos = await listarAnexos(supabase, id);
      const comUrl = await Promise.all(
        anexos.map(async (anexo) => {
          if (anexo.tipo !== "imagem") return { ...anexo, urlExibicao: anexo.url };
          const resultado = await gerarUrlAssinadaAction(anexo.url);
          return { ...anexo, urlExibicao: resultado.ok ? resultado.url : anexo.url };
        }),
      );
      setAnexosPorId((atual) => ({ ...atual, [id]: comUrl }));
      setConteudos((atual) => atual.map((c) => (c.id === id ? { ...c, totalAnexos: comUrl.length } : c)));
    } catch {
      mostrar("Não foi possível carregar os anexos.");
    } finally {
      setCarregandoAnexos((atual) => ({ ...atual, [id]: false }));
    }
  }

  async function recarregarComentarios(id: string) {
    setCarregandoComentarios((atual) => ({ ...atual, [id]: true }));
    try {
      const comentarios = await listarComentarios(supabase, id);
      setComentariosPorId((atual) => ({ ...atual, [id]: comentarios }));
    } catch {
      mostrar("Não foi possível carregar os comentários.");
    } finally {
      setCarregandoComentarios((atual) => ({ ...atual, [id]: false }));
    }
  }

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
            totalAnexos: 0,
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

      anexosPorConteudo: (id) => anexosPorId[id] ?? [],

      carregarAnexos: async (id) => {
        if (anexosPorId[id] || carregandoAnexos[id]) return;
        await recarregarAnexos(id);
      },

      enviarImagem: async (id, arquivo) => {
        const validacao = validarImagem(arquivo);
        if (!validacao.ok) {
          mostrar(validacao.erro);
          return;
        }

        const conteudo = conteudos.find((c) => c.id === id);
        if (!conteudo) return;

        const extensao = extensaoSegura(arquivo.name);
        const caminho = `${conteudo.canalId}/${id}/${crypto.randomUUID()}.${extensao}`;

        try {
          const { error: erroUpload } = await supabase.storage
            .from("anexos")
            .upload(caminho, arquivo, { contentType: arquivo.type });
          if (erroUpload) throw erroUpload;

          try {
            await criarAnexoImagem(supabase, { contentId: id, caminho, nome: arquivo.name });
          } catch (erroInsercao) {
            await supabase.storage
              .from("anexos")
              .remove([caminho])
              .catch(() => {});
            throw erroInsercao;
          }

          await recarregarAnexos(id);
        } catch {
          mostrar("Não foi possível enviar a imagem. Tente novamente.");
        }
      },

      adicionarLink: async (id, dados) => {
        try {
          await criarAnexoLink(supabase, { contentId: id, url: dados.url, nome: dados.nome });
          await recarregarAnexos(id);
        } catch {
          mostrar("Não foi possível adicionar o link. Tente novamente.");
        }
      },

      removerAnexo: async (id, anexoId) => {
        const anteriores = anexosPorId[id] ?? [];
        const anexo = anteriores.find((a) => a.id === anexoId);
        setAnexosPorId((atual) => ({ ...atual, [id]: anteriores.filter((a) => a.id !== anexoId) }));
        setConteudos((atual) =>
          atual.map((c) => (c.id === id ? { ...c, totalAnexos: Math.max(0, c.totalAnexos - 1) } : c)),
        );

        try {
          await excluirAnexo(supabase, anexoId);
          if (anexo?.tipo === "imagem") {
            // Best-effort: a falha aqui deixa um arquivo órfão no Storage,
            // não uma referência quebrada no banco — pior cenário aceitável,
            // não desfazemos a exclusão do registro por causa disso.
            await supabase.storage.from("anexos").remove([anexo.url]);
          }
        } catch {
          setAnexosPorId((atual) => ({ ...atual, [id]: anteriores }));
          setConteudos((atual) =>
            atual.map((c) => (c.id === id ? { ...c, totalAnexos: anteriores.length } : c)),
          );
          mostrar("Não foi possível remover o anexo. Tente novamente.");
        }
      },

      comentariosPorConteudo: (id) => comentariosPorId[id] ?? [],

      carregarComentarios: async (id) => {
        if (comentariosPorId[id] || carregandoComentarios[id]) return;
        await recarregarComentarios(id);
      },

      comentar: async (id, texto) => {
        const idTemporario = `pendente-${Date.now()}`;
        const otimista: Comentario = {
          id: idTemporario,
          contentId: id,
          autorId: usuarioId ?? "",
          autorNome: "Você",
          texto,
          criadoEm: new Date().toISOString(),
        };
        setComentariosPorId((atual) => ({ ...atual, [id]: [...(atual[id] ?? []), otimista] }));

        try {
          await criarComentario(supabase, { contentId: id, texto });
          await recarregarComentarios(id);
        } catch {
          setComentariosPorId((atual) => ({
            ...atual,
            [id]: (atual[id] ?? []).filter((c) => c.id !== idTemporario),
          }));
          mostrar("Não foi possível publicar o comentário. Tente novamente.");
          throw new Error("falha ao comentar");
        }
      },
    }),
    [
      conteudos,
      aberto,
      comentariosPorId,
      carregandoComentarios,
      anexosPorId,
      carregandoAnexos,
      canalId,
      supabase,
      mostrar,
      usuarioId,
    ],
  );

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useQuadro() {
  const ctx = useContext(Contexto);
  if (!ctx) throw new Error("useQuadro fora de QuadroCanal");
  return ctx;
}
