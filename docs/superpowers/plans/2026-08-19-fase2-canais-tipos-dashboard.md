# Fase 2 — CRUD de Canais, Tipos de Conteúdo e Dashboard — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Substituir os canais mockados (`lib/loja.tsx`) por canais reais do Supabase: CRUD completo de canais e de seus tipos de conteúdo, dashboard e sidebar lendo dados reais, e uma tela de configurações do canal. Conteúdos (`contents`) continuam mockados/efêmeros — isso é Fase 3.

**Architecture:** Camada de dados em `lib/canais/` e `lib/tipos-conteudo/` com duas responsabilidades separadas por arquivo: `operacoes.ts` (funções puras de acesso a dados, recebem um `SupabaseClient` já autenticado — testáveis diretamente contra o Supabase local, no mesmo padrão dos testes de RLS da Fase 1) e `acoes.ts` (`"use server"`, finas, resolvem o cliente via `criarClienteServidor()`, chamam `operacoes.ts` e revalidam). O layout raiz (Server Component) busca a lista de canais uma vez e a injeta no contexto `Loja` — que passa a ser a fonte de verdade dos canais no cliente, substituindo o array mockado `CANAIS`. `contents` seguem em `lib/loja.tsx` como estado efêmero, agora referenciando `channel_id`s reais.

**Tech Stack:** Next.js 16 (App Router) + TypeScript + React 19, Supabase (Postgres/RLS já prontos na Fase 1), `@supabase/supabase-js`, `@supabase/ssr`, Vitest.

**Spec:** `docs/superpowers/specs/2026-08-18-gestao-conteudo-design.md`

## Global Constraints

- Interface 100% em pt-BR — inclusive nomes de função, variáveis de domínio, mensagens.
- Não usar shadcn/ui: seguir os tokens de `app/globals.css` (`--color-*`, `mono-etiqueta`, `--font-display/sans/mono`) e os padrões visuais já usados em `app/login/page.tsx`, `components/PainelCard.tsx`.
- Modelo híbrido de acesso: leitura de página no servidor (layout raiz busca os canais uma vez); escrita interativa via Server Actions finas que delegam a funções de operação testáveis.
- RLS já garante as permissões (Fase 1) — a UI não precisa reimplementar checagem de acesso para leitura/escrita no banco, mas **precisa** tratar visualmente o caso de acesso negado (seção 7 da spec: "Você não tem acesso a este canal", nunca uma tela vazia silenciosa).
- Sem novas migrations: o schema e a RLS da Fase 1 já cobrem `channels` e `content_types` por completo.
- `channels` não tem coluna de cor — cor e inicial do canal continuam sendo derivadas (agora por função pura determinística a partir de `id`/`nome`, não mais texto literal do mock).
- Fora de escopo desta fase (fica para as próximas): CRUD de `contents` real, membros/convites da tela de configurações (Fase 5), upload de ícone do canal.

---

## Task 1: Lógica pura — presets de tipos de conteúdo e aparência do canal

**Files:**
- Create: `prototipo/lib/canais/presets.ts`
- Create: `prototipo/lib/canais/apresentacao.ts`
- Test: `prototipo/tests/canais/presets.test.ts`
- Test: `prototipo/tests/canais/apresentacao.test.ts`

**Interfaces:**
- Consumes: nenhuma.
- Produces: `presetsPorPlataforma(plataforma: string): string[]`, `corDoCanal(id: string): string`, `inicialDoCanal(nome: string): string` — usadas pela Task 2 (presets ao criar canal) e pela Task 2/consultas (cor/inicial no objeto `Canal`).

- [ ] **Step 1: Escrever os testes (vão falhar)**

Crie `prototipo/tests/canais/presets.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { presetsPorPlataforma } from "@/lib/canais/presets";

describe("presetsPorPlataforma", () => {
  it("YouTube tem Vídeo longo e Shorts", () => {
    expect(presetsPorPlataforma("YouTube")).toEqual(["Vídeo longo", "Shorts"]);
  });

  it("Podcast tem Episódio", () => {
    expect(presetsPorPlataforma("Podcast")).toEqual(["Episódio"]);
  });

  it("Instagram tem Post e Reels", () => {
    expect(presetsPorPlataforma("Instagram")).toEqual(["Post", "Reels"]);
  });

  it("TikTok tem Corte e Original", () => {
    expect(presetsPorPlataforma("TikTok")).toEqual(["Corte", "Original"]);
  });

  it("Outro (ou qualquer plataforma livre) não tem preset", () => {
    expect(presetsPorPlataforma("Outro")).toEqual([]);
    expect(presetsPorPlataforma("Twitch")).toEqual([]);
  });
});
```

Crie `prototipo/tests/canais/apresentacao.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { corDoCanal, inicialDoCanal } from "@/lib/canais/apresentacao";

describe("corDoCanal", () => {
  it("é determinística para o mesmo id", () => {
    expect(corDoCanal("abc-123")).toBe(corDoCanal("abc-123"));
  });

  it("devolve uma cor em formato hexadecimal", () => {
    expect(corDoCanal("abc-123")).toMatch(/^#[0-9a-f]{6}$/);
  });
});

describe("inicialDoCanal", () => {
  it("usa a primeira letra da primeira e da última palavra", () => {
    expect(inicialDoCanal("Cristofer Responde")).toBe("CR");
    expect(inicialDoCanal("Cortes do Cristofer")).toBe("CC");
  });

  it("usa as duas primeiras letras quando só há uma palavra", () => {
    expect(inicialDoCanal("Sinal")).toBe("SI");
  });
});
```

- [ ] **Step 2: Rodar e confirmar falha**

```bash
cd "/c/Users/Usuario/Documents/Gerenciador de Conteudo/prototipo"
npm test -- tests/canais
```

Expected: FAIL — `@/lib/canais/presets` e `@/lib/canais/apresentacao` não existem.

- [ ] **Step 3: Implementar**

Crie `prototipo/lib/canais/presets.ts`:

```ts
const PRESETS: Record<string, string[]> = {
  YouTube: ["Vídeo longo", "Shorts"],
  TikTok: ["Corte", "Original"],
  Instagram: ["Post", "Reels"],
  Podcast: ["Episódio"],
};

export function presetsPorPlataforma(plataforma: string): string[] {
  return PRESETS[plataforma] ?? [];
}
```

Crie `prototipo/lib/canais/apresentacao.ts`:

```ts
const PALETA = [
  "#3b2fe0",
  "#0f9b8e",
  "#c2410c",
  "#b91c1c",
  "#7c3aed",
  "#0369a1",
  "#a16207",
  "#15803d",
];

export function corDoCanal(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  return PALETA[hash % PALETA.length];
}

export function inicialDoCanal(nome: string): string {
  const palavras = nome.trim().split(/\s+/).filter(Boolean);
  if (palavras.length === 0) return "??";
  if (palavras.length === 1) return palavras[0].slice(0, 2).toUpperCase();
  return (palavras[0][0] + palavras[palavras.length - 1][0]).toUpperCase();
}
```

- [ ] **Step 4: Rodar de novo e confirmar sucesso**

```bash
npm test -- tests/canais
```

Expected: PASS em todos os casos.

- [ ] **Step 5: Commit**

```bash
git add prototipo/lib/canais/presets.ts prototipo/lib/canais/apresentacao.ts prototipo/tests/canais/presets.test.ts prototipo/tests/canais/apresentacao.test.ts
git commit -m "feat: presets de tipos de conteúdo e aparência derivada do canal"
```

---

## Task 2: Camada de dados de canais e tipos de conteúdo

**Files:**
- Create: `prototipo/lib/canais/tipos.ts`
- Create: `prototipo/lib/canais/consultas.ts`
- Create: `prototipo/lib/canais/operacoes.ts`
- Create: `prototipo/lib/tipos-conteudo/operacoes.ts`
- Test: `prototipo/tests/integracao/canais.test.ts`
- Test: `prototipo/tests/integracao/tipos-conteudo.test.ts`

**Interfaces:**
- Consumes: `presetsPorPlataforma`, `corDoCanal`, `inicialDoCanal` (Task 1); `admin`, `criarUsuarioDeTeste`, `limparUsuario` (`tests/rls/helpers.ts`, Fase 1).
- Produces: tipo `Canal`, `TipoConteudo`; `listarCanais(supabase)`; `criarCanal(supabase, dados)`, `atualizarCanal(supabase, id, campos)`, `excluirCanal(supabase, id)`; `criarTipo(supabase, canalId, nome, ordem)`, `atualizarTipo(supabase, id, campos)`, `excluirTipo(supabase, id)` — usadas pela Task 3 (Server Actions) e pela Task 4 (layout).

- [ ] **Step 1: Definir os tipos**

Crie `prototipo/lib/canais/tipos.ts`:

```ts
export type TipoConteudo = {
  id: string;
  nome: string;
  ordem: number;
};

export type Canal = {
  id: string;
  nome: string;
  plataforma: string;
  iconeUrl: string | null;
  ownerId: string;
  cor: string;
  inicial: string;
  tipos: TipoConteudo[];
};
```

- [ ] **Step 2: Escrever os testes de integração (vão falhar)**

Crie `prototipo/tests/integracao/canais.test.ts`:

```ts
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, criarUsuarioDeTeste, limparUsuario, type UsuarioDeTeste } from "../rls/helpers";
import { criarCanal, atualizarCanal, excluirCanal } from "@/lib/canais/operacoes";
import { listarCanais } from "@/lib/canais/consultas";

describe("operações de canais", () => {
  let dono: UsuarioDeTeste;
  let outro: UsuarioDeTeste;
  const canaisCriados: string[] = [];

  beforeAll(async () => {
    const sufixo = Date.now();
    dono = await criarUsuarioDeTeste(`dono-${sufixo}@teste.com`);
    outro = await criarUsuarioDeTeste(`outro-${sufixo}@teste.com`);
  });

  afterAll(async () => {
    for (const id of canaisCriados) await admin.from("channels").delete().eq("id", id);
    await limparUsuario(dono.id);
    await limparUsuario(outro.id);
  });

  it("cria o canal e os tipos de conteúdo do preset da plataforma", async () => {
    const id = await criarCanal(dono.cliente, { nome: "Canal YouTube", plataforma: "YouTube" });
    canaisCriados.push(id);

    const { data: canal } = await admin.from("channels").select("*").eq("id", id).single();
    expect(canal?.nome).toBe("Canal YouTube");
    expect(canal?.owner_id).toBe(dono.id);

    const { data: tipos } = await admin
      .from("content_types")
      .select("nome, ordem")
      .eq("channel_id", id)
      .order("ordem");
    expect(tipos?.map((t) => t.nome)).toEqual(["Vídeo longo", "Shorts"]);
  });

  it("plataforma 'Outro' não cria tipos de conteúdo", async () => {
    const id = await criarCanal(dono.cliente, { nome: "Canal sem preset", plataforma: "Outro" });
    canaisCriados.push(id);

    const { data: tipos } = await admin.from("content_types").select("id").eq("channel_id", id);
    expect(tipos).toHaveLength(0);
  });

  it("atualizarCanal renomeia o canal", async () => {
    const id = await criarCanal(dono.cliente, { nome: "Nome antigo", plataforma: "Outro" });
    canaisCriados.push(id);

    await atualizarCanal(dono.cliente, id, { nome: "Nome novo" });

    const { data: canal } = await admin.from("channels").select("nome").eq("id", id).single();
    expect(canal?.nome).toBe("Nome novo");
  });

  it("excluirCanal remove o canal quando quem chama é o dono", async () => {
    const id = await criarCanal(dono.cliente, { nome: "Canal a excluir", plataforma: "Outro" });

    await excluirCanal(dono.cliente, id);

    const { data: canal } = await admin.from("channels").select("id").eq("id", id).maybeSingle();
    expect(canal).toBeNull();
  });

  it("excluirCanal lança erro quando quem chama não é o dono", async () => {
    const id = await criarCanal(dono.cliente, { nome: "Canal protegido", plataforma: "Outro" });
    canaisCriados.push(id);

    await expect(excluirCanal(outro.cliente, id)).rejects.toThrow();
  });

  it("listarCanais devolve os canais do usuário com os tipos de conteúdo aninhados e ordenados", async () => {
    const id = await criarCanal(dono.cliente, { nome: "Canal listado", plataforma: "Podcast" });
    canaisCriados.push(id);

    const canais = await listarCanais(dono.cliente);
    const canal = canais.find((c) => c.id === id);
    expect(canal?.tipos.map((t) => t.nome)).toEqual(["Episódio"]);
    expect(canal?.ownerId).toBe(dono.id);
  });
});
```

Crie `prototipo/tests/integracao/tipos-conteudo.test.ts`:

```ts
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, criarUsuarioDeTeste, limparUsuario, type UsuarioDeTeste } from "../rls/helpers";
import { criarCanal } from "@/lib/canais/operacoes";
import { criarTipo, atualizarTipo, excluirTipo } from "@/lib/tipos-conteudo/operacoes";

describe("operações de tipos de conteúdo", () => {
  let dono: UsuarioDeTeste;
  let canalId: string;

  beforeAll(async () => {
    dono = await criarUsuarioDeTeste(`dono-${Date.now()}@teste.com`);
    canalId = await criarCanal(dono.cliente, { nome: "Canal de tipos", plataforma: "Outro" });
  });

  afterAll(async () => {
    await admin.from("channels").delete().eq("id", canalId);
    await limparUsuario(dono.id);
  });

  it("criarTipo adiciona um tipo de conteúdo ao canal", async () => {
    await criarTipo(dono.cliente, canalId, "Live", 0);
    const { data } = await admin.from("content_types").select("nome").eq("channel_id", canalId);
    expect(data?.map((t) => t.nome)).toContain("Live");
  });

  it("atualizarTipo renomeia e reordena", async () => {
    await criarTipo(dono.cliente, canalId, "Bastidor", 1);
    const { data: tipo } = await admin
      .from("content_types")
      .select("id")
      .eq("channel_id", canalId)
      .eq("nome", "Bastidor")
      .single();

    await atualizarTipo(dono.cliente, tipo!.id, { nome: "Making of", ordem: 5 });

    const { data: atualizado } = await admin
      .from("content_types")
      .select("nome, ordem")
      .eq("id", tipo!.id)
      .single();
    expect(atualizado?.nome).toBe("Making of");
    expect(atualizado?.ordem).toBe(5);
  });

  it("excluirTipo remove o tipo de conteúdo", async () => {
    await criarTipo(dono.cliente, canalId, "Temporário", 9);
    const { data: tipo } = await admin
      .from("content_types")
      .select("id")
      .eq("channel_id", canalId)
      .eq("nome", "Temporário")
      .single();

    await excluirTipo(dono.cliente, tipo!.id);

    const { data: sumiu } = await admin.from("content_types").select("id").eq("id", tipo!.id).maybeSingle();
    expect(sumiu).toBeNull();
  });
});
```

- [ ] **Step 3: Rodar e confirmar falha**

```bash
npm test -- tests/integracao
```

Expected: FAIL — `@/lib/canais/operacoes`, `@/lib/canais/consultas` e `@/lib/tipos-conteudo/operacoes` não existem.

- [ ] **Step 4: Implementar as operações de canais**

Crie `prototipo/lib/canais/operacoes.ts`:

```ts
import type { SupabaseClient } from "@supabase/supabase-js";
import { presetsPorPlataforma } from "./presets";

export async function criarCanal(
  supabase: SupabaseClient,
  dados: { nome: string; plataforma: string },
): Promise<string> {
  const { data: sessao } = await supabase.auth.getUser();
  if (!sessao.user) throw new Error("não autenticado");

  const { data: canal, error } = await supabase
    .from("channels")
    .insert({ owner_id: sessao.user.id, nome: dados.nome, plataforma: dados.plataforma })
    .select()
    .single();
  if (error) throw error;

  const tipos = presetsPorPlataforma(dados.plataforma);
  if (tipos.length > 0) {
    const { error: erroTipos } = await supabase
      .from("content_types")
      .insert(tipos.map((nome, ordem) => ({ channel_id: canal.id, nome, ordem })));
    if (erroTipos) throw erroTipos;
  }

  return canal.id as string;
}

export async function atualizarCanal(
  supabase: SupabaseClient,
  id: string,
  campos: { nome?: string; plataforma?: string },
) {
  const { error } = await supabase.from("channels").update(campos).eq("id", id);
  if (error) throw error;
}

export async function excluirCanal(supabase: SupabaseClient, id: string) {
  const { error, count } = await supabase.from("channels").delete({ count: "exact" }).eq("id", id);
  if (error) throw error;
  if (!count) throw new Error("somente o dono pode excluir o canal");
}
```

Crie `prototipo/lib/canais/consultas.ts`:

```ts
import type { SupabaseClient } from "@supabase/supabase-js";
import { corDoCanal, inicialDoCanal } from "./apresentacao";
import type { Canal } from "./tipos";

export async function listarCanais(supabase: SupabaseClient): Promise<Canal[]> {
  const { data: canais, error } = await supabase
    .from("channels")
    .select("id, nome, plataforma, icone_url, owner_id")
    .order("created_at", { ascending: true });
  if (error) throw error;
  if (!canais || canais.length === 0) return [];

  const { data: tipos, error: erroTipos } = await supabase
    .from("content_types")
    .select("id, channel_id, nome, ordem")
    .in(
      "channel_id",
      canais.map((c) => c.id),
    )
    .order("ordem", { ascending: true });
  if (erroTipos) throw erroTipos;

  return canais.map((canal) => ({
    id: canal.id,
    nome: canal.nome,
    plataforma: canal.plataforma,
    iconeUrl: canal.icone_url,
    ownerId: canal.owner_id,
    cor: corDoCanal(canal.id),
    inicial: inicialDoCanal(canal.nome),
    tipos: (tipos ?? [])
      .filter((t) => t.channel_id === canal.id)
      .map((t) => ({ id: t.id, nome: t.nome, ordem: t.ordem })),
  }));
}
```

- [ ] **Step 5: Implementar as operações de tipos de conteúdo**

Crie `prototipo/lib/tipos-conteudo/operacoes.ts`:

```ts
import type { SupabaseClient } from "@supabase/supabase-js";

export async function criarTipo(supabase: SupabaseClient, canalId: string, nome: string, ordem: number) {
  const { error } = await supabase.from("content_types").insert({ channel_id: canalId, nome, ordem });
  if (error) throw error;
}

export async function atualizarTipo(
  supabase: SupabaseClient,
  id: string,
  campos: { nome?: string; ordem?: number },
) {
  const { error } = await supabase.from("content_types").update(campos).eq("id", id);
  if (error) throw error;
}

export async function excluirTipo(supabase: SupabaseClient, id: string) {
  const { error } = await supabase.from("content_types").delete().eq("id", id);
  if (error) throw error;
}
```

- [ ] **Step 6: Rodar de novo e confirmar sucesso**

```bash
npm test -- tests/integracao
```

Expected: PASS em todos os casos. (Requer `npx supabase status` com os serviços locais rodando — se não estiverem, `npx supabase start`.)

- [ ] **Step 7: Commit**

```bash
git add prototipo/lib/canais/tipos.ts prototipo/lib/canais/consultas.ts prototipo/lib/canais/operacoes.ts prototipo/lib/tipos-conteudo/operacoes.ts prototipo/tests/integracao/canais.test.ts prototipo/tests/integracao/tipos-conteudo.test.ts
git commit -m "feat: camada de dados de canais e tipos de conteúdo"
```

---

## Task 3: Server Actions de canais e tipos de conteúdo

**Files:**
- Create: `prototipo/lib/canais/acoes.ts`
- Create: `prototipo/lib/tipos-conteudo/acoes.ts`

**Interfaces:**
- Consumes: `criarClienteServidor()` (`lib/supabase/server.ts`, Fase 1); `criarCanal`, `atualizarCanal`, `excluirCanal` (Task 2); `criarTipo`, `atualizarTipo`, `excluirTipo` (Task 2).
- Produces: `criarCanalAction(dados)`, `atualizarCanalAction(id, campos)`, `excluirCanalAction(id)`, `criarTipoAction(canalId, nome, ordem)`, `atualizarTipoAction(id, campos)`, `excluirTipoAction(id)` — todas devolvem `{ ok: true, ... } | { ok: false, erro: string }`. Usadas pelas Tasks 5, 6 e 7 (componentes de UI).

- [ ] **Step 1: Server actions de canais**

Crie `prototipo/lib/canais/acoes.ts`:

```ts
"use server";

import { revalidatePath } from "next/cache";
import { criarClienteServidor } from "@/lib/supabase/server";
import { atualizarCanal, criarCanal, excluirCanal } from "./operacoes";

function mensagemDeErro(erro: unknown): string {
  return erro instanceof Error ? erro.message : "Não foi possível completar a ação.";
}

export async function criarCanalAction(dados: { nome: string; plataforma: string }) {
  const supabase = await criarClienteServidor();
  try {
    const id = await criarCanal(supabase, dados);
    revalidatePath("/", "layout");
    return { ok: true as const, id };
  } catch (erro) {
    return { ok: false as const, erro: mensagemDeErro(erro) };
  }
}

export async function atualizarCanalAction(id: string, campos: { nome?: string; plataforma?: string }) {
  const supabase = await criarClienteServidor();
  try {
    await atualizarCanal(supabase, id, campos);
    revalidatePath("/", "layout");
    return { ok: true as const };
  } catch (erro) {
    return { ok: false as const, erro: mensagemDeErro(erro) };
  }
}

export async function excluirCanalAction(id: string) {
  const supabase = await criarClienteServidor();
  try {
    await excluirCanal(supabase, id);
    revalidatePath("/", "layout");
    return { ok: true as const };
  } catch (erro) {
    return { ok: false as const, erro: mensagemDeErro(erro) };
  }
}
```

- [ ] **Step 2: Server actions de tipos de conteúdo**

Crie `prototipo/lib/tipos-conteudo/acoes.ts`:

```ts
"use server";

import { revalidatePath } from "next/cache";
import { criarClienteServidor } from "@/lib/supabase/server";
import { atualizarTipo, criarTipo, excluirTipo } from "./operacoes";

function mensagemDeErro(erro: unknown): string {
  return erro instanceof Error ? erro.message : "Não foi possível completar a ação.";
}

export async function criarTipoAction(canalId: string, nome: string, ordem: number) {
  const supabase = await criarClienteServidor();
  try {
    await criarTipo(supabase, canalId, nome, ordem);
    revalidatePath("/", "layout");
    return { ok: true as const };
  } catch (erro) {
    return { ok: false as const, erro: mensagemDeErro(erro) };
  }
}

export async function atualizarTipoAction(id: string, campos: { nome?: string; ordem?: number }) {
  const supabase = await criarClienteServidor();
  try {
    await atualizarTipo(supabase, id, campos);
    revalidatePath("/", "layout");
    return { ok: true as const };
  } catch (erro) {
    return { ok: false as const, erro: mensagemDeErro(erro) };
  }
}

export async function excluirTipoAction(id: string) {
  const supabase = await criarClienteServidor();
  try {
    await excluirTipo(supabase, id);
    revalidatePath("/", "layout");
    return { ok: true as const };
  } catch (erro) {
    return { ok: false as const, erro: mensagemDeErro(erro) };
  }
}
```

Server Actions rodam apenas no runtime do Next.js (dependem de `next/headers`), não são testáveis via Vitest puro — a lógica que importa (a camada `operacoes.ts`) já está coberta pelos testes de integração da Task 2. Este Task é verificado manualmente na Task 5.

- [ ] **Step 3: Commit**

```bash
git add prototipo/lib/canais/acoes.ts prototipo/lib/tipos-conteudo/acoes.ts
git commit -m "feat: server actions de canais e tipos de conteúdo"
```

---

## Task 4: `Loja` passa a carregar canais reais

**Files:**
- Modify: `prototipo/lib/loja.tsx`
- Modify: `prototipo/app/layout.tsx`

**Interfaces:**
- Consumes: tipo `Canal` (Task 2); `listarCanais` (Task 2); `criarClienteServidor()` (Fase 1).
- Produces: contexto `useLoja()` ganha `canais: Canal[]`, `canalPorId: (id: string) => Canal | undefined`, `usuarioId: string | null` — consumidos pelas Tasks 5, 6 e 7. Remove o export `canalPorId` de nível de módulo e o array mockado `CANAIS` (breaking change interno, corrigido pelas Tasks 5 e 6).

- [ ] **Step 1: Reescrever `lib/loja.tsx`**

Substitua o conteúdo de `prototipo/lib/loja.tsx` por:

```tsx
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
```

- [ ] **Step 2: Layout raiz busca os canais e alimenta a `Loja`**

Em `prototipo/app/layout.tsx`, ajuste o `RootLayout`:

```tsx
import type { Metadata } from "next";
import { Bricolage_Grotesque, Instrument_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { Loja } from "@/lib/loja";
import Estrutura from "@/components/Estrutura";
import { criarClienteServidor } from "@/lib/supabase/server";
import { listarCanais } from "@/lib/canais/consultas";

const display = Bricolage_Grotesque({ subsets: ["latin"], variable: "--fonte-display" });
const corpo = Instrument_Sans({ subsets: ["latin"], variable: "--fonte-corpo" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--fonte-mono" });

export const metadata: Metadata = {
  title: "Bastidor — gestão de conteúdo",
  description: "Da ideia à publicação, em todos os seus canais.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const supabase = await criarClienteServidor();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const canais = user ? await listarCanais(supabase) : [];

  return (
    <html lang="pt-BR" className={`${display.variable} ${corpo.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var t=localStorage.getItem("bastidor:tema");if(!t)t=matchMedia("(prefers-color-scheme: dark)").matches?"escuro":"claro";if(t==="escuro")document.documentElement.classList.add("escuro")}catch(e){}`,
          }}
        />
      </head>
      <body>
        <Loja canais={canais} usuarioId={user?.id ?? null}>
          <Estrutura emailUsuario={user?.email ?? null}>{children}</Estrutura>
        </Loja>
      </body>
    </html>
  );
}
```

- [ ] **Step 3: Verificação manual**

```bash
npm run dev
```

Expected: com Docker/Supabase local rodando (`npx supabase status`), abrir `http://localhost:3000/login`, entrar, e o app compila sem erro — mesmo que `app/page.tsx`, `components/Estrutura.tsx`, `components/Fita.tsx` e `components/PainelCard.tsx` ainda não tenham sido atualizados (erros de tipo/importação nesses arquivos são esperados até as próximas tasks; se o build falhar por eles, prossiga mesmo assim — serão corrigidos nas Tasks 5 e 6).

- [ ] **Step 4: Commit**

```bash
git add prototipo/lib/loja.tsx prototipo/app/layout.tsx
git commit -m "feat: Loja carrega canais reais via layout raiz"
```

---

## Task 5: Diálogo "Novo canal", dashboard e sidebar com canais reais

**Files:**
- Create: `prototipo/components/DialogoNovoCanal.tsx`
- Modify: `prototipo/app/page.tsx`
- Modify: `prototipo/components/Estrutura.tsx`
- Modify: `prototipo/components/Fita.tsx`
- Modify: `prototipo/components/PainelCard.tsx`

**Interfaces:**
- Consumes: `criarCanalAction` (Task 3); `useLoja()` com `canais`/`canalPorId` (Task 4).
- Produces: nenhuma nova interface consumida por tasks futuras.

- [ ] **Step 1: Diálogo de criação de canal**

Crie `prototipo/components/DialogoNovoCanal.tsx`:

```tsx
"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { criarCanalAction } from "@/lib/canais/acoes";

const PLATAFORMAS = ["YouTube", "TikTok", "Instagram", "Podcast", "Outro"];

export default function DialogoNovoCanal({ aoFechar }: { aoFechar: () => void }) {
  const [nome, setNome] = useState("");
  const [plataforma, setPlataforma] = useState(PLATAFORMAS[0]);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");

  async function aoEnviar(evento: React.FormEvent) {
    evento.preventDefault();
    setEnviando(true);
    setErro("");
    const resultado = await criarCanalAction({ nome, plataforma });
    if (resultado.ok) {
      aoFechar();
    } else {
      setErro(resultado.erro);
      setEnviando(false);
    }
  }

  return (
    <>
      <div className="fixed inset-0 z-40 bg-tinta/15 backdrop-blur-[1px]" onClick={aoFechar} />
      <div className="fixed inset-0 z-50 grid place-items-center px-5">
        <div className="w-full max-w-sm rounded-xl border border-linha bg-superficie p-6 shadow-[0_24px_60px_-24px_rgba(20,22,26,0.4)]">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-lg font-bold tracking-tight">Novo canal</h2>
            <button
              onClick={aoFechar}
              aria-label="Fechar"
              className="grid h-7 w-7 place-items-center rounded-md text-tinta-3 transition-colors hover:bg-papel hover:text-tinta"
            >
              <X size={15} />
            </button>
          </div>

          <form onSubmit={aoEnviar} className="flex flex-col gap-3">
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="mono-etiqueta">Nome</span>
              <input
                required
                autoFocus
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder="Ex.: Cristofer Responde"
                className="rounded-lg border border-linha bg-papel px-3 py-2 text-sm outline-none focus-visible:border-acao"
              />
            </label>

            <label className="flex flex-col gap-1.5 text-sm">
              <span className="mono-etiqueta">Plataforma</span>
              <select
                value={plataforma}
                onChange={(e) => setPlataforma(e.target.value)}
                className="rounded-lg border border-linha bg-papel px-3 py-2 text-sm outline-none focus-visible:border-acao"
              >
                {PLATAFORMAS.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </label>

            {erro && <p className="text-sm text-alerta">{erro}</p>}

            <button
              type="submit"
              disabled={enviando}
              className="mt-1 rounded-lg bg-acao px-3 py-2 text-sm font-medium text-sobre-acao transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              {enviando ? "Criando..." : "Criar canal"}
            </button>
          </form>
        </div>
      </div>
    </>
  );
}
```

- [ ] **Step 2: Dashboard (`app/page.tsx`) com canais reais**

Substitua o conteúdo de `prototipo/app/page.tsx` por:

```tsx
"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Plus } from "lucide-react";
import Fita from "@/components/Fita";
import DialogoNovoCanal from "@/components/DialogoNovoCanal";
import { COLUNAS, diasAte, useLoja } from "@/lib/loja";

export default function Painel() {
  const { canais, canalPorId, conteudos, abrir } = useLoja();
  const [dialogoAberto, setDialogoAberto] = useState(false);

  const proximos = conteudos
    .filter((c) => c.status !== "publicado" && c.publicarEm)
    .sort((a, b) => (a.publicarEm! < b.publicarEm! ? -1 : 1))
    .slice(0, 6);

  return (
    <div className="mx-auto max-w-6xl px-5 py-8 md:px-8">
      <header className="mb-7">
        <p className="mono-etiqueta">
          {new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" })}
        </p>
        <h1 className="mt-1 font-display text-[34px] leading-none font-extrabold tracking-tight">
          O que está em produção
        </h1>
      </header>

      <Fita />

      <section className="mt-10">
        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="font-display text-lg font-bold tracking-tight">Canais</h2>
          <button
            onClick={() => setDialogoAberto(true)}
            className="flex items-center gap-1.5 text-sm text-acao transition-opacity hover:opacity-70"
          >
            <Plus size={15} /> Novo canal
          </button>
        </div>

        {canais.length === 0 ? (
          <div className="rounded-xl border border-dashed border-linha px-4 py-10 text-center">
            <p className="text-sm text-tinta-2">Você ainda não tem nenhum canal.</p>
            <button
              onClick={() => setDialogoAberto(true)}
              className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-acao px-3 py-2 text-sm font-medium text-sobre-acao transition-opacity hover:opacity-90"
            >
              <Plus size={15} /> Criar o primeiro canal
            </button>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {canais.map((canal) => {
              const doCanal = conteudos.filter((c) => c.canalId === canal.id);
              const emAberto = doCanal.filter((c) => c.status !== "publicado").length;
              return (
                <Link
                  key={canal.id}
                  href={`/canal/${canal.id}`}
                  className="group rounded-xl border border-linha bg-superficie p-4 transition-colors hover:border-tinta-3"
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className="grid h-9 w-9 place-items-center rounded-lg font-mono text-[11px] font-bold text-white"
                      style={{ background: canal.cor }}
                    >
                      {canal.inicial}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-medium">{canal.nome}</p>
                      <p className="mono-etiqueta">{canal.plataforma}</p>
                    </div>
                    <ArrowRight
                      size={16}
                      className="ml-auto text-tinta-3 transition-transform group-hover:translate-x-0.5"
                    />
                  </div>

                  <div className="mt-4 flex gap-px overflow-hidden rounded">
                    {COLUNAS.map((coluna) => {
                      const n = doCanal.filter((c) => c.status === coluna.id).length;
                      return (
                        <div
                          key={coluna.id}
                          title={`${coluna.nome}: ${n}`}
                          className="h-1.5 flex-1"
                          style={{ background: n ? canal.cor : "var(--color-linha)", opacity: n ? 0.3 + n * 0.2 : 1 }}
                        />
                      );
                    })}
                  </div>
                  <p className="mt-2 font-mono text-[11px] text-tinta-3">
                    {emAberto} em produção · {doCanal.length - emAberto} publicado
                    {doCanal.length - emAberto === 1 ? "" : "s"}
                  </p>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      <section className="mt-10">
        <h2 className="mb-3 font-display text-lg font-bold tracking-tight">Próximos prazos</h2>
        <div className="overflow-hidden rounded-xl border border-linha bg-superficie">
          {proximos.length === 0 && (
            <p className="px-4 py-6 text-sm text-tinta-2">Nenhum conteúdo com prazo marcado.</p>
          )}
          {proximos.map((c) => {
            const canal = canalPorId(c.canalId);
            if (!canal) return null;
            const dias = diasAte(c.publicarEm)!;
            return (
              <button
                key={c.id}
                onClick={() => abrir(c.id)}
                className="flex w-full items-center gap-3 border-b border-linha px-4 py-3 text-left transition-colors last:border-0 hover:bg-papel"
              >
                <span className="h-7 w-1 shrink-0 rounded-full" style={{ background: canal.cor }} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{c.titulo}</span>
                  <span className="mono-etiqueta">
                    {canal.nome} · {COLUNAS.find((x) => x.id === c.status)?.nome}
                  </span>
                </span>
                <span
                  className="shrink-0 font-mono text-[11px] font-bold"
                  style={{
                    color: dias < 0 ? "var(--color-alerta)" : dias <= 3 ? "var(--color-ambar)" : "var(--color-tinta-3)",
                  }}
                >
                  {dias < 0 ? `${-dias} D DE ATRASO` : dias === 0 ? "HOJE" : `EM ${dias} D`}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {dialogoAberto && <DialogoNovoCanal aoFechar={() => setDialogoAberto(false)} />}
    </div>
  );
}
```

- [ ] **Step 3: Sidebar (`Estrutura.tsx`) com canais reais**

Em `prototipo/components/Estrutura.tsx`, troque o topo do arquivo (imports e assinatura) por:

```tsx
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Bell, CalendarRange, LayoutGrid, LogOut, Plus } from "lucide-react";
import { diasAte, useLoja } from "@/lib/loja";
import { sair } from "@/lib/supabase/acoes";
import DialogoNovoCanal from "@/components/DialogoNovoCanal";
import PainelCard from "@/components/PainelCard";
import SeletorTema from "@/components/SeletorTema";

export default function Estrutura({
  children,
  emailUsuario,
}: {
  children: React.ReactNode;
  emailUsuario: string | null;
}) {
  const caminho = usePathname();
  const { canais, canalPorId, conteudos, abrir } = useLoja();
  const [sino, setSino] = useState(false);
  const [dialogoAberto, setDialogoAberto] = useState(false);

  const avisos = conteudos
    .filter((c) => c.status !== "publicado" && c.publicarEm)
    .map((c) => ({ c, d: diasAte(c.publicarEm)! }))
    .filter((a) => a.d <= 7)
    .sort((a, b) => a.d - b.d);
```

Troque o bloco de navegação de canais (a lista de `Link` + botão "Novo canal" logo abaixo de `<p className="mono-etiqueta mt-7 mb-2 px-2.5">Canais</p>`) por:

```tsx
        <p className="mono-etiqueta mt-7 mb-2 px-2.5">Canais</p>
        <nav className="flex flex-col gap-0.5">
          {canais.map((canal) => (
            <Link
              key={canal.id}
              href={`/canal/${canal.id}`}
              className={linkClasse(caminho === `/canal/${canal.id}`)}
            >
              <span
                className="grid h-6 w-6 shrink-0 place-items-center rounded-md font-mono text-[9px] font-bold text-white"
                style={{ background: canal.cor }}
              >
                {canal.inicial}
              </span>
              <span className="truncate">{canal.nome}</span>
            </Link>
          ))}
          <button
            onClick={() => setDialogoAberto(true)}
            className="mt-1 flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-tinta-3 transition-colors hover:bg-papel hover:text-tinta"
          >
            <Plus size={16} /> Novo canal
          </button>
        </nav>
```

No trecho do sino de notificações, troque `canalPorId(c.canalId).cor` e `canalPorId(c.canalId).nome` (dentro do `.map(({ c, d }) => ...)`) por uma versão que trata canal ausente:

```tsx
                        {grupo.itens.map(({ c, d }) => {
                          const canal = canalPorId(c.canalId);
                          if (!canal) return null;
                          return (
                            <button
                              key={c.id}
                              onClick={() => {
                                setSino(false);
                                abrir(c.id);
                              }}
                              className="flex w-full items-start gap-2.5 px-4 py-2.5 text-left transition-colors hover:bg-papel"
                            >
                              <span
                                className="mt-1.5 h-2 w-2 shrink-0 rounded-full"
                                style={{ background: canal.cor }}
                              />
                              <span className="min-w-0">
                                <span className="block truncate text-sm">{c.titulo || "Sem título"}</span>
                                <span className="font-mono text-[11px] text-tinta-3">
                                  {d < 0 ? `${-d} d de atraso` : d === 0 ? "hoje" : `em ${d} d`} · {canal.nome}
                                </span>
                              </span>
                            </button>
                          );
                        })}
```

E, ao final do componente, adicione o diálogo condicional logo antes do `</div>` de fechamento (mesmo nível de `<PainelCard />`):

```tsx
      <PainelCard />
      {dialogoAberto && <DialogoNovoCanal aoFechar={() => setDialogoAberto(false)} />}
    </div>
  );
}
```

- [ ] **Step 4: `Fita.tsx` usa `canalPorId` do contexto**

Em `prototipo/components/Fita.tsx`, troque:

```tsx
import { canalPorId, diasAte, useLoja } from "@/lib/loja";
```

por:

```tsx
import { diasAte, useLoja } from "@/lib/loja";
```

e troque:

```tsx
export default function Fita() {
  const { conteudos, abrir } = useLoja();
```

por:

```tsx
export default function Fita() {
  const { conteudos, abrir, canalPorId } = useLoja();
```

e, no `.map` que renderiza cada conteúdo do dia, troque:

```tsx
                {doDia.map((c) => {
                  const canal = canalPorId(c.canalId);
                  return (
```

por:

```tsx
                {doDia.map((c) => {
                  const canal = canalPorId(c.canalId);
                  if (!canal) return null;
                  return (
```

- [ ] **Step 5: `PainelCard.tsx` usa `canalPorId` do contexto e tipos reais**

Em `prototipo/components/PainelCard.tsx`, troque:

```tsx
import { canalPorId, COLUNAS, diasAte, useLoja } from "@/lib/loja";
```

por:

```tsx
import { COLUNAS, diasAte, useLoja } from "@/lib/loja";
```

troque:

```tsx
export default function PainelCard() {
  const { conteudos, aberto, abrir, atualizar, remover, comentar } = useLoja();
```

por:

```tsx
export default function PainelCard() {
  const { conteudos, aberto, abrir, atualizar, remover, comentar, canalPorId } = useLoja();
```

troque:

```tsx
  if (!conteudo) return null;

  const canal = canalPorId(conteudo.canalId);
```

por:

```tsx
  if (!conteudo) return null;

  const canal = canalPorId(conteudo.canalId);
  if (!canal) return null;
```

e troque o `<select>` de tipo (que iterava `canal.tipos` como strings) por:

```tsx
            <select
              value={conteudo.tipo ?? ""}
              onChange={(e) => salvarComAtraso({ tipo: e.target.value || null })}
              className="w-fit rounded-md border border-linha px-2 py-1 text-sm outline-none focus:border-acao"
            >
              <option value="">Ainda não definido</option>
              {canal.tipos.map((t) => (
                <option key={t.id} value={t.nome}>
                  {t.nome}
                </option>
              ))}
            </select>
```

- [ ] **Step 6: Verificação manual**

```bash
npm run dev
```

1. Abra `http://localhost:3000/` — dashboard mostra estado vazio ("Você ainda não tem nenhum canal") se for a primeira vez.
2. Clique em "Novo canal" (dashboard ou sidebar), preencha nome e escolha "YouTube", envie. Expected: o diálogo fecha e o canal aparece na sidebar e no grid do dashboard, com "Vídeo longo" e "Shorts" prontos (confirme depois na Task 7, tela de configurações, ou direto no Supabase Studio).
3. Repita criando um canal com plataforma "Outro" — deve aparecer sem tipos de conteúdo.

- [ ] **Step 7: Rodar a suíte completa**

```bash
npm test
```

Expected: todos os testes de `tests/schema.smoke.test.ts`, `tests/rls/*.test.ts`, `tests/canais/*.test.ts` e `tests/integracao/*.test.ts` em PASS.

- [ ] **Step 8: Commit**

```bash
git add prototipo/components/DialogoNovoCanal.tsx prototipo/app/page.tsx prototipo/components/Estrutura.tsx prototipo/components/Fita.tsx prototipo/components/PainelCard.tsx
git commit -m "feat: dashboard e sidebar com canais reais, diálogo de criação"
```

---

## Task 6: Kanban usa canal real e trata acesso negado

**Files:**
- Modify: `prototipo/app/canal/[id]/page.tsx`

**Interfaces:**
- Consumes: `useLoja()` com `canalPorId` (Task 4).
- Produces: nenhuma nova interface.

- [ ] **Step 1: Trocar a origem do canal e tratar acesso negado**

Em `prototipo/app/canal/[id]/page.tsx`, troque o import:

```tsx
import { COLUNAS, canalPorId, diasAte, useLoja, type Conteudo, type Status } from "@/lib/loja";
```

por:

```tsx
import Link from "next/link";
import { COLUNAS, diasAte, useLoja, type Conteudo, type Status } from "@/lib/loja";
```

troque o início do componente `Kanban`:

```tsx
export default function Kanban() {
  const { id } = useParams<{ id: string }>();
  const canal = canalPorId(id);
  const { conteudos, mover, criar, abrir } = useLoja();
  const [arrastando, setArrastando] = useState<string | null>(null);
```

por:

```tsx
export default function Kanban() {
  const { id } = useParams<{ id: string }>();
  const { canalPorId, conteudos, mover, criar, abrir } = useLoja();
  const canal = canalPorId(id);
  const [arrastando, setArrastando] = useState<string | null>(null);

  if (!canal) {
    return (
      <div className="mx-auto max-w-md px-5 py-20 text-center">
        <p className="text-tinta-2">Você não tem acesso a este canal.</p>
      </div>
    );
  }
```

Como `canal` agora é garantido não-nulo a partir desse ponto, o restante do corpo da função continua igual — exceto o header, onde o bloco de membros e o botão de configurações trocam para:

```tsx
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
```

(remove o `<div className="hidden items-center -space-x-1.5 sm:flex">...</div>` dos avatares de membros — não há dados reais de `channel_members` ainda; isso volta na Fase 5, junto com convites)

e a linha de plataforma/tipos no header:

```tsx
          <p className="mono-etiqueta mt-1">
            {canal.plataforma} · {canal.tipos.map((t) => t.nome).join(" · ")}
          </p>
```

- [ ] **Step 2: Verificação manual**

```bash
npm run dev
```

1. Abra `/canal/<id-de-um-canal-seu>` — quadro carrega normalmente, com o nome dos tipos de conteúdo reais no cabeçalho.
2. Abra `/canal/00000000-0000-0000-0000-000000000000` (id inexistente) — Expected: mensagem "Você não tem acesso a este canal", sem erro nem tela em branco.
3. Clique no ícone de engrenagem — Expected: navega para `/canal/<id>/configuracoes` (404 esperado até a Task 7).

- [ ] **Step 3: Commit**

```bash
git add prototipo/app/canal/[id]/page.tsx
git commit -m "feat: kanban usa canal real e trata acesso negado"
```

---

## Task 7: Página de configurações do canal

**Files:**
- Create: `prototipo/app/canal/[id]/configuracoes/page.tsx`

**Interfaces:**
- Consumes: `useLoja()` com `canalPorId`/`usuarioId` (Task 4); `atualizarCanalAction`, `excluirCanalAction` (Task 3); `criarTipoAction`, `atualizarTipoAction`, `excluirTipoAction` (Task 3).
- Produces: nenhuma nova interface.

- [ ] **Step 1: Criar a página**

Crie `prototipo/app/canal/[id]/configuracoes/page.tsx`:

```tsx
"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowDown, ArrowLeft, ArrowUp, Plus, Trash2 } from "lucide-react";
import { useLoja } from "@/lib/loja";
import { atualizarCanalAction, excluirCanalAction } from "@/lib/canais/acoes";
import { atualizarTipoAction, criarTipoAction, excluirTipoAction } from "@/lib/tipos-conteudo/acoes";

const PLATAFORMAS = ["YouTube", "TikTok", "Instagram", "Podcast", "Outro"];

export default function ConfiguracoesCanal() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { canalPorId, usuarioId } = useLoja();
  const canal = canalPorId(id);

  const [nome, setNome] = useState(canal?.nome ?? "");
  const [plataforma, setPlataforma] = useState(canal?.plataforma ?? PLATAFORMAS[0]);
  const [novoTipo, setNovoTipo] = useState("");
  const [confirmacaoExclusao, setConfirmacaoExclusao] = useState("");
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);

  if (!canal) {
    return (
      <div className="mx-auto max-w-2xl px-5 py-16 text-center">
        <p className="text-tinta-2">Você não tem acesso a este canal.</p>
      </div>
    );
  }

  if (canal.ownerId !== usuarioId) {
    return (
      <div className="mx-auto max-w-2xl px-5 py-16 text-center">
        <p className="text-tinta-2">Só o dono do canal pode ver as configurações.</p>
      </div>
    );
  }

  async function salvarDados(evento: React.FormEvent) {
    evento.preventDefault();
    setSalvando(true);
    setErro("");
    const resultado = await atualizarCanalAction(canal!.id, { nome, plataforma });
    setSalvando(false);
    if (!resultado.ok) setErro(resultado.erro);
  }

  async function adicionarTipo(evento: React.FormEvent) {
    evento.preventDefault();
    if (!novoTipo.trim()) return;
    const proximaOrdem = canal!.tipos.length === 0 ? 0 : Math.max(...canal!.tipos.map((t) => t.ordem)) + 1;
    await criarTipoAction(canal!.id, novoTipo.trim(), proximaOrdem);
    setNovoTipo("");
  }

  async function moverTipo(indice: number, direcao: -1 | 1) {
    const tipos = [...canal!.tipos].sort((a, b) => a.ordem - b.ordem);
    const vizinho = tipos[indice + direcao];
    if (!vizinho) return;
    const atual = tipos[indice];
    await Promise.all([
      atualizarTipoAction(atual.id, { ordem: vizinho.ordem }),
      atualizarTipoAction(vizinho.id, { ordem: atual.ordem }),
    ]);
  }

  async function excluirCanal() {
    if (confirmacaoExclusao !== canal!.nome) return;
    const resultado = await excluirCanalAction(canal!.id);
    if (resultado.ok) {
      router.push("/");
    } else {
      setErro(resultado.erro);
    }
  }

  const tiposOrdenados = [...canal.tipos].sort((a, b) => a.ordem - b.ordem);

  return (
    <div className="mx-auto max-w-2xl px-5 py-8 md:px-8">
      <Link
        href={`/canal/${canal.id}`}
        className="mb-5 flex items-center gap-1.5 text-sm text-tinta-2 transition-colors hover:text-tinta"
      >
        <ArrowLeft size={15} /> Voltar para o quadro
      </Link>

      <h1 className="font-display text-2xl font-extrabold tracking-tight">Configurações do canal</h1>

      <section className="mt-6 rounded-xl border border-linha bg-superficie p-5">
        <h2 className="mono-etiqueta mb-3">Dados do canal</h2>
        <form onSubmit={salvarDados} className="flex flex-col gap-3">
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="mono-etiqueta">Nome</span>
            <input
              required
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              className="rounded-lg border border-linha bg-papel px-3 py-2 text-sm outline-none focus-visible:border-acao"
            />
          </label>
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="mono-etiqueta">Plataforma</span>
            <select
              value={plataforma}
              onChange={(e) => setPlataforma(e.target.value)}
              className="w-fit rounded-lg border border-linha bg-papel px-3 py-2 text-sm outline-none focus-visible:border-acao"
            >
              {PLATAFORMAS.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
          {erro && <p className="text-sm text-alerta">{erro}</p>}
          <button
            type="submit"
            disabled={salvando}
            className="mt-1 w-fit rounded-lg bg-acao px-3 py-2 text-sm font-medium text-sobre-acao transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            {salvando ? "Salvando..." : "Salvar"}
          </button>
        </form>
      </section>

      <section className="mt-5 rounded-xl border border-linha bg-superficie p-5">
        <h2 className="mono-etiqueta mb-3">Tipos de conteúdo</h2>
        <div className="flex flex-col gap-1.5">
          {tiposOrdenados.map((tipo, indice) => (
            <div key={tipo.id} className="flex items-center gap-2 rounded-lg border border-linha px-3 py-2 text-sm">
              <span className="flex-1">{tipo.nome}</span>
              <button
                onClick={() => moverTipo(indice, -1)}
                disabled={indice === 0}
                aria-label={`Mover ${tipo.nome} para cima`}
                className="grid h-6 w-6 place-items-center rounded text-tinta-3 transition-colors hover:bg-papel hover:text-tinta disabled:opacity-30"
              >
                <ArrowUp size={13} />
              </button>
              <button
                onClick={() => moverTipo(indice, 1)}
                disabled={indice === tiposOrdenados.length - 1}
                aria-label={`Mover ${tipo.nome} para baixo`}
                className="grid h-6 w-6 place-items-center rounded text-tinta-3 transition-colors hover:bg-papel hover:text-tinta disabled:opacity-30"
              >
                <ArrowDown size={13} />
              </button>
              <button
                onClick={() => excluirTipoAction(tipo.id)}
                aria-label={`Excluir ${tipo.nome}`}
                className="grid h-6 w-6 place-items-center rounded text-tinta-3 transition-colors hover:bg-papel hover:text-alerta"
              >
                <Trash2 size={13} />
              </button>
            </div>
          ))}
        </div>
        <form onSubmit={adicionarTipo} className="mt-3 flex gap-2">
          <input
            value={novoTipo}
            onChange={(e) => setNovoTipo(e.target.value)}
            placeholder="Novo tipo de conteúdo"
            className="flex-1 rounded-lg border border-linha bg-papel px-3 py-2 text-sm outline-none focus-visible:border-acao"
          />
          <button className="flex items-center gap-1.5 rounded-lg border border-linha px-3 py-2 text-sm text-tinta-2 transition-colors hover:text-tinta">
            <Plus size={15} /> Adicionar
          </button>
        </form>
      </section>

      <section className="mt-5 rounded-xl border border-linha bg-superficie p-5">
        <h2 className="mono-etiqueta mb-3 text-alerta">Excluir canal</h2>
        <p className="text-sm text-tinta-2">
          Esta ação não pode ser desfeita. Todos os conteúdos do canal serão perdidos. Digite{" "}
          <strong className="text-tinta">{canal.nome}</strong> para confirmar.
        </p>
        <div className="mt-3 flex gap-2">
          <input
            value={confirmacaoExclusao}
            onChange={(e) => setConfirmacaoExclusao(e.target.value)}
            className="flex-1 rounded-lg border border-linha bg-papel px-3 py-2 text-sm outline-none focus-visible:border-acao"
          />
          <button
            onClick={excluirCanal}
            disabled={confirmacaoExclusao !== canal.nome}
            className="rounded-lg bg-alerta px-3 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-40"
          >
            Excluir canal
          </button>
        </div>
      </section>
    </div>
  );
}
```

- [ ] **Step 2: Verificação manual ponta a ponta**

```bash
npm run dev
```

1. No dashboard, crie um canal "YouTube" e entre em `/canal/<id>/configuracoes`.
2. Renomeie o canal e mude a plataforma — salve, volte ao quadro (`Voltar para o quadro`) e confirme que o nome mudou na sidebar e no header do kanban.
3. Adicione um tipo de conteúdo novo, mova-o para cima/baixo com as setas, exclua um tipo — confirme que a lista reflete cada ação (a página revalida via Server Action).
4. Tente digitar um nome errado no campo de confirmação de exclusão — botão "Excluir canal" continua desabilitado.
5. Digite o nome exato do canal e exclua — Expected: volta para `/` e o canal não aparece mais em lugar nenhum.
6. Crie um segundo usuário de teste (outro e-mail), aceite fazer parte de um canal apenas manualmente via Supabase Studio (ou pule esta parte se não for prático) e confirme que, como membro não-dono, `/canal/<id>/configuracoes` mostra "Só o dono do canal pode ver as configurações."

- [ ] **Step 3: Rodar a suíte completa uma última vez**

```bash
npm test
```

Expected: todos os testes em PASS (`schema.smoke`, `rls/*`, `canais/*`, `integracao/*`).

- [ ] **Step 4: Commit**

```bash
git add "prototipo/app/canal/[id]/configuracoes/page.tsx"
git commit -m "feat: página de configurações do canal (dados, tipos de conteúdo, exclusão)"
```

---

## Self-Review

**Cobertura da spec (Fase 2 = seção 9, item 2 — "CRUD de canais e tipos de conteúdo, dashboard"):**
- CRUD de canais (criar, renomear, mudar plataforma, excluir) → Tasks 2, 3, 5, 7.
- Presets de tipos de conteúdo por plataforma na criação (seção 3) → Task 1, 2.
- CRUD de tipos de conteúdo → Tasks 2, 3, 7.
- Dashboard com grid de canais, botão de criar canal, estado vazio (seção 6, `/`) → Task 5.
- Sidebar com lista de canais reais e "novo canal" (seção 6, layout autenticado) → Task 5.
- `/canal/[id]/configuracoes`: nome/plataforma, CRUD de tipos, exclusão com confirmação por nome (seção 6) → Task 7. Membros/convites explicitamente adiados para a Fase 5, conforme a spec já prevê.
- Acesso negado com mensagem explícita, não tela vazia (seção 7) → Tasks 6, 7.
- `contents` seguem mockados/efêmeros — Fase 3, fora de escopo aqui.

**Fora de escopo desta fase, de propósito:** CRUD real de `contents`, drag-and-drop persistido, editor de roteiro real, anexos reais, comentários reais, membros/convites, upload de ícone de canal, calendário e sino ligados a dados reais — tudo isso é Fases 3–6.
