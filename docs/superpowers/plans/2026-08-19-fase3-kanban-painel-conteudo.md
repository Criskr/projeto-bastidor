# Fase 3 — Kanban com Drag-and-Drop e Painel do Card — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Substituir os `conteudos` mockados/efêmeros do kanban por dados reais da tabela `contents`: cards persistidos, drag-and-drop escrevendo `status`/`posicao` no banco, painel do card salvando `titulo`/`tipo`/`notas`/`roteiro`/`publicar_em` com autosave real. Anexos e comentários seguem decorativos/efêmeros — são as Fases 4 e 5.

**Architecture:** Ao contrário da Fase 2 (canais, escritos via Server Actions + `revalidatePath`), esta fase segue à risca o modelo híbrido da spec: **a página do kanban carrega no servidor** (`app/canal/[id]/page.tsx` vira Server Component, busca os `contents` do canal uma vez), e **toda escrita interativa vai direto do cliente para o Supabase** via `criarClienteNavegador()`, com atualização otimista local e reversão + toast em caso de falha — sem Server Actions no caminho de escrita, para não pagar um roundtrip de página a cada arrasto de card ou tecla digitada no roteiro.

O estado do quadro (`conteudos`, `mover`, `atualizar`, `criar`, `remover`, `aberto`/`abrir`) sai do contexto global `Loja` (que era usado só por componentes ligados ao kanban) e vira um contexto novo, `QuadroCanal`, montado **dentro** da página do canal — não mais em `Estrutura`/`app/layout.tsx`. `Loja` encolhe de volta ao que a Fase 2 já a fazia ser: canais + usuário, o único estado genuinamente global da sessão. Os três lugares que hoje leem o array mockado de conteúdos fora do kanban (Fita do dashboard, "Próximos prazos" do dashboard, sino de notificações da sidebar) ficam com o estado vazio que já mostram hoje — a leitura real e cruzada entre canais é a Fase 6 (calendário e sino), explicitamente fora desta fase.

**Tech Stack:** Next.js 16 (App Router) + TypeScript + React 19, Supabase (Postgres/RLS já prontos desde a Fase 1), `@supabase/supabase-js`, `@supabase/ssr` (`criarClienteNavegador`, já existe), dnd-kit (já em uso), Vitest.

**Spec:** `docs/superpowers/specs/2026-08-18-gestao-conteudo-design.md`

## Global Constraints

- Interface 100% em pt-BR.
- Sem shadcn/ui — seguir os tokens de `app/globals.css` e os padrões visuais já estabelecidos (`PainelCard.tsx`, `DialogoNovoCanal.tsx`).
- Modelo híbrido (seção 2 da spec): leitura de página no servidor; escrita interativa (arrastar, autosave, criar/excluir card) via SDK do Supabase **no cliente**, com atualização otimista.
- Erros de escrita otimista revertem o estado local e mostram toast com o motivo — nunca um spinner travando a tela (seção 7 da spec).
- `posicao` é `numeric`; a fórmula é a da seção 3 da spec: entre dois vizinhos → média; no topo → `min - 1`; no fim → `max + 1`; coluna vazia → `0`.
- Sem novas migrations: o schema e a RLS de `contents` já existem desde a Fase 1 (`0001_schema.sql`, `0003_rls_conteudo.sql`).
- Anexos e comentários continuam decorativos/efêmeros nesta fase — não persistir, não adicionar novas colunas ou tabelas a eles.
- `tipo` do conteúdo passa a ser referenciado por `content_type_id` (uuid), não mais pelo nome em texto do mock.

---

## Task 1: Sistema de toasts

**Files:**
- Create: `prototipo/lib/toasts.tsx`
- Modify: `prototipo/app/layout.tsx`

**Interfaces:**
- Produces: `<Toasts>` (provider), `useToasts()` → `{ mostrar: (mensagem: string) => void }`. Usado pela Task 4.

- [ ] **Step 1: Criar o contexto de toasts**

Crie `prototipo/lib/toasts.tsx`:

```tsx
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
```

- [ ] **Step 2: Montar o provider no layout raiz**

Em `prototipo/app/layout.tsx`, importe `Toasts` (`import { Toasts } from "@/lib/toasts";`) e envolva a árvore existente com ele, por fora de `<Loja>`:

```tsx
      <body>
        <Toasts>
          <Loja canais={canais} usuarioId={user?.id ?? null}>
            <Estrutura emailUsuario={user?.email ?? null}>{children}</Estrutura>
          </Loja>
        </Toasts>
      </body>
```

- [ ] **Step 3: Verificação manual**

```bash
cd "/c/Users/Usuario/Documents/Gerenciador de Conteudo/.worktrees/fase3-kanban-conteudos/prototipo"
npx tsc --noEmit
npm test
```

Expected: `tsc` limpo, suíte de testes sem regressão (nenhum teste novo nesta task — é infraestrutura de UI pura, verificada visualmente nas tasks seguintes que a consomem).

- [ ] **Step 4: Commit**

```bash
git add prototipo/lib/toasts.tsx prototipo/app/layout.tsx
git commit -m "feat: sistema de toasts para escritas otimistas"
```

---

## Task 2: Algoritmo de posição do kanban

**Files:**
- Create: `prototipo/lib/conteudos/posicao.ts`
- Test: `prototipo/tests/conteudos/posicao.test.ts`

**Interfaces:**
- Produces: `calcularPosicao(posicoesVizinhas: number[], indice: number): number`. Usado pela Task 4.

- [ ] **Step 1: Escrever os testes (vão falhar)**

Crie `prototipo/tests/conteudos/posicao.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { calcularPosicao } from "@/lib/conteudos/posicao";

describe("calcularPosicao", () => {
  it("coluna vazia devolve 0", () => {
    expect(calcularPosicao([], 0)).toBe(0);
  });

  it("no topo devolve min - 1", () => {
    expect(calcularPosicao([5, 10, 20], 0)).toBe(4);
  });

  it("no fim devolve max + 1", () => {
    expect(calcularPosicao([5, 10, 20], 3)).toBe(21);
  });

  it("entre dois vizinhos devolve a média", () => {
    expect(calcularPosicao([5, 10, 20], 1)).toBe(7.5);
    expect(calcularPosicao([5, 10, 20], 2)).toBe(15);
  });

  it("coluna com um único item: no topo e no fim são os dois únicos casos possíveis", () => {
    expect(calcularPosicao([10], 0)).toBe(9);
    expect(calcularPosicao([10], 1)).toBe(11);
  });
});
```

- [ ] **Step 2: Rodar e confirmar falha**

```bash
npm test -- tests/conteudos/posicao.test.ts
```

Expected: FAIL — `@/lib/conteudos/posicao` não existe.

- [ ] **Step 3: Implementar**

Crie `prototipo/lib/conteudos/posicao.ts`:

```ts
/**
 * `posicoesVizinhas` é a lista de posições já ocupadas na coluna de destino,
 * SEM o card que está sendo movido, em qualquer ordem. `indice` é onde o
 * card entra (0 = antes de tudo, length = depois de tudo).
 */
export function calcularPosicao(posicoesVizinhas: number[], indice: number): number {
  const ordenadas = [...posicoesVizinhas].sort((a, b) => a - b);

  if (ordenadas.length === 0) return 0;
  if (indice === 0) return ordenadas[0] - 1;
  if (indice >= ordenadas.length) return ordenadas[ordenadas.length - 1] + 1;
  return (ordenadas[indice - 1] + ordenadas[indice]) / 2;
}
```

- [ ] **Step 4: Rodar de novo e confirmar sucesso**

```bash
npm test -- tests/conteudos/posicao.test.ts
```

Expected: PASS em todos os casos.

- [ ] **Step 5: Commit**

```bash
git add prototipo/lib/conteudos/posicao.ts prototipo/tests/conteudos/posicao.test.ts
git commit -m "feat: algoritmo de posição do kanban"
```

---

## Task 3: Camada de dados de conteúdos

**Files:**
- Create: `prototipo/lib/conteudos/tipos.ts`
- Create: `prototipo/lib/conteudos/consultas.ts`
- Create: `prototipo/lib/conteudos/operacoes.ts`
- Test: `prototipo/tests/integracao/conteudos.test.ts`

**Interfaces:**
- Consumes: `tests/rls/helpers.ts` (`admin`, `criarUsuarioDeTeste`, `limparUsuario`); `lib/canais/operacoes.ts` `criarCanal` (para montar o canal de teste); `lib/tipos-conteudo/operacoes.ts` `criarTipo`.
- Produces: tipo `Conteudo`; `listarConteudos(supabase, canalId)`; `criarConteudo(supabase, {canalId, status, posicao})`; `atualizarConteudo(supabase, id, campos)`; `excluirConteudo(supabase, id)`. Usadas pela Task 4.

- [ ] **Step 1: Definir o tipo**

Crie `prototipo/lib/conteudos/tipos.ts`:

```ts
import type { Status } from "@/lib/loja";

export type Conteudo = {
  id: string;
  canalId: string;
  tipoId: string | null;
  titulo: string;
  notas: string;
  roteiro: string;
  status: Status;
  publicarEm: string | null;
  posicao: number;
  criadoPor: string;
};
```

- [ ] **Step 2: Escrever o teste de integração (vai falhar)**

Crie `prototipo/tests/integracao/conteudos.test.ts`:

```ts
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, criarUsuarioDeTeste, limparUsuario, type UsuarioDeTeste } from "../rls/helpers";
import { criarCanal } from "@/lib/canais/operacoes";
import { criarConteudo, atualizarConteudo, excluirConteudo } from "@/lib/conteudos/operacoes";
import { listarConteudos } from "@/lib/conteudos/consultas";

describe("operações de conteúdos", () => {
  let membro: UsuarioDeTeste;
  let outro: UsuarioDeTeste;
  let canalId: string;

  beforeAll(async () => {
    const sufixo = Date.now();
    membro = await criarUsuarioDeTeste(`membro-${sufixo}@teste.com`);
    outro = await criarUsuarioDeTeste(`outro-${sufixo}@teste.com`);
    canalId = await criarCanal(membro.cliente, { nome: "Canal de conteúdos", plataforma: "Outro" });
  });

  afterAll(async () => {
    await admin.from("channels").delete().eq("id", canalId);
    await limparUsuario(membro.id);
    await limparUsuario(outro.id);
  });

  it("criarConteudo cria um card na coluna e posição pedidas", async () => {
    const id = await criarConteudo(membro.cliente, { canalId, status: "ideia", posicao: 0 });

    const { data } = await admin.from("contents").select("*").eq("id", id).single();
    expect(data?.channel_id).toBe(canalId);
    expect(data?.status).toBe("ideia");
    expect(data?.posicao).toBe(0);
    expect(data?.titulo).toBe("");
    expect(data?.criado_por).toBe(membro.id);
  });

  it("atualizarConteudo atualiza campos parciais (título, tipo, notas, roteiro, prazo)", async () => {
    const id = await criarConteudo(membro.cliente, { canalId, status: "ideia", posicao: 1 });

    await atualizarConteudo(membro.cliente, id, { titulo: "Título novo" });
    await atualizarConteudo(membro.cliente, id, { notas: "Notas", roteiro: "<p>Rascunho</p>" });
    await atualizarConteudo(membro.cliente, id, { publicarEm: "2026-09-01" });

    const { data } = await admin.from("contents").select("*").eq("id", id).single();
    expect(data?.titulo).toBe("Título novo");
    expect(data?.notas).toBe("Notas");
    expect(data?.roteiro).toBe("<p>Rascunho</p>");
    expect(data?.publicar_em?.slice(0, 10)).toBe("2026-09-01");
  });

  it("atualizarConteudo move status e posicao (drag entre colunas)", async () => {
    const id = await criarConteudo(membro.cliente, { canalId, status: "ideia", posicao: 0 });

    await atualizarConteudo(membro.cliente, id, { status: "roteiro", posicao: 5.5 });

    const { data } = await admin.from("contents").select("status, posicao").eq("id", id).single();
    expect(data?.status).toBe("roteiro");
    expect(data?.posicao).toBe(5.5);
  });

  it("excluirConteudo remove o card", async () => {
    const id = await criarConteudo(membro.cliente, { canalId, status: "ideia", posicao: 2 });

    await excluirConteudo(membro.cliente, id);

    const { data } = await admin.from("contents").select("id").eq("id", id).maybeSingle();
    expect(data).toBeNull();
  });

  it("estranho ao canal não consegue criar, atualizar nem excluir conteúdo", async () => {
    const id = await criarConteudo(membro.cliente, { canalId, status: "ideia", posicao: 3 });

    await expect(
      criarConteudo(outro.cliente, { canalId, status: "ideia", posicao: 4 }),
    ).rejects.toThrow();
    await expect(atualizarConteudo(outro.cliente, id, { titulo: "Invasão" })).rejects.toThrow();
    await expect(excluirConteudo(outro.cliente, id)).rejects.toThrow();
  });

  it("listarConteudos devolve os cards do canal mapeados para o formato da aplicação", async () => {
    const id = await criarConteudo(membro.cliente, { canalId, status: "edicao", posicao: 9 });
    await atualizarConteudo(membro.cliente, id, { titulo: "Card listado" });

    const conteudos = await listarConteudos(membro.cliente, canalId);
    const conteudo = conteudos.find((c) => c.id === id);
    expect(conteudo?.titulo).toBe("Card listado");
    expect(conteudo?.status).toBe("edicao");
    expect(conteudo?.posicao).toBe(9);
    expect(conteudo?.canalId).toBe(canalId);
  });
});
```

- [ ] **Step 3: Rodar e confirmar falha**

```bash
npm test -- tests/integracao/conteudos.test.ts
```

Expected: FAIL — `@/lib/conteudos/operacoes` e `@/lib/conteudos/consultas` não existem.

- [ ] **Step 4: Implementar as operações**

Crie `prototipo/lib/conteudos/operacoes.ts`:

```ts
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Status } from "@/lib/loja";

export async function criarConteudo(
  supabase: SupabaseClient,
  dados: { canalId: string; status: Status; posicao: number },
): Promise<string> {
  const { data: sessao } = await supabase.auth.getUser();
  if (!sessao.user) throw new Error("não autenticado");

  const { data, error } = await supabase
    .from("contents")
    .insert({
      channel_id: dados.canalId,
      status: dados.status,
      posicao: dados.posicao,
      titulo: "",
      criado_por: sessao.user.id,
    })
    .select()
    .single();
  if (error) throw error;

  return data.id as string;
}

export async function atualizarConteudo(
  supabase: SupabaseClient,
  id: string,
  campos: Partial<{
    titulo: string;
    tipoId: string | null;
    notas: string;
    roteiro: string;
    status: Status;
    posicao: number;
    publicarEm: string | null;
  }>,
) {
  const dados: Record<string, unknown> = {};
  if (campos.titulo !== undefined) dados.titulo = campos.titulo;
  if (campos.tipoId !== undefined) dados.content_type_id = campos.tipoId;
  if (campos.notas !== undefined) dados.notas = campos.notas;
  if (campos.roteiro !== undefined) dados.roteiro = campos.roteiro;
  if (campos.status !== undefined) dados.status = campos.status;
  if (campos.posicao !== undefined) dados.posicao = campos.posicao;
  if (campos.publicarEm !== undefined) dados.publicar_em = campos.publicarEm;

  const { error, count } = await supabase.from("contents").update(dados, { count: "exact" }).eq("id", id);
  if (error) throw error;
  if (!count) throw new Error("conteúdo não encontrado ou sem permissão para atualizar");
}

export async function excluirConteudo(supabase: SupabaseClient, id: string) {
  const { error, count } = await supabase.from("contents").delete({ count: "exact" }).eq("id", id);
  if (error) throw error;
  if (!count) throw new Error("conteúdo não encontrado ou sem permissão para excluir");
}
```

- [ ] **Step 5: Implementar a consulta**

Crie `prototipo/lib/conteudos/consultas.ts`:

```ts
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Conteudo } from "./tipos";

export async function listarConteudos(supabase: SupabaseClient, canalId: string): Promise<Conteudo[]> {
  const { data, error } = await supabase
    .from("contents")
    .select("id, channel_id, content_type_id, titulo, notas, roteiro, status, publicar_em, posicao, criado_por")
    .eq("channel_id", canalId)
    .order("status", { ascending: true })
    .order("posicao", { ascending: true });
  if (error) throw error;

  return (data ?? []).map((c) => ({
    id: c.id,
    canalId: c.channel_id,
    tipoId: c.content_type_id,
    titulo: c.titulo,
    notas: c.notas ?? "",
    roteiro: c.roteiro ?? "",
    status: c.status,
    publicarEm: c.publicar_em ? String(c.publicar_em).slice(0, 10) : null,
    posicao: Number(c.posicao),
    criadoPor: c.criado_por,
  }));
}
```

- [ ] **Step 6: Aplicar e rodar de novo**

```bash
npm test -- tests/integracao/conteudos.test.ts
```

Expected: PASS em todos os casos. (Requer Supabase local rodando — `npx supabase status`, senão `npx supabase start`.)

- [ ] **Step 7: Commit**

```bash
git add prototipo/lib/conteudos/tipos.ts prototipo/lib/conteudos/consultas.ts prototipo/lib/conteudos/operacoes.ts prototipo/tests/integracao/conteudos.test.ts
git commit -m "feat: camada de dados de conteúdos"
```

---

## Task 4: Contexto `QuadroCanal` — escrita otimista pelo cliente

**Files:**
- Create: `prototipo/lib/quadro.tsx`

**Interfaces:**
- Consumes: `criarClienteNavegador()` (`lib/supabase/client.ts`, Fase 1); `criarConteudo`/`atualizarConteudo`/`excluirConteudo` (Task 3); `calcularPosicao` (Task 2); `useToasts()` (Task 1); tipo `Conteudo` (Task 3); tipo `Status`/`COLUNAS` (`lib/loja.tsx`).
- Produces: `<QuadroCanal conteudosIniciais={...} canalId={...}>`, `useQuadro()` → `{ conteudos, mover, atualizar, criar, remover, aberto, abrir, anexos, comentarios, comentar }`. Consumido pelas Tasks 5 e 6.

- [ ] **Step 1: Implementar o contexto**

Crie `prototipo/lib/quadro.tsx`:

```tsx
"use client";

import { createContext, useContext, useMemo, useRef, useState } from "react";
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
  const supabase = useRef(criarClienteNavegador()).current;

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
```

- [ ] **Step 2: Verificar tipos**

```bash
npx tsc --noEmit
```

Expected: sem erros vindos de `lib/quadro.tsx` (erros em `app/canal/[id]/page.tsx` e `components/PainelCard.tsx`, que ainda consomem a `Loja` antiga para conteúdos, são esperados — Tasks 5 e 6 os resolvem).

- [ ] **Step 3: Commit**

```bash
git add prototipo/lib/quadro.tsx
git commit -m "feat: contexto QuadroCanal com escrita otimista pelo cliente"
```

---

## Task 5: Kanban real — carga no servidor, escrita pelo `QuadroCanal`

**Files:**
- Modify: `prototipo/app/canal/[id]/page.tsx`

**Interfaces:**
- Consumes: `listarConteudos` (Task 3, via `criarClienteServidor()`), `QuadroCanal`/`useQuadro()` (Task 4).
- Produces: nenhuma nova interface consumida por outras tasks.

- [ ] **Step 1: Dividir a página em Server Component (busca) + Client Component (quadro)**

Renomeie o conteúdo client atual de `app/canal/[id]/page.tsx` para um novo arquivo `prototipo/components/QuadroKanban.tsx`, ajustando-o para consumir `useQuadro()` (Task 4) em vez de `useLoja()` para tudo relacionado a conteúdos, e recebendo `canal` como prop em vez de resolver por `useParams`:

```tsx
"use client";

import Link from "next/link";
import { useState } from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { MessageSquare, Paperclip, Plus, Settings2, UserPlus } from "lucide-react";
import { COLUNAS, diasAte, type Status } from "@/lib/loja";
import { useQuadro } from "@/lib/quadro";
import type { Canal } from "@/lib/canais/tipos";
import type { Conteudo } from "@/lib/conteudos/tipos";
import PainelCard from "@/components/PainelCard";

export default function QuadroKanban({ canal }: { canal: Canal }) {
  const { conteudos, mover, criar, abrir } = useQuadro();
  const [arrastando, setArrastando] = useState<string | null>(null);

  const sensores = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  const porColuna = (s: Status) => conteudos.filter((c) => c.status === s).sort((a, b) => a.posicao - b.posicao);

  function aoSoltar({ active, over }: DragEndEvent) {
    setArrastando(null);
    if (!over) return;

    const idAtivo = String(active.id);
    const idAlvo = String(over.id);
    const colunaAlvo = COLUNAS.find((c) => c.id === idAlvo)?.id;

    if (colunaAlvo) {
      mover(idAtivo, colunaAlvo, porColuna(colunaAlvo).length);
      return;
    }

    const alvo = conteudos.find((c) => c.id === idAlvo);
    if (!alvo || alvo.id === idAtivo) return;
    const lista = porColuna(alvo.status).filter((c) => c.id !== idAtivo);
    mover(idAtivo, alvo.status, lista.indexOf(alvo));
  }

  async function aoAdicionar(status: Status) {
    const id = await criar(status);
    if (id) abrir(id);
  }

  const emArrasto = conteudos.find((c) => c.id === arrastando) ?? null;

  return (
    <div className="flex h-[calc(100vh-3.5rem)] flex-col">
      <header className="flex items-center gap-3 px-5 py-5 md:px-8">
        <span
          className="grid h-10 w-10 place-items-center rounded-lg font-mono text-[12px] font-bold text-white"
          style={{ background: canal.cor }}
        >
          {canal.inicial}
        </span>
        <div>
          <h1 className="font-display text-2xl leading-none font-extrabold tracking-tight">{canal.nome}</h1>
          <p className="mono-etiqueta mt-1">
            {canal.plataforma} · {canal.tipos.map((t) => t.nome).join(" · ")}
          </p>
        </div>

        <div className="ml-auto flex items-center gap-3">
          <button className="flex items-center gap-1.5 rounded-lg border border-linha bg-superficie px-2.5 py-1.5 text-sm text-tinta-2 transition-colors hover:text-tinta">
            <UserPlus size={15} /> Convidar
          </button>
          <Link
            href={`/canal/${canal.id}/configuracoes`}
            aria-label="Configurações do canal"
            className="grid h-8 w-8 place-items-center rounded-lg border border-linha bg-superficie text-tinta-2 transition-colors hover:text-tinta"
          >
            <Settings2 size={15} />
          </Link>
        </div>
      </header>

      <DndContext
        sensors={sensores}
        collisionDetection={closestCorners}
        onDragStart={({ active }: DragStartEvent) => setArrastando(String(active.id))}
        onDragEnd={aoSoltar}
        onDragCancel={() => setArrastando(null)}
      >
        <div className="flex flex-1 gap-3 overflow-x-auto px-5 pb-6 md:px-8">
          {COLUNAS.map((coluna) => (
            <Coluna
              key={coluna.id}
              id={coluna.id}
              nome={coluna.nome}
              itens={porColuna(coluna.id)}
              canal={canal}
              aoAdicionar={() => aoAdicionar(coluna.id)}
            />
          ))}
        </div>

        <DragOverlay>
          {emArrasto && <Cartao conteudo={emArrasto} canal={canal} arrastavel={false} />}
        </DragOverlay>
      </DndContext>

      <PainelCard canal={canal} />
    </div>
  );
}

function Coluna({
  id,
  nome,
  itens,
  canal,
  aoAdicionar,
}: {
  id: Status;
  nome: string;
  itens: Conteudo[];
  canal: Canal;
  aoAdicionar: () => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id });

  return (
    <section className="flex w-[268px] shrink-0 flex-col">
      <div className="mb-2 flex items-center gap-2 px-1">
        <h2 className="text-[13px] font-semibold">{nome}</h2>
        <span className="font-mono text-[11px] text-tinta-3">{itens.length}</span>
        <button
          onClick={aoAdicionar}
          aria-label={`Adicionar em ${nome}`}
          className="ml-auto grid h-6 w-6 place-items-center rounded text-tinta-3 transition-colors hover:bg-superficie hover:text-tinta"
        >
          <Plus size={14} />
        </button>
      </div>

      <div
        ref={setNodeRef}
        className={`flex flex-1 flex-col gap-2 rounded-xl p-1.5 transition-colors ${
          isOver ? "bg-acao-fraca" : "bg-tinta/[0.025]"
        }`}
      >
        <SortableContext items={itens.map((i) => i.id)} strategy={verticalListSortingStrategy}>
          {itens.map((conteudo) => (
            <Cartao key={conteudo.id} conteudo={conteudo} canal={canal} arrastavel />
          ))}
        </SortableContext>

        {itens.length === 0 && (
          <button
            onClick={aoAdicionar}
            className="m-1 rounded-lg border border-dashed border-linha py-6 text-[13px] text-tinta-3 transition-colors hover:border-acao hover:text-acao"
          >
            Arraste um card ou crie um novo
          </button>
        )}
      </div>
    </section>
  );
}

function Cartao({
  conteudo,
  canal,
  arrastavel,
}: {
  conteudo: Conteudo;
  canal: Canal;
  arrastavel: boolean;
}) {
  const { abrir, anexosPorConteudo, comentariosPorConteudo } = useQuadro();
  const sortable = useSortable({ id: conteudo.id, disabled: !arrastavel });
  const dias = diasAte(conteudo.publicarEm);
  const nomeTipo = canal?.tipos.find((t) => t.id === conteudo.tipoId)?.nome ?? null;
  const anexos = anexosPorConteudo(conteudo.id);
  const comentarios = comentariosPorConteudo(conteudo.id);

  const estilo = arrastavel
    ? {
        transform: CSS.Translate.toString(sortable.transform),
        transition: sortable.transition,
        opacity: sortable.isDragging ? 0.35 : 1,
      }
    : { boxShadow: "0 16px 40px -16px rgba(20,22,26,0.45)", cursor: "grabbing" };

  return (
    <article
      ref={arrastavel ? sortable.setNodeRef : undefined}
      style={estilo}
      {...(arrastavel ? sortable.attributes : {})}
      {...(arrastavel ? sortable.listeners : {})}
      onClick={() => abrir(conteudo.id)}
      className="cursor-grab rounded-lg border border-linha bg-superficie p-3 transition-shadow hover:shadow-[0_6px_16px_-10px_rgba(20,22,26,0.4)]"
    >
      <p className="text-[13.5px] leading-snug font-medium">
        {conteudo.titulo || <span className="text-tinta-3">Sem título</span>}
      </p>

      <div className="mt-2.5 flex items-center gap-2">
        {nomeTipo && (
          <span
            className="rounded px-1.5 py-0.5 font-mono text-[9px] tracking-wider uppercase"
            style={{ background: `${canal?.cor}14`, color: canal?.cor }}
          >
            {nomeTipo}
          </span>
        )}
        {dias !== null && conteudo.status !== "publicado" && (
          <span
            className="font-mono text-[10px] font-bold"
            style={{
              color: dias < 0 ? "var(--color-alerta)" : dias <= 3 ? "var(--color-ambar)" : "var(--color-tinta-3)",
            }}
          >
            {dias < 0 ? `${-dias} D DE ATRASO` : dias === 0 ? "HOJE" : `EM ${dias} D`}
          </span>
        )}

        <span className="ml-auto flex items-center gap-2 text-tinta-3">
          {anexos.length > 0 && (
            <span className="flex items-center gap-0.5 font-mono text-[10px]">
              <Paperclip size={11} /> {anexos.length}
            </span>
          )}
          {comentarios.length > 0 && (
            <span className="flex items-center gap-0.5 font-mono text-[10px]">
              <MessageSquare size={11} /> {comentarios.length}
            </span>
          )}
        </span>
      </div>
    </article>
  );
}
```


- [ ] **Step 2: Página vira Server Component**

Substitua `prototipo/app/canal/[id]/page.tsx` por:

```tsx
import { criarClienteServidor } from "@/lib/supabase/server";
import { listarConteudos } from "@/lib/conteudos/consultas";
import { QuadroCanal } from "@/lib/quadro";
import QuadroKanban from "@/components/QuadroKanban";
import { listarCanais } from "@/lib/canais/consultas";

export default async function PaginaCanal({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await criarClienteServidor();

  const canais = await listarCanais(supabase);
  const canal = canais.find((c) => c.id === id);

  if (!canal) {
    return (
      <div className="mx-auto max-w-md px-5 py-20 text-center">
        <p className="text-tinta-2">Você não tem acesso a este canal.</p>
      </div>
    );
  }

  const conteudosIniciais = await listarConteudos(supabase, id);

  return (
    <QuadroCanal canalId={id} conteudosIniciais={conteudosIniciais}>
      <QuadroKanban canal={canal} />
    </QuadroCanal>
  );
}
```

**Por que buscar `canais` de novo aqui** (em vez de usar `useLoja()`, que já tem a lista): esta página virou Server Component (para atender "leitura de página no servidor" da spec e poder fazer o fetch de conteúdos em paralelo com o do canal antes de qualquer renderização), e Server Components não têm acesso ao contexto React `Loja` do lado do cliente. É uma segunda leitura de `listarCanais`, redundante com a que `app/layout.tsx` já faz — aceitável nesta fase (é uma query leve, cacheada por request); otimizar isso (ex.: um cache por requisição) fica para quando isso se mostrar um problema real, não antes.

- [ ] **Step 3: Verificação de tipos**

```bash
npx tsc --noEmit
```

Expected: sem erros em `app/canal/[id]/page.tsx` ou `components/QuadroKanban.tsx`. Erros em `components/PainelCard.tsx` (que ainda importa de `lib/loja` para conteúdos) são esperados — Task 6 resolve.

- [ ] **Step 4: Commit**

```bash
git add "prototipo/app/canal/[id]/page.tsx" prototipo/components/QuadroKanban.tsx
git commit -m "feat: kanban real — carga no servidor, escrita pelo QuadroCanal"
```

---

## Task 6: Painel do card real — sai do layout global, entra no quadro

**Files:**
- Modify: `prototipo/components/PainelCard.tsx`
- Modify: `prototipo/components/Estrutura.tsx`

**Interfaces:**
- Consumes: `useQuadro()` (Task 4).
- Produces: nenhuma nova interface consumida por outras tasks.

- [ ] **Step 1: `PainelCard` passa a receber `canal` e usar `useQuadro()`**

Reescreva `prototipo/components/PainelCard.tsx` trocando a fonte de dados: em vez de `useLoja()` para `conteudos`/`aberto`/`abrir`/`atualizar`/`remover`/`comentar`/`canalPorId`, use `useQuadro()` para tudo relacionado ao conteúdo (`conteudos`, `aberto`, `abrir`, `atualizar`, `remover`, `comentariosPorConteudo`, `comentar`) e receba `canal: Canal` como prop (o card aberto sempre pertence ao canal do quadro em que `PainelCard` está montado agora, então não precisa mais resolver o canal por `canalId`):

```tsx
"use client";

import { useEffect, useRef, useState } from "react";
import {
  Bold,
  Check,
  ImagePlus,
  Italic,
  Link2,
  List,
  Quote,
  Trash2,
  Type,
  X,
} from "lucide-react";
import { COLUNAS, diasAte } from "@/lib/loja";
import { useQuadro } from "@/lib/quadro";
import type { Canal } from "@/lib/canais/tipos";

export default function PainelCard({ canal }: { canal: Canal }) {
  const { conteudos, aberto, abrir, atualizar, remover, comentariosPorConteudo, comentar } = useQuadro();
  const conteudo = conteudos.find((c) => c.id === aberto) ?? null;
  const [salvo, setSalvo] = useState(false);
  const [novoComentario, setNovoComentario] = useState("");
  const editorRef = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (conteudo && editorRef.current) editorRef.current.innerHTML = conteudo.roteiro;
  }, [conteudo?.id]);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && abrir(null);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [abrir]);

  if (!conteudo) return null;

  const dias = diasAte(conteudo.publicarEm);
  const comentarios = comentariosPorConteudo(conteudo.id);

  function salvarComAtraso(campos: Parameters<typeof atualizar>[1]) {
    if (!conteudo) return;
    atualizar(conteudo.id, campos);
    if (timer.current) clearTimeout(timer.current);
    setSalvo(false);
    timer.current = setTimeout(() => setSalvo(true), 800);
  }

  const comando = (cmd: string, valor?: string) => {
    document.execCommand(cmd, false, valor);
    editorRef.current?.focus();
    salvarComAtraso({ roteiro: editorRef.current?.innerHTML ?? "" });
  };

  const botaoFerramenta =
    "grid h-8 w-8 place-items-center rounded-md text-tinta-2 transition-colors hover:bg-papel hover:text-tinta";

  return (
    <>
      <div
        className="fixed inset-0 z-40 bg-tinta/15 backdrop-blur-[1px]"
        onClick={() => abrir(null)}
      />
      <aside className="fixed top-0 right-0 z-50 flex h-full w-full max-w-[540px] flex-col border-l border-linha bg-superficie shadow-[-24px_0_60px_-30px_rgba(20,22,26,0.4)]">
        <header className="flex items-center justify-between border-b border-linha px-5 py-3">
          <div className="flex items-center gap-2">
            <span
              className="grid h-5 w-5 place-items-center rounded font-mono text-[8px] font-bold text-white"
              style={{ background: canal.cor }}
            >
              {canal.inicial}
            </span>
            <span className="mono-etiqueta">{canal.nome}</span>
            <span className="mono-etiqueta">/</span>
            <span className="mono-etiqueta">{COLUNAS.find((c) => c.id === conteudo.status)?.nome}</span>
          </div>
          <div className="flex items-center gap-1">
            <span
              className={`mr-1 flex items-center gap-1 font-mono text-[10px] tracking-wider text-tinta-3 transition-opacity ${
                salvo ? "opacity-100" : "opacity-0"
              }`}
            >
              <Check size={11} /> SALVO
            </span>
            <button
              onClick={() => {
                remover(conteudo.id);
                abrir(null);
              }}
              aria-label="Excluir conteúdo"
              className={botaoFerramenta}
            >
              <Trash2 size={15} />
            </button>
            <button onClick={() => abrir(null)} aria-label="Fechar" className={botaoFerramenta}>
              <X size={16} />
            </button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          <input
            value={conteudo.titulo}
            onChange={(e) => salvarComAtraso({ titulo: e.target.value })}
            placeholder="Título do conteúdo"
            className="w-full bg-transparent font-display text-[26px] leading-tight font-bold tracking-tight outline-none placeholder:text-tinta-3"
          />

          <div className="mt-5 grid grid-cols-[88px_1fr] items-center gap-y-2.5 border-y border-linha py-4 text-sm">
            <span className="mono-etiqueta">Tipo</span>
            <select
              value={conteudo.tipoId ?? ""}
              onChange={(e) => salvarComAtraso({ tipoId: e.target.value || null })}
              className="w-fit rounded-md border border-linha px-2 py-1 text-sm outline-none focus:border-acao"
            >
              <option value="">Ainda não definido</option>
              {canal.tipos.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nome}
                </option>
              ))}
            </select>

            <span className="mono-etiqueta">Prazo</span>
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={conteudo.publicarEm ?? ""}
                onChange={(e) => salvarComAtraso({ publicarEm: e.target.value || null })}
                className="rounded-md border border-linha px-2 py-1 font-mono text-[13px] outline-none focus:border-acao"
              />
              {dias !== null && conteudo.status !== "publicado" && (
                <span
                  className="rounded px-1.5 py-0.5 font-mono text-[10px] font-bold text-white"
                  style={{
                    background:
                      dias < 0 ? "var(--color-alerta)" : dias <= 3 ? "var(--color-ambar)" : "var(--color-tinta-3)",
                  }}
                >
                  {dias < 0 ? `${-dias} D DE ATRASO` : dias === 0 ? "HOJE" : `EM ${dias} D`}
                </span>
              )}
            </div>
          </div>

          <section className="mt-5">
            <p className="mono-etiqueta mb-2">Notas da ideia</p>
            <textarea
              value={conteudo.notas}
              onChange={(e) => salvarComAtraso({ notas: e.target.value })}
              placeholder="De onde veio, qual o ângulo, o que não pode faltar."
              rows={3}
              className="w-full resize-none rounded-lg bg-papel px-3 py-2.5 text-sm leading-relaxed outline-none placeholder:text-tinta-3 focus:ring-1 focus:ring-acao"
            />
          </section>

          <section className="mt-6">
            <div className="mb-1 flex items-center justify-between">
              <p className="mono-etiqueta">Roteiro</p>
              <div className="flex items-center gap-0.5">
                <button onClick={() => comando("formatBlock", "h2")} aria-label="Título" className={botaoFerramenta}>
                  <Type size={14} />
                </button>
                <button onClick={() => comando("bold")} aria-label="Negrito" className={botaoFerramenta}>
                  <Bold size={14} />
                </button>
                <button onClick={() => comando("italic")} aria-label="Itálico" className={botaoFerramenta}>
                  <Italic size={14} />
                </button>
                <button
                  onClick={() => comando("insertUnorderedList")}
                  aria-label="Lista"
                  className={botaoFerramenta}
                >
                  <List size={14} />
                </button>
                <button
                  onClick={() => comando("formatBlock", "blockquote")}
                  aria-label="Citação"
                  className={botaoFerramenta}
                >
                  <Quote size={14} />
                </button>
              </div>
            </div>
            <div
              ref={editorRef}
              contentEditable
              suppressContentEditableWarning
              data-vazio="Comece a escrever o roteiro…"
              onInput={() => salvarComAtraso({ roteiro: editorRef.current?.innerHTML ?? "" })}
              className="editor-roteiro min-h-40 rounded-lg border border-transparent py-1 text-[15px] leading-relaxed outline-none focus:border-linha focus:px-3"
            />
          </section>

          <section className="mt-6">
            <p className="mono-etiqueta mb-2">Anexos</p>
            <div className="flex flex-col gap-1.5">
              <div className="flex gap-2">
                <button className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-dashed border-linha py-2.5 text-sm text-tinta-2 transition-colors hover:border-acao hover:text-acao">
                  <ImagePlus size={15} /> Enviar imagem
                </button>
                <button className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-dashed border-linha py-2.5 text-sm text-tinta-2 transition-colors hover:border-acao hover:text-acao">
                  <Link2 size={15} /> Adicionar link
                </button>
              </div>
            </div>
          </section>

          <section className="mt-6 pb-4">
            <p className="mono-etiqueta mb-2">Comentários</p>
            <div className="flex flex-col gap-3">
              {comentarios.map((k) => (
                <div key={k.id} className="flex gap-2.5">
                  <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-papel font-mono text-[9px] font-bold text-tinta-2">
                    {k.inicial}
                  </span>
                  <div className="min-w-0">
                    <p className="text-[13px]">
                      <span className="font-semibold">{k.autor}</span>{" "}
                      <span className="font-mono text-[11px] text-tinta-3">{k.quando}</span>
                    </p>
                    <p className="text-sm text-tinta-2">{k.texto}</p>
                  </div>
                </div>
              ))}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!novoComentario.trim()) return;
                  comentar(conteudo.id, novoComentario.trim());
                  setNovoComentario("");
                }}
                className="flex gap-2"
              >
                <input
                  value={novoComentario}
                  onChange={(e) => setNovoComentario(e.target.value)}
                  placeholder="Escrever um comentário"
                  className="flex-1 rounded-lg bg-papel px-3 py-2 text-sm outline-none placeholder:text-tinta-3 focus:ring-1 focus:ring-acao"
                />
                <button className="rounded-lg bg-acao px-3.5 text-sm font-medium text-sobre-acao transition-opacity hover:opacity-90">
                  Enviar
                </button>
              </form>
            </div>
          </section>
        </div>
      </aside>
    </>
  );
}
```

Note que a seção "Anexos" perdeu o `.map` sobre `conteudo.anexos` (que não existe mais no tipo `Conteudo` real — anexos não são persistidos nesta fase) e ficou só com os dois botões decorativos, exatamente como já eram (sem `onClick`) antes desta fase.

- [ ] **Step 2: Remover `PainelCard` do layout global**

Em `prototipo/components/Estrutura.tsx`, remova a linha `<PainelCard />` (ela ficava perto do fim do componente, ao lado do diálogo de novo canal) e remova o import de `PainelCard` (`import PainelCard from "@/components/PainelCard";`) — o painel agora é montado só dentro de `QuadroKanban` (Task 5), por canal.

- [ ] **Step 3: Verificação de tipos e testes**

```bash
npx tsc --noEmit
npm test
```

Expected: `tsc` limpo em todo o projeto (nenhum arquivo deveria mais importar os campos de conteúdo removidos de `lib/loja.tsx` neste ponto — exceto `Fita.tsx`, `app/page.tsx` e o sino de `Estrutura.tsx`, que a Task 7 resolve). Se `tsc` acusar erro nesses três arquivos específicos, é esperado — prossiga. 44 testes existentes em PASS (mais os 4 novos de `posicao.test.ts` e os 6 de `conteudos.test.ts` das Tasks 2 e 3).

- [ ] **Step 4: Verificação manual**

```bash
npm run dev
```

1. Abra um canal seu (`/canal/<id>`). Crie um card em "Ideia", confirme que abre o painel automaticamente.
2. Digite um título, espere o indicador "SALVO" aparecer. Recarregue a página (`F5`) — o título deve persistir (prova que gravou no banco, não só em memória).
3. Arraste o card para "Roteiro". Recarregue — confirme que a coluna persistiu.
4. Abra o painel, escolha um "Tipo" (se o canal tiver algum tipo de conteúdo configurado). Recarregue — confirme que persistiu.
5. Exclua o card pelo ícone de lixeira no painel — confirme que sumiu do quadro e, ao recarregar, continua sumido.

- [ ] **Step 5: Commit**

```bash
git add prototipo/components/PainelCard.tsx prototipo/components/Estrutura.tsx
git commit -m "feat: painel do card real, movido para dentro do quadro do canal"
```

---

## Task 7: Simplificar `Loja` e os consumidores órfãos (Fita, Próximos prazos, sino)

**Files:**
- Modify: `prototipo/lib/loja.tsx`
- Modify: `prototipo/components/Fita.tsx`
- Modify: `prototipo/app/page.tsx`
- Modify: `prototipo/components/Estrutura.tsx`

**Interfaces:**
- Consumes: nenhuma nova.
- Produces: `Loja`/`useLoja()` volta a expor só `canais`, `canalPorId`, `usuarioId` (o formato de antes desta fase). `Status`, `COLUNAS`, `diasAte` continuam exportados de `lib/loja.tsx` (são usados pelo quadro e por outros lugares).

- [ ] **Step 1: Remover de `lib/loja.tsx` tudo que só existia para o mock de conteúdos**

Edite `prototipo/lib/loja.tsx`: remova os tipos `Anexo`, `Comentario`, `Conteudo`, a constante `INICIAL`, e do tipo `Ctx` e do corpo de `Loja`/`useMemo` remova `conteudos`, `mover`, `atualizar`, `criar`, `remover`, `comentar`, `aberto`, `abrir` (tudo que a Task 4 substituiu por `QuadroCanal`). O arquivo final deve manter: `Status`, `COLUNAS`, `Canal` (re-export), `Ctx` só com `canais`/`canalPorId`/`usuarioId`, `Loja`, `useLoja`, `diasAte`.

- [ ] **Step 2: `Fita.tsx` mostra o estado vazio diretamente**

Em `prototipo/components/Fita.tsx`, troque a linha `const { conteudos, abrir, canalPorId } = useLoja();` por:

```tsx
export default function Fita() {
  const { canalPorId } = useLoja();
  const conteudos: never[] = [];
  const abrir = (_id: string) => {};
```

`canalPorId` continua vindo de `useLoja()` (é usado, sem alteração de comportamento, dentro do `.map` mais abaixo em `doDia.map((c) => { const canal = canalPorId(c.canalId); ... })` — mas como `conteudos` agora é sempre `[]`, `doDia` também é sempre `[]` e esse trecho nunca executa; `canalPorId` só precisa continuar declarado para o TypeScript compilar). Mantenha o resto do componente como está — o `.filter`/`.map` sobre um array vazio simplesmente não renderiza nada, preservando o layout do widget tal como já se comportava antes desta fase, vazio até a Fase 6 ligar isso a uma consulta real entre canais.

- [ ] **Step 3: Dashboard ("Próximos prazos") mostra o estado vazio diretamente**

Em `prototipo/app/page.tsx`, troque `const { canais, canalPorId, conteudos, abrir } = useLoja();` por:

```tsx
  const { canais, canalPorId } = useLoja();
  const conteudos: never[] = [];
  const abrir = (_id: string) => {};
```

`canalPorId` segue vindo de `useLoja()` (usado, sem alteração de comportamento, dentro do `.map` da seção "Próximos prazos" — `const canal = canalPorId(c.canalId); if (!canal) return null;` — que nunca executa já que `proximos` deriva de `conteudos`, agora sempre `[]`, mas precisa continuar declarado para compilar). O restante do componente (incluindo a seção "Canais", que já usa `canais` do `useLoja()`) permanece igual.

- [ ] **Step 4: Sino de `Estrutura.tsx` mostra o estado vazio diretamente**

Em `prototipo/components/Estrutura.tsx`, troque `const { canais, canalPorId, conteudos, abrir } = useLoja();` por:

```tsx
  const { canais, canalPorId } = useLoja();
  const conteudos: never[] = [];
  const abrir = (_id: string) => {};
```

`canalPorId` segue vindo de `useLoja()` pelo mesmo motivo do Step 3: o bloco do sino que o usa (`const canal = canalPorId(c.canalId); if (!canal) return null;`) nunca executa, já que `avisos` deriva de `conteudos`, agora sempre `[]`, mas o identificador precisa continuar declarado para compilar.

- [ ] **Step 5: Verificação de tipos e testes**

```bash
npx tsc --noEmit
npm test
```

Expected: `tsc` limpo em todo o projeto, zero erros. Suíte completa em PASS (55 testes: os 44 anteriores + os 5 novos de `posicao.test.ts` + os 6 novos de `conteudos.test.ts`).

- [ ] **Step 6: Verificação manual final**

```bash
npm run dev
```

1. Abra `/` — dashboard carrega, "Fita" e "Próximos prazos" aparecem vazios (comportamento inalterado desde a Fase 2).
2. Abra a sidebar — sino de notificações sem badge (nenhum aviso), sem erro no console.
3. Repita o roteiro da Task 6 Step 4 (criar card, mover, editar, excluir, recarregando entre cada passo) para confirmar que nada quebrou com a simplificação de `Loja`.

- [ ] **Step 7: Commit**

```bash
git add prototipo/lib/loja.tsx prototipo/components/Fita.tsx prototipo/app/page.tsx prototipo/components/Estrutura.tsx
git commit -m "refactor: Loja volta a expor só canais e usuário; widgets cross-canal ficam vazios até a Fase 6"
```

---

## Self-Review

**Cobertura da spec (Fase 3 = seção 9, item 3 — "Kanban com drag-and-drop e painel do card"):**
- Cards reais por canal, CRUD completo (criar/ler/atualizar/excluir) → Tasks 3, 4, 5.
- Drag-and-drop persistindo `status`/`posicao` com a fórmula exata da seção 3 → Tasks 2, 4, 5.
- Painel do card com autosave real de título, tipo, notas, roteiro e prazo → Tasks 4, 6.
- Escrita otimista + reversão + toast em falha (seção 7) → Tasks 1, 4.
- Modelo híbrido: leitura no servidor (seção 2) → Task 5 (página do canal vira Server Component).
- `content_type_id` como referência real (não mais nome em texto) → Tasks 3, 5, 6.

**Fora de escopo desta fase, de propósito:** anexos reais (upload de imagem, Storage) e editor de roteiro rico (Tiptap) são Fase 4; comentários persistidos e convite de equipe são Fase 5; calendário e sino ligados a dados reais entre canais são Fase 6 — os três continuam com o estado vazio/decorativo que já tinham ao final da Fase 2, agora de forma explícita (Task 7) em vez de acidental.
