# Fase 5 — Comentários e Convite de Equipe por Link — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Comentários reais e persistidos no painel do card (a última peça do card que ainda era mock), e o fluxo completo de convite de equipe por link: gerar/exibir/revogar o link nas configurações do canal, aceitar o convite (autenticado ou não), e gerenciar a lista de membros.

**Architecture:** Comentários seguem o padrão de escrita interativa pelo cliente já estabelecido nas Fases 3-4 (`criarClienteNavegador()`, sem Server Action — a spec lista "comentar" explicitamente ao lado de "arrastar card" e "autosave" como escrita interativa). Convites e remoção de membro são o oposto: operações sensíveis e pouco frequentes, então seguem o padrão de Server Actions da Fase 2 (`criarClienteServidor()` + `revalidatePath`). A função `aceitar_convite` (RPC `SECURITY DEFINER`, já criada e testada na Fase 1) é reaproveitada sem alteração — só ganha um segundo chamador, a página `/convite/[token]`. O `middleware.ts` (Fase 1) ganha uma responsabilidade nova: quando alguém não autenticado acessa `/convite/[token]`, é o middleware que grava o cookie `bastidor:convite` antes de redirecionar para `/login` — não a página, porque Server Components não conseguem gravar cookies fora de Server Actions/Route Handlers/middleware, e essa é a única forma limpa de manter o fluxo automático que a spec pede (seção 6: "Se não estiver logado, guarda o token em cookie e manda ao login").

**Tech Stack:** Next.js 16 + TypeScript + React 19, Supabase (Postgres/RLS/RPC já prontos desde a Fase 1), `@supabase/supabase-js`, `@supabase/ssr`, Vitest.

**Spec:** `docs/superpowers/specs/2026-08-18-gestao-conteudo-design.md`

## Global Constraints

- Interface 100% em pt-BR.
- Sem shadcn/ui — seguir os tokens de `app/globals.css` e os padrões visuais já estabelecidos (`PainelCard.tsx`, `DialogoNovoCanal.tsx`, a página de configurações da Fase 2).
- Comentários: escrita interativa pelo cliente (sem Server Action), com atualização otimista e reversão + toast em falha — mesmo padrão de `lib/quadro.tsx` desde a Fase 3.
- Convite: link reutilizável por canal (um ativo por vez), validade de 7 dias, revogável — já implementado no banco (`invites`, `aceitar_convite`) desde a Fase 1; esta fase só constrói a UI e o CRUD de aplicação em cima disso.
- Sem novas migrations: schema, RLS e a função `aceitar_convite` já existem desde a Fase 1.
- Só o dono do canal gera, revoga convites e remove membros (RLS de `invites` e `channel_members` já impõe isso desde a Fase 1 — a UI só precisa não mostrar essas ações para quem não é dono, para não convidar o usuário a tentar uma ação que a RLS vai rejeitar silenciosamente).
- O dono nunca pode remover a própria associação de `channel_members` pela UI (deixaria o canal num estado sem dono-como-membro) — isso é uma checagem do lado do cliente/aplicação, não do RLS.

---

## Task 1: Camada de dados de comentários

**Files:**
- Create: `prototipo/lib/comentarios/tipos.ts`
- Create: `prototipo/lib/comentarios/consultas.ts`
- Create: `prototipo/lib/comentarios/operacoes.ts`
- Test: `prototipo/tests/integracao/comentarios.test.ts`

**Interfaces:**
- Consumes: `tests/rls/helpers.ts`; `lib/canais/operacoes.ts` `criarCanal`; `lib/conteudos/operacoes.ts` `criarConteudo`.
- Produces: tipo `Comentario` (`{ id, contentId, autorId, autorNome, texto, criadoEm }`); `listarComentarios(supabase, contentId)`; `criarComentario(supabase, { contentId, texto })`. Usadas pela Task 2.

- [ ] **Step 1: Definir o tipo**

Crie `prototipo/lib/comentarios/tipos.ts`:

```ts
export type Comentario = {
  id: string;
  contentId: string;
  autorId: string;
  autorNome: string;
  texto: string;
  criadoEm: string;
};
```

- [ ] **Step 2: Escrever o teste de integração (vai falhar)**

Crie `prototipo/tests/integracao/comentarios.test.ts`:

```ts
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, criarUsuarioDeTeste, limparUsuario, type UsuarioDeTeste } from "../rls/helpers";
import { criarCanal } from "@/lib/canais/operacoes";
import { criarConteudo } from "@/lib/conteudos/operacoes";
import { criarComentario } from "@/lib/comentarios/operacoes";
import { listarComentarios } from "@/lib/comentarios/consultas";

describe("operações de comentários", () => {
  let membro: UsuarioDeTeste;
  let outro: UsuarioDeTeste;
  let canalId: string;
  let contentId: string;

  beforeAll(async () => {
    const sufixo = Date.now();
    membro = await criarUsuarioDeTeste(`membro-${sufixo}@teste.com`);
    outro = await criarUsuarioDeTeste(`outro-${sufixo}@teste.com`);
    canalId = await criarCanal(membro.cliente, { nome: "Canal com comentários", plataforma: "Outro" });
    contentId = await criarConteudo(membro.cliente, { canalId, status: "ideia", posicao: 0 });
  });

  afterAll(async () => {
    await admin.from("channels").delete().eq("id", canalId);
    await limparUsuario(membro.id);
    await limparUsuario(outro.id);
  });

  it("criarComentario insere um comentário atribuído ao autor da sessão", async () => {
    const id = await criarComentario(membro.cliente, { contentId, texto: "Primeiro comentário" });

    const { data } = await admin.from("comments").select("*").eq("id", id).single();
    expect(data?.texto).toBe("Primeiro comentário");
    expect(data?.autor_id).toBe(membro.id);
    expect(data?.content_id).toBe(contentId);
  });

  it("estranho ao canal não consegue comentar", async () => {
    await expect(
      criarComentario(outro.cliente, { contentId, texto: "Invasão" }),
    ).rejects.toThrow();
  });

  it("listarComentarios devolve os comentários com o nome do autor, em ordem cronológica", async () => {
    await criarComentario(membro.cliente, { contentId, texto: "Segundo comentário" });

    const comentarios = await listarComentarios(membro.cliente, contentId);
    expect(comentarios.length).toBeGreaterThanOrEqual(2);
    expect(comentarios[0].texto).toBe("Primeiro comentário");
    expect(comentarios.every((c) => typeof c.autorNome === "string" && c.autorNome.length > 0)).toBe(true);
    expect(comentarios.every((c) => c.contentId === contentId)).toBe(true);
  });

  it("estranho ao canal não consegue listar os comentários", async () => {
    const comentarios = await listarComentarios(outro.cliente, contentId);
    expect(comentarios).toHaveLength(0);
  });
});
```

- [ ] **Step 3: Rodar e confirmar falha**

```bash
cd "/c/Users/Usuario/Documents/Gerenciador de Conteudo/.worktrees/fase5-comentarios-convites/prototipo"
npm test -- tests/integracao/comentarios.test.ts
```

Expected: FAIL — `@/lib/comentarios/operacoes` e `@/lib/comentarios/consultas` não existem.

- [ ] **Step 4: Implementar**

Crie `prototipo/lib/comentarios/operacoes.ts`:

```ts
import type { SupabaseClient } from "@supabase/supabase-js";

export async function criarComentario(
  supabase: SupabaseClient,
  dados: { contentId: string; texto: string },
): Promise<string> {
  const { data: sessao } = await supabase.auth.getUser();
  if (!sessao.user) throw new Error("não autenticado");

  const { data, error } = await supabase
    .from("comments")
    .insert({ content_id: dados.contentId, texto: dados.texto, autor_id: sessao.user.id })
    .select()
    .single();
  if (error) throw error;
  return data.id as string;
}
```

Crie `prototipo/lib/comentarios/consultas.ts`:

```ts
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Comentario } from "./tipos";

export async function listarComentarios(supabase: SupabaseClient, contentId: string): Promise<Comentario[]> {
  const { data, error } = await supabase
    .from("comments")
    .select("id, content_id, autor_id, texto, created_at, profiles(nome)")
    .eq("content_id", contentId)
    .order("created_at", { ascending: true });
  if (error) throw error;

  return (data ?? []).map((c) => ({
    id: c.id,
    contentId: c.content_id,
    autorId: c.autor_id,
    autorNome: (c.profiles as { nome: string | null } | null)?.nome ?? "Alguém",
    texto: c.texto,
    criadoEm: c.created_at,
  }));
}
```

`comments.autor_id` referencia `profiles(id)` desde a Fase 1, então o `select` com `profiles(nome)` funciona como um embed de relacionamento do PostgREST — sem precisar de uma segunda consulta separada (diferente do padrão usado para `content_types` em `lib/canais/consultas.ts`, que precisou de duas consultas porque `content_types` não é uma FK direta de uma única linha).

- [ ] **Step 5: Rodar de novo e confirmar sucesso**

```bash
npm test -- tests/integracao/comentarios.test.ts
```

Expected: PASS em todos os casos.

- [ ] **Step 6: Commit**

```bash
git add prototipo/lib/comentarios/tipos.ts prototipo/lib/comentarios/consultas.ts prototipo/lib/comentarios/operacoes.ts prototipo/tests/integracao/comentarios.test.ts
git commit -m "feat: camada de dados de comentários"
```

---

## Task 2: `QuadroCanal` ganha comentários reais

**Files:**
- Modify: `prototipo/lib/quadro.tsx`
- Modify: `prototipo/components/PainelCard.tsx`

**Interfaces:**
- Consumes: `listarComentarios`, `criarComentario` (Task 1).
- Produces: `useQuadro()` troca `comentariosPorConteudo`/`comentar` (hoje efêmeros) por uma versão real, com um `carregarComentarios(id)` análogo ao `carregarAnexos(id)` da Fase 4.

- [ ] **Step 1: Estender `lib/quadro.tsx`**

Troque o tipo local `Comentario` (hoje `{ id, autor, inicial, texto, quando }`) por um re-export do tipo real, e ajuste os imports:

```tsx
export type { Comentario } from "@/lib/comentarios/tipos";
```

(remova a definição antiga `export type Comentario = { id: string; autor: string; inicial: string; texto: string; quando: string };`)

Adicione os imports:

```tsx
import { listarComentarios } from "@/lib/comentarios/consultas";
import { criarComentario } from "@/lib/comentarios/operacoes";
import type { Comentario } from "@/lib/comentarios/tipos";
```

Troque `comentariosEfemeros`/`setComentariosEfemeros` por um cache no mesmo formato dos anexos:

```tsx
  const [comentariosPorId, setComentariosPorId] = useState<Record<string, Comentario[]>>({});
  const [carregandoComentarios, setCarregandoComentarios] = useState<Record<string, boolean>>({});
```

Adicione, junto de `recarregarAnexos` (mesmo lugar, fora do `useMemo`, pelo mesmo motivo — sempre busca do banco, sem guarda de cache):

```tsx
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
```

No objeto `valor` do `useMemo`, troque:

```tsx
      comentariosPorConteudo: (id) => comentariosEfemeros[id] ?? [],

      comentar: (id, texto) =>
        setComentariosEfemeros((atual) => ({
          ...atual,
          [id]: [
            ...(atual[id] ?? []),
            { id: `k${Date.now()}`, autor: "Você", inicial: "VC", texto, quando: "agora" },
          ],
        })),
```

por:

```tsx
      comentariosPorConteudo: (id) => comentariosPorId[id] ?? [],

      carregarComentarios: async (id) => {
        if (comentariosPorId[id] || carregandoComentarios[id]) return;
        await recarregarComentarios(id);
      },

      comentar: async (id, texto) => {
        try {
          await criarComentario(supabase, { contentId: id, texto });
          await recarregarComentarios(id);
        } catch {
          mostrar("Não foi possível publicar o comentário. Tente novamente.");
        }
      },
```

Atualize o tipo `Ctx`, trocando:

```tsx
  comentariosPorConteudo: (id: string) => Comentario[];
  comentar: (id: string, texto: string) => void;
```

por:

```tsx
  comentariosPorConteudo: (id: string) => Comentario[];
  carregarComentarios: (id: string) => Promise<void>;
  comentar: (id: string, texto: string) => Promise<void>;
```

Por fim, troque `comentariosEfemeros` por `comentariosPorId, carregandoComentarios` no array de dependências do `useMemo` (junto às demais dependências já existentes de anexos, no mesmo lugar).

- [ ] **Step 2: `PainelCard.tsx` carrega comentários ao abrir e usa o formato real**

Adicione `carregarComentarios` à desestruturação de `useQuadro()` (junto de `carregarAnexos`), e adicione um `useEffect` ao lado do que já carrega anexos:

```tsx
  useEffect(() => {
    if (aberto) carregarComentarios(aberto);
  }, [aberto, carregarComentarios]);
```

Troque o formulário de novo comentário (que hoje chama `comentar(conteudo.id, novoComentario.trim())` de forma síncrona) para lidar com a nova assinatura assíncrona — `async`/`await` no handler:

```tsx
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!novoComentario.trim() || !conteudo) return;
                  const texto = novoComentario.trim();
                  setNovoComentario("");
                  await comentar(conteudo.id, texto);
                }}
                className="flex gap-2"
              >
```

Troque o `.map` que renderiza cada comentário — o shape mudou de `{ autor, inicial, quando }` (mock) para `{ autorNome, criadoEm }` (real). Calcule a inicial e o "quando" relativo direto no JSX, sem precisar de novos arquivos:

```tsx
              {comentarios.map((k) => (
                <div key={k.id} className="flex gap-2.5">
                  <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-papel font-mono text-[9px] font-bold text-tinta-2">
                    {k.autorNome.slice(0, 2).toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <p className="text-[13px]">
                      <span className="font-semibold">{k.autorNome}</span>{" "}
                      <span className="font-mono text-[11px] text-tinta-3">{formatarQuando(k.criadoEm)}</span>
                    </p>
                    <p className="text-sm text-tinta-2">{k.texto}</p>
                  </div>
                </div>
              ))}
```

Adicione a função `formatarQuando` fora do componente, no topo do arquivo (mesmo lugar de `hostnameSeguro`):

```tsx
function formatarQuando(iso: string): string {
  const minutos = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (minutos < 1) return "agora";
  if (minutos < 60) return `há ${minutos} min`;
  const horas = Math.round(minutos / 60);
  if (horas < 24) return `há ${horas} h`;
  const dias = Math.round(horas / 24);
  return `há ${dias} d`;
}
```

- [ ] **Step 3: Verificação de tipos e testes**

```bash
npx tsc --noEmit
npm test
```

Expected: `tsc` limpo. Suíte completa em PASS (nenhuma regressão; os 5 testes novos de `comentarios.test.ts` já passam desde a Task 1).

- [ ] **Step 4: Verificação manual**

```bash
npm run dev
```

1. Abra um card, escreva um comentário, envie — confirme que aparece na lista com seu nome/inicial e "agora".
2. Recarregue a página, abra o mesmo card — confirme que o comentário persistiu.
3. Feche e reabra o card — confirme que os comentários recarregam (não ficam vazios de novo).

- [ ] **Step 5: Commit**

```bash
git add prototipo/lib/quadro.tsx prototipo/components/PainelCard.tsx
git commit -m "feat: comentários reais e persistidos no painel do card"
```

---

## Task 3: Camada de dados de convites

**Files:**
- Create: `prototipo/lib/convites/tipos.ts`
- Create: `prototipo/lib/convites/consultas.ts`
- Create: `prototipo/lib/convites/operacoes.ts`
- Test: `prototipo/tests/integracao/convites-crud.test.ts`

**Interfaces:**
- Consumes: `tests/rls/helpers.ts`; `lib/canais/operacoes.ts` `criarCanal`.
- Produces: tipo `Convite` (`{ id, canalId, token, expiraEm, revogadoEm }`); `buscarConviteAtivo(supabase, canalId)`; `gerarConvite(supabase, canalId)`; `revogarConvite(supabase, id)`. Usadas pela Task 6.

- [ ] **Step 1: Definir o tipo**

Crie `prototipo/lib/convites/tipos.ts`:

```ts
export type Convite = {
  id: string;
  canalId: string;
  token: string;
  expiraEm: string;
  revogadoEm: string | null;
};
```

- [ ] **Step 2: Escrever o teste (vai falhar)**

Crie `prototipo/tests/integracao/convites-crud.test.ts`:

```ts
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, criarUsuarioDeTeste, limparUsuario, type UsuarioDeTeste } from "../rls/helpers";
import { criarCanal } from "@/lib/canais/operacoes";
import { gerarConvite, revogarConvite } from "@/lib/convites/operacoes";
import { buscarConviteAtivo } from "@/lib/convites/consultas";

describe("operações de convites", () => {
  let dono: UsuarioDeTeste;
  let outro: UsuarioDeTeste;
  let canalId: string;

  beforeAll(async () => {
    const sufixo = Date.now();
    dono = await criarUsuarioDeTeste(`dono-${sufixo}@teste.com`);
    outro = await criarUsuarioDeTeste(`outro-${sufixo}@teste.com`);
    canalId = await criarCanal(dono.cliente, { nome: "Canal com convite", plataforma: "Outro" });
  });

  afterAll(async () => {
    await admin.from("channels").delete().eq("id", canalId);
    await limparUsuario(dono.id);
    await limparUsuario(outro.id);
  });

  it("buscarConviteAtivo devolve null quando não há nenhum convite", async () => {
    const convite = await buscarConviteAtivo(dono.cliente, canalId);
    expect(convite).toBeNull();
  });

  it("gerarConvite cria um convite válido por 7 dias", async () => {
    const id = await gerarConvite(dono.cliente, canalId);

    const { data } = await admin.from("invites").select("*").eq("id", id).single();
    expect(data?.channel_id).toBe(canalId);
    expect(data?.criado_por).toBe(dono.id);
    expect(data?.revogado_em).toBeNull();

    const diasAteExpirar = (new Date(data!.expira_em).getTime() - Date.now()) / 86400000;
    expect(diasAteExpirar).toBeGreaterThan(6.9);
    expect(diasAteExpirar).toBeLessThan(7.1);
  });

  it("buscarConviteAtivo devolve o convite recém-criado", async () => {
    const convite = await buscarConviteAtivo(dono.cliente, canalId);
    expect(convite?.canalId).toBe(canalId);
    expect(convite?.revogadoEm).toBeNull();
  });

  it("revogarConvite marca revogado_em e buscarConviteAtivo para de devolvê-lo", async () => {
    const convite = await buscarConviteAtivo(dono.cliente, canalId);
    await revogarConvite(dono.cliente, convite!.id);

    const { data } = await admin.from("invites").select("revogado_em").eq("id", convite!.id).single();
    expect(data?.revogado_em).not.toBeNull();

    const ativoDepois = await buscarConviteAtivo(dono.cliente, canalId);
    expect(ativoDepois).toBeNull();
  });

  it("quem não é dono não consegue gerar nem revogar convite", async () => {
    await expect(gerarConvite(outro.cliente, canalId)).rejects.toThrow();

    const id = await gerarConvite(dono.cliente, canalId);
    await expect(revogarConvite(outro.cliente, id)).rejects.toThrow();
  });
});
```

- [ ] **Step 3: Rodar e confirmar falha**

```bash
npm test -- tests/integracao/convites-crud.test.ts
```

Expected: FAIL — `@/lib/convites/operacoes` e `@/lib/convites/consultas` não existem.

- [ ] **Step 4: Implementar**

Crie `prototipo/lib/convites/operacoes.ts`:

```ts
import type { SupabaseClient } from "@supabase/supabase-js";

const SETE_DIAS_EM_MS = 7 * 24 * 60 * 60 * 1000;

export async function gerarConvite(supabase: SupabaseClient, canalId: string): Promise<string> {
  const { data: sessao } = await supabase.auth.getUser();
  if (!sessao.user) throw new Error("não autenticado");

  const { data, error } = await supabase
    .from("invites")
    .insert({
      channel_id: canalId,
      token: crypto.randomUUID(),
      criado_por: sessao.user.id,
      expira_em: new Date(Date.now() + SETE_DIAS_EM_MS).toISOString(),
    })
    .select()
    .single();
  if (error) throw error;
  return data.id as string;
}

export async function revogarConvite(supabase: SupabaseClient, id: string) {
  const { error, count } = await supabase
    .from("invites")
    .update({ revogado_em: new Date().toISOString() }, { count: "exact" })
    .eq("id", id);
  if (error) throw error;
  if (!count) throw new Error("convite não encontrado ou sem permissão para revogar");
}
```

Crie `prototipo/lib/convites/consultas.ts`:

```ts
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Convite } from "./tipos";

export async function buscarConviteAtivo(supabase: SupabaseClient, canalId: string): Promise<Convite | null> {
  const { data, error } = await supabase
    .from("invites")
    .select("id, channel_id, token, expira_em, revogado_em")
    .eq("channel_id", canalId)
    .is("revogado_em", null)
    .gt("expira_em", new Date().toISOString())
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;

  return {
    id: data.id,
    canalId: data.channel_id,
    token: data.token,
    expiraEm: data.expira_em,
    revogadoEm: data.revogado_em,
  };
}
```

- [ ] **Step 5: Rodar de novo e confirmar sucesso**

```bash
npm test -- tests/integracao/convites-crud.test.ts
```

Expected: PASS em todos os casos.

- [ ] **Step 6: Commit**

```bash
git add prototipo/lib/convites/tipos.ts prototipo/lib/convites/consultas.ts prototipo/lib/convites/operacoes.ts prototipo/tests/integracao/convites-crud.test.ts
git commit -m "feat: camada de dados de convites"
```

---

## Task 4: Camada de dados de membros

**Files:**
- Create: `prototipo/lib/membros/tipos.ts`
- Create: `prototipo/lib/membros/consultas.ts`
- Create: `prototipo/lib/membros/operacoes.ts`
- Test: `prototipo/tests/integracao/membros.test.ts`

**Interfaces:**
- Consumes: `tests/rls/helpers.ts`; `lib/canais/operacoes.ts` `criarCanal`.
- Produces: tipo `Membro` (`{ userId, nome, papel }`); `listarMembros(supabase, canalId)`; `removerMembro(supabase, canalId, userId)`. Usadas pela Task 6.

- [ ] **Step 1: Definir o tipo**

Crie `prototipo/lib/membros/tipos.ts`:

```ts
export type Membro = {
  userId: string;
  nome: string;
  papel: "owner" | "member";
};
```

- [ ] **Step 2: Escrever o teste (vai falhar)**

Crie `prototipo/tests/integracao/membros.test.ts`:

```ts
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, criarUsuarioDeTeste, limparUsuario, type UsuarioDeTeste } from "../rls/helpers";
import { criarCanal } from "@/lib/canais/operacoes";
import { listarMembros } from "@/lib/membros/consultas";
import { removerMembro } from "@/lib/membros/operacoes";

describe("operações de membros", () => {
  let dono: UsuarioDeTeste;
  let membro: UsuarioDeTeste;
  let estranho: UsuarioDeTeste;
  let canalId: string;

  beforeAll(async () => {
    const sufixo = Date.now();
    dono = await criarUsuarioDeTeste(`dono-${sufixo}@teste.com`);
    membro = await criarUsuarioDeTeste(`membro-${sufixo}@teste.com`);
    estranho = await criarUsuarioDeTeste(`estranho-${sufixo}@teste.com`);
    canalId = await criarCanal(dono.cliente, { nome: "Canal com membros", plataforma: "Outro" });
    await admin.from("channel_members").insert({ channel_id: canalId, user_id: membro.id, papel: "member" });
  });

  afterAll(async () => {
    await admin.from("channels").delete().eq("id", canalId);
    await limparUsuario(dono.id);
    await limparUsuario(membro.id);
    await limparUsuario(estranho.id);
  });

  it("listarMembros devolve dono e membro com nome e papel", async () => {
    const membros = await listarMembros(dono.cliente, canalId);
    expect(membros).toHaveLength(2);
    const papeis = membros.map((m) => m.papel).sort();
    expect(papeis).toEqual(["member", "owner"]);
    expect(membros.every((m) => typeof m.nome === "string" && m.nome.length > 0)).toBe(true);
  });

  it("estranho ao canal não vê a lista de membros", async () => {
    const membros = await listarMembros(estranho.cliente, canalId);
    expect(membros).toHaveLength(0);
  });

  it("dono consegue remover um membro", async () => {
    await removerMembro(dono.cliente, canalId, membro.id);
    const membros = await listarMembros(dono.cliente, canalId);
    expect(membros.map((m) => m.userId)).not.toContain(membro.id);
  });

  it("quem não é dono não consegue remover ninguém", async () => {
    await admin.from("channel_members").insert({ channel_id: canalId, user_id: membro.id, papel: "member" });
    await expect(removerMembro(estranho.cliente, canalId, membro.id)).rejects.toThrow();
    await expect(removerMembro(membro.cliente, canalId, membro.id)).rejects.toThrow();
  });
});
```

- [ ] **Step 3: Rodar e confirmar falha**

```bash
npm test -- tests/integracao/membros.test.ts
```

Expected: FAIL — `@/lib/membros/consultas` e `@/lib/membros/operacoes` não existem.

- [ ] **Step 4: Implementar**

Crie `prototipo/lib/membros/consultas.ts`:

```ts
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Membro } from "./tipos";

export async function listarMembros(supabase: SupabaseClient, canalId: string): Promise<Membro[]> {
  const { data, error } = await supabase
    .from("channel_members")
    .select("user_id, papel, profiles(nome)")
    .eq("channel_id", canalId);
  if (error) throw error;

  return (data ?? []).map((m) => ({
    userId: m.user_id,
    nome: (m.profiles as { nome: string | null } | null)?.nome ?? "Alguém",
    papel: m.papel,
  }));
}
```

Crie `prototipo/lib/membros/operacoes.ts`:

```ts
import type { SupabaseClient } from "@supabase/supabase-js";

export async function removerMembro(supabase: SupabaseClient, canalId: string, userId: string) {
  const { error, count } = await supabase
    .from("channel_members")
    .delete({ count: "exact" })
    .eq("channel_id", canalId)
    .eq("user_id", userId);
  if (error) throw error;
  if (!count) throw new Error("membro não encontrado ou sem permissão para remover");
}
```

- [ ] **Step 5: Rodar de novo e confirmar sucesso**

```bash
npm test -- tests/integracao/membros.test.ts
```

Expected: PASS em todos os casos.

- [ ] **Step 6: Commit**

```bash
git add prototipo/lib/membros/tipos.ts prototipo/lib/membros/consultas.ts prototipo/lib/membros/operacoes.ts prototipo/tests/integracao/membros.test.ts
git commit -m "feat: camada de dados de membros do canal"
```

---

## Task 5: Server Actions de convites e membros

**Files:**
- Create: `prototipo/lib/convites/acoes.ts`
- Create: `prototipo/lib/membros/acoes.ts`

**Interfaces:**
- Consumes: `criarClienteServidor()` (Fase 1); `gerarConvite`, `revogarConvite` (Task 3); `removerMembro` (Task 4).
- Produces: `gerarConviteAction(canalId)`, `revogarConviteAction(id)`, `removerMembroAction(canalId, userId)`. Usadas pela Task 6.

- [ ] **Step 1: Server actions de convites**

Crie `prototipo/lib/convites/acoes.ts`:

```ts
"use server";

import { revalidatePath } from "next/cache";
import { criarClienteServidor } from "@/lib/supabase/server";
import { gerarConvite, revogarConvite } from "./operacoes";

function mensagemDeErro(erro: unknown): string {
  return erro instanceof Error ? erro.message : "Não foi possível completar a ação.";
}

export async function gerarConviteAction(canalId: string) {
  const supabase = await criarClienteServidor();
  try {
    await gerarConvite(supabase, canalId);
    revalidatePath(`/canal/${canalId}/configuracoes`);
    return { ok: true as const };
  } catch (erro) {
    return { ok: false as const, erro: mensagemDeErro(erro) };
  }
}

export async function revogarConviteAction(canalId: string, id: string) {
  const supabase = await criarClienteServidor();
  try {
    await revogarConvite(supabase, id);
    revalidatePath(`/canal/${canalId}/configuracoes`);
    return { ok: true as const };
  } catch (erro) {
    return { ok: false as const, erro: mensagemDeErro(erro) };
  }
}
```

- [ ] **Step 2: Server action de remoção de membro**

Crie `prototipo/lib/membros/acoes.ts`:

```ts
"use server";

import { revalidatePath } from "next/cache";
import { criarClienteServidor } from "@/lib/supabase/server";
import { removerMembro } from "./operacoes";

export async function removerMembroAction(canalId: string, userId: string) {
  const supabase = await criarClienteServidor();
  try {
    await removerMembro(supabase, canalId, userId);
    revalidatePath(`/canal/${canalId}/configuracoes`);
    return { ok: true as const };
  } catch (erro) {
    return { ok: false as const, erro: erro instanceof Error ? erro.message : "Não foi possível completar a ação." };
  }
}
```

- [ ] **Step 3: Verificação de tipos**

```bash
npx tsc --noEmit
```

Expected: sem erros originados destes dois arquivos.

- [ ] **Step 4: Commit**

```bash
git add prototipo/lib/convites/acoes.ts prototipo/lib/membros/acoes.ts
git commit -m "feat: server actions de convites e membros"
```

---

## Task 6: Seção de membros e convite nas configurações do canal; "Convidar" no kanban

**Files:**
- Modify: `prototipo/app/canal/[id]/configuracoes/page.tsx`
- Modify: `prototipo/components/QuadroKanban.tsx`

**Interfaces:**
- Consumes: `listarMembros` (Task 4, direto — leitura de página, chamada dentro do componente cliente já existente via `useEffect`, já que a página de configurações é hoje inteiramente client-side); `buscarConviteAtivo` (Task 3); `gerarConviteAction`, `revogarConviteAction` (Task 5); `removerMembroAction` (Task 5).
- Produces: nenhuma nova interface consumida por outras tasks.

- [ ] **Step 1: Buscar membros e convite ativo ao carregar a página de configurações**

A página `app/canal/[id]/configuracoes/page.tsx` é um Client Component (`"use client"`) desde a Fase 2. Para ler `listarMembros`/`buscarConviteAtivo` (que esperam um `SupabaseClient`), use o cliente do navegador (`criarClienteNavegador()`, já usado em `lib/quadro.tsx`) dentro de um `useEffect`.

Adicione os imports:

```tsx
import { useEffect, useState } from "react";
import { UserMinus, Link as LinkIcon, Copy } from "lucide-react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { listarMembros } from "@/lib/membros/consultas";
import { removerMembroAction } from "@/lib/membros/acoes";
import { buscarConviteAtivo } from "@/lib/convites/consultas";
import { gerarConviteAction, revogarConviteAction } from "@/lib/convites/acoes";
import type { Membro } from "@/lib/membros/tipos";
import type { Convite } from "@/lib/convites/tipos";
```

(o `useState` já deve estar importado de `react` no topo do arquivo — ajuste para não duplicar o import; una com o que já existe.)

Adicione o estado e o carregamento, dentro do componente `ConfiguracoesCanal`, depois dos `useState` já existentes e ANTES de qualquer `if (!canal) return ...` (mesma regra de sempre: hooks incondicionais, guard depois):

```tsx
  const [membros, setMembros] = useState<Membro[]>([]);
  const [convite, setConvite] = useState<Convite | null>(null);
  const [carregandoConvite, setCarregandoConvite] = useState(false);
  const [copiado, setCopiado] = useState(false);

  useEffect(() => {
    if (!canal) return;
    const supabase = criarClienteNavegador();
    listarMembros(supabase, canal.id).then(setMembros).catch(() => {});
    buscarConviteAtivo(supabase, canal.id).then(setConvite).catch(() => {});
  }, [canal?.id]);
```

**Atenção — este `useEffect` referencia `canal?.id` e faz um `if (!canal) return;` no CORPO do efeito, não um retorno condicional do componente:** isso é seguro (o hook em si sempre é chamado), diferente do padrão problemático já corrigido em fases anteriores (um hook inteiro pulado por um `return` no nível do componente). Não mova este `useEffect` para depois do `if (!canal) return (...)` do componente — ele precisa continuar antes, junto dos demais hooks, mesmo verificando `canal` internamente.

- [ ] **Step 2: Handlers de convite e remoção de membro**

Adicione, junto às outras funções `async` já existentes no componente (`salvarDados`, `adicionarTipo`, etc.):

```tsx
  async function aoGerarConvite() {
    if (!canal) return;
    setCarregandoConvite(true);
    const resultado = await gerarConviteAction(canal.id);
    if (resultado.ok) {
      const supabase = criarClienteNavegador();
      const novo = await buscarConviteAtivo(supabase, canal.id);
      setConvite(novo);
    } else {
      setErro(resultado.erro);
    }
    setCarregandoConvite(false);
  }

  async function aoRevogarConvite() {
    if (!canal || !convite) return;
    const resultado = await revogarConviteAction(canal.id, convite.id);
    if (resultado.ok) {
      setConvite(null);
    } else {
      setErro(resultado.erro);
    }
  }

  async function aoRemoverMembro(userId: string) {
    if (!canal) return;
    const resultado = await removerMembroAction(canal.id, userId);
    if (resultado.ok) {
      setMembros((atual) => atual.filter((m) => m.userId !== userId));
    } else {
      setErro(resultado.erro);
    }
  }

  function linkDoConvite(token: string) {
    return `${window.location.origin}/convite/${token}`;
  }

  async function aoCopiarLink() {
    if (!convite) return;
    await navigator.clipboard.writeText(linkDoConvite(convite.token));
    setCopiado(true);
    setTimeout(() => setCopiado(false), 2000);
  }
```

(`setErro` já existe no componente, reaproveitado do formulário de dados do canal — o mesmo padrão de exibição de erro compartilhado já usado desde a correção da revisão final da Fase 2.)

- [ ] **Step 3: Seção de membros e convite na UI**

Adicione uma nova `<section>`, depois da seção "Tipos de conteúdo" e antes da seção "Excluir canal":

```tsx
      <section className="mt-5 rounded-xl border border-linha bg-superficie p-5">
        <h2 className="mono-etiqueta mb-3">Membros</h2>
        <div className="flex flex-col gap-1.5">
          {membros.map((m) => (
            <div key={m.userId} className="flex items-center gap-2.5 rounded-lg border border-linha px-3 py-2 text-sm">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-papel font-mono text-[9px] font-bold text-tinta-2">
                {m.nome.slice(0, 2).toUpperCase()}
              </span>
              <span className="flex-1 truncate">{m.nome}</span>
              <span className="mono-etiqueta">{m.papel === "owner" ? "dono" : "membro"}</span>
              {m.papel !== "owner" && (
                <button
                  onClick={() => aoRemoverMembro(m.userId)}
                  aria-label={`Remover ${m.nome}`}
                  className="grid h-6 w-6 place-items-center rounded text-tinta-3 transition-colors hover:bg-papel hover:text-alerta"
                >
                  <UserMinus size={13} />
                </button>
              )}
            </div>
          ))}
        </div>
      </section>

      <section className="mt-5 rounded-xl border border-linha bg-superficie p-5">
        <h2 className="mono-etiqueta mb-3">Convite</h2>
        {convite ? (
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <input
                readOnly
                value={linkDoConvite(convite.token)}
                className="flex-1 rounded-lg border border-linha bg-papel px-3 py-2 font-mono text-[12px] outline-none"
              />
              <button
                onClick={aoCopiarLink}
                className="flex items-center gap-1.5 rounded-lg border border-linha px-3 py-2 text-sm text-tinta-2 transition-colors hover:text-tinta"
              >
                <Copy size={14} /> {copiado ? "Copiado" : "Copiar"}
              </button>
            </div>
            <p className="text-sm text-tinta-2">
              Válido por 7 dias a partir da criação. Qualquer pessoa com este link entra no canal como membro.
            </p>
            <button
              onClick={aoRevogarConvite}
              className="w-fit rounded-lg border border-linha px-3 py-2 text-sm text-alerta transition-colors hover:bg-papel"
            >
              Revogar link
            </button>
          </div>
        ) : (
          <button
            onClick={aoGerarConvite}
            disabled={carregandoConvite}
            className="flex w-fit items-center gap-1.5 rounded-lg bg-acao px-3 py-2 text-sm font-medium text-sobre-acao transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            <LinkIcon size={14} /> {carregandoConvite ? "Gerando..." : "Gerar link de convite"}
          </button>
        )}
      </section>
```

- [ ] **Step 4: "Convidar" no cabeçalho do kanban vira link para a seção de convite**

Em `prototipo/components/QuadroKanban.tsx`, troque o botão decorativo "Convidar" (sem `onClick`) por um `Link` para as configurações do canal. Troque:

```tsx
          <button className="flex items-center gap-1.5 rounded-lg border border-linha bg-superficie px-2.5 py-1.5 text-sm text-tinta-2 transition-colors hover:text-tinta">
            <UserPlus size={15} /> Convidar
          </button>
```

por:

```tsx
          <Link
            href={`/canal/${canal.id}/configuracoes`}
            className="flex items-center gap-1.5 rounded-lg border border-linha bg-superficie px-2.5 py-1.5 text-sm text-tinta-2 transition-colors hover:text-tinta"
          >
            <UserPlus size={15} /> Convidar
          </Link>
```

(`Link` de `next/link` já é importado neste arquivo desde a Fase 3, para o botão de configurações ao lado.)

- [ ] **Step 5: Verificação de tipos e testes**

```bash
npx tsc --noEmit
npm test
```

Expected: `tsc` limpo. Suíte completa em PASS.

- [ ] **Step 6: Verificação manual**

```bash
npm run dev
```

1. Como dono, abra as configurações de um canal seu — confirme a lista de membros (você, com papel "dono") e o botão "Gerar link de convite".
2. Gere o link, copie-o — confirme que o botão mostra "Copiado" por 2 segundos.
3. Revogue o link — confirme que volta a mostrar "Gerar link de convite".
4. No kanban do canal, clique em "Convidar" — confirme que navega para as configurações.

- [ ] **Step 7: Commit**

```bash
git add "prototipo/app/canal/[id]/configuracoes/page.tsx" prototipo/components/QuadroKanban.tsx
git commit -m "feat: seção de membros e convite nas configurações; Convidar leva até lá"
```

---

## Task 7: Página `/convite/[token]` e middleware

**Files:**
- Modify: `prototipo/middleware.ts`
- Create: `prototipo/app/convite/[token]/page.tsx`

**Interfaces:**
- Consumes: `criarClienteServidor()` (Fase 1); RPC `aceitar_convite` (Fase 1, já usado por `app/auth/callback/route.ts`).
- Produces: nenhuma nova interface consumida por outras tasks — este é o último elo do fluxo de convite.

- [ ] **Step 1: Middleware grava o cookie de convite antes do redirect para login**

Leia `prototipo/middleware.ts` (já existe desde a Fase 1) — ele já tem `/convite` na lista `ROTAS_PUBLICAS` e já redireciona para `/login` quando `!user`. Ajuste esse trecho para, especificamente quando a rota pública acessada for `/convite/<token>`, gravar o cookie `bastidor:convite` (o mesmo nome que `app/auth/callback/route.ts` já lê) antes do redirect:

Troque o bloco:

```ts
  if (!user && !rotaPublica) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }

  return response;
```

por:

```ts
  if (!user) {
    if (request.nextUrl.pathname.startsWith("/convite/")) {
      const token = request.nextUrl.pathname.split("/convite/")[1];
      const url = request.nextUrl.clone();
      url.pathname = "/login";
      const redirecionamento = NextResponse.redirect(url);
      redirecionamento.cookies.set("bastidor:convite", token, {
        httpOnly: true,
        sameSite: "lax",
        maxAge: 60 * 30,
        path: "/",
      });
      return redirecionamento;
    }

    if (!rotaPublica) {
      const url = request.nextUrl.clone();
      url.pathname = "/login";
      return NextResponse.redirect(url);
    }
  }

  return response;
```

O cookie expira em 30 minutos — tempo de sobra para o usuário completar o login por magic link (que já envia o e-mail e espera o clique), mas curto o bastante para não deixar um convite "pendente" indefinidamente numa máquina compartilhada.

- [ ] **Step 2: Página `/convite/[token]`**

Crie `prototipo/app/convite/[token]/page.tsx`:

```tsx
import { criarClienteServidor } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

const MENSAGENS: Record<string, string> = {
  convite_invalido: "Este link de convite não existe ou já foi usado incorretamente.",
  convite_expirado: "Este link de convite expirou. Peça ao dono do canal para gerar um novo.",
  convite_revogado: "Este link de convite foi revogado pelo dono do canal.",
};

export default async function PaginaConvite({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const supabase = await criarClienteServidor();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    // Não deveria chegar aqui — o middleware já intercepta usuários
    // deslogados e manda para /login antes desta página renderizar. Se
    // chegar (ex.: navegação client-side incomum), trata como se não
    // tivesse convite pendente nenhum e manda para o login mesmo assim.
    redirect("/login");
  }

  const { data: canalId, error } = await supabase.rpc("aceitar_convite", { token });

  if (error || !canalId) {
    const chave = error?.message?.includes("convite_expirado")
      ? "convite_expirado"
      : error?.message?.includes("convite_revogado")
        ? "convite_revogado"
        : "convite_invalido";

    return (
      <div className="mx-auto max-w-md px-5 py-20 text-center">
        <p className="text-tinta-2">{MENSAGENS[chave]}</p>
      </div>
    );
  }

  redirect(`/canal/${canalId}`);
}
```

`aceitar_convite` (Fase 1, `supabase/migrations/0004_convites.sql`) lança as exceções `convite_invalido`, `convite_expirado` e `convite_revogado` via `raise exception`; o cliente Supabase recebe isso como `error.message` contendo esse texto — daí a checagem por `.includes(...)`.

- [ ] **Step 3: Verificação de tipos**

```bash
npx tsc --noEmit
```

Expected: sem erros nestes dois arquivos.

- [ ] **Step 4: Verificação manual ponta a ponta**

```bash
npm run dev
```

1. Como dono de um canal, gere um link de convite nas configurações (Task 6) e copie-o.
2. Abra o link numa aba anônima/outro navegador (deslogado) — confirme que cai em `/login` (o middleware gravou o cookie).
3. Faça login com um e-mail de teste diferente do dono, clique no magic link no Inbucket (`http://127.0.0.1:54324`) — confirme que `/auth/callback` (Fase 1) lê o cookie, chama `aceitar_convite` e redireciona para `/canal/<id>` já como o novo membro.
4. Nas configurações do canal, confirme que o novo membro aparece na lista.
5. Gere outro convite, revogue-o, e tente abrir o link revogado (logado) — confirme a mensagem "foi revogado pelo dono".
6. Espere (ou simule) um convite expirado e confirme a mensagem correspondente — pode ser verificado diretamente contra `aceitar_convite` via `tests/rls/convites.test.ts` (Fase 1), que já cobre os três casos de erro no nível do banco; esta task só verifica que a UI escolhe a mensagem certa para cada um.

- [ ] **Step 5: Rodar a suíte completa uma última vez**

```bash
npm test
```

Expected: todos os testes em PASS.

- [ ] **Step 6: Commit**

```bash
git add prototipo/middleware.ts "prototipo/app/convite/[token]/page.tsx"
git commit -m "feat: página de aceite de convite e middleware grava o cookie pendente"
```

---

## Self-Review

**Cobertura da spec (Fase 5 = seção 9, item 5 — "Comentários e convite de equipe por link"):**
- Comentários reais, persistidos, com autor e horário → Tasks 1, 2.
- Convite por link, um por canal, validade de 7 dias, revogável → Tasks 3, 5, 6 (a geração/validação em si já existia desde a Fase 1 — esta fase constrói a UI e o CRUD de aplicação por cima).
- `/convite/[token]`: aceita o convite; se deslogado, guarda o token e manda ao login; token inválido/expirado/revogado informa qual dos três → Task 7.
- Lista de membros com remoção nas configurações do canal → Tasks 4, 6.
- "Convidar" no kanban → Task 6.

**Fora de escopo desta fase, de propósito:** calendário e sino ligados a dados reais entre canais (Fase 6) — os widgets cross-canal do dashboard continuam com o estado vazio explícito desde a Fase 3.
