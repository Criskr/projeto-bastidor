# Fase 4 — Editor de Roteiro e Anexos — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Roteiro editável com Tiptap (barra de ferramentas mínima na seleção) e anexos reais no painel do card: upload de imagem para o Storage privado do Supabase (com URL assinada gerada no servidor) e links de referência, substituindo os dois botões decorativos e o editor `contentEditable` manual da Fase 3.

**Architecture:** Uma nova migration cria o bucket privado `anexos` e a RLS de `storage.objects` (caminho `<channel_id>/<content_id>/<uuid>.<ext>`, mesma checagem `e_membro` já usada em toda a RLS do projeto). O upload de imagem em si (escrita no Storage) é uma escrita interativa do cliente, seguindo o mesmo padrão da Fase 3 (`criarClienteNavegador()`, sem Server Action). A geração da URL assinada é a única operação sensível desta fase e roda em Server Action, exatamente como a seção 5 da spec pede — o cliente nunca lê nem grava no bucket sem passar pela RLS, e nunca recebe uma URL de longa duração. `useQuadro()` (Fase 3) ganha um cache de anexos por conteúdo, carregado sob demanda quando o painel do card abre.

**Tech Stack:** Next.js 16 + TypeScript + React 19, Supabase (Storage + Postgres, RLS já prontos), `@tiptap/react` + `@tiptap/starter-kit` (novas dependências desta fase), Vitest.

**Spec:** `docs/superpowers/specs/2026-08-18-gestao-conteudo-design.md`

## Global Constraints

- Interface 100% em pt-BR.
- Sem shadcn/ui — seguir os tokens de `app/globals.css` e os padrões visuais já estabelecidos.
- Anexos: máximo 5MB, apenas imagens (`image/*`) no MVP — validado no cliente antes do envio, com mensagem específica (seção 7 da spec).
- Caminho no Storage: `<channel_id>/<content_id>/<uuid>.<ext>` — o `channel_id` na frente permite a política do Storage checar pertencimento direto do caminho, sem consultar `attachments`.
- URLs assinadas de anexo: geradas apenas no servidor, curta duração (1 hora), apenas para membros do canal (seção 5 da spec).
- `roteiro` continua sendo uma coluna de texto HTML simples (`contents.roteiro`, já existe desde a Fase 1) — o Tiptap desta fase só troca o editor da UI por um WYSIWYG de verdade; não muda o formato salvo (`editor.getHTML()` continua uma string HTML, compatível com o que já é persistido desde a Fase 3).
- Comentários continuam fora de escopo (Fase 5).
- Se `@tiptap/react`/`@tiptap/starter-kit` não instalarem ou não compilarem de forma limpa contra Next 16 + React 19 neste projeto, pare e reporte BLOCKED em vez de forçar uma versão incompatível — não é uma decisão para tomar sozinho no meio da Task 6.

---

## Task 1: Validação pura de upload de imagem

**Files:**
- Create: `prototipo/lib/anexos/validacao.ts`
- Test: `prototipo/tests/anexos/validacao.test.ts`

**Interfaces:**
- Produces: `validarImagem(arquivo: { type: string; size: number }): { ok: true } | { ok: false; erro: string }`. Usado pela Task 5.

- [ ] **Step 1: Escrever os testes (vão falhar)**

Crie `prototipo/tests/anexos/validacao.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { validarImagem } from "@/lib/anexos/validacao";

describe("validarImagem", () => {
  it("aceita uma imagem dentro do limite de tamanho", () => {
    expect(validarImagem({ type: "image/png", size: 1024 * 1024 })).toEqual({ ok: true });
  });

  it("rejeita arquivos que não são imagem", () => {
    const resultado = validarImagem({ type: "application/pdf", size: 1024 });
    expect(resultado.ok).toBe(false);
    if (!resultado.ok) expect(resultado.erro).toMatch(/imagem/i);
  });

  it("rejeita imagens maiores que 5MB", () => {
    const resultado = validarImagem({ type: "image/png", size: 6 * 1024 * 1024 });
    expect(resultado.ok).toBe(false);
    if (!resultado.ok) expect(resultado.erro).toMatch(/5\s?MB/i);
  });

  it("aceita exatamente 5MB", () => {
    expect(validarImagem({ type: "image/jpeg", size: 5 * 1024 * 1024 })).toEqual({ ok: true });
  });
});
```

- [ ] **Step 2: Rodar e confirmar falha**

```bash
cd "/c/Users/Usuario/Documents/Gerenciador de Conteudo/.worktrees/fase4-editor-anexos/prototipo"
npm test -- tests/anexos/validacao.test.ts
```

Expected: FAIL — `@/lib/anexos/validacao` não existe.

- [ ] **Step 3: Implementar**

Crie `prototipo/lib/anexos/validacao.ts`:

```ts
const TAMANHO_MAXIMO_BYTES = 5 * 1024 * 1024;

export function validarImagem(arquivo: { type: string; size: number }): { ok: true } | { ok: false; erro: string } {
  if (!arquivo.type.startsWith("image/")) {
    return { ok: false, erro: "Apenas imagens são aceitas nos anexos." };
  }
  if (arquivo.size > TAMANHO_MAXIMO_BYTES) {
    return { ok: false, erro: "A imagem precisa ter no máximo 5MB." };
  }
  return { ok: true };
}
```

- [ ] **Step 4: Rodar de novo e confirmar sucesso**

```bash
npm test -- tests/anexos/validacao.test.ts
```

Expected: PASS em todos os casos.

- [ ] **Step 5: Commit**

```bash
git add prototipo/lib/anexos/validacao.ts prototipo/tests/anexos/validacao.test.ts
git commit -m "feat: validação pura de upload de imagem"
```

---

## Task 2: Bucket de anexos e RLS do Storage

**Files:**
- Create: `prototipo/supabase/migrations/0005_storage_anexos.sql`
- Test: `prototipo/tests/integracao/storage-anexos.test.ts`

**Interfaces:**
- Consumes: `public.e_membro(uuid)` (função já criada na Fase 1); `tests/rls/helpers.ts` (`admin`, `criarUsuarioDeTeste`, `limparUsuario`); `lib/canais/operacoes.ts` `criarCanal`; `lib/conteudos/operacoes.ts` `criarConteudo`.
- Produces: bucket `anexos` (privado) com RLS por caminho. Usado pelas Tasks 3-5 (upload/leitura via `supabase.storage.from("anexos")`).

- [ ] **Step 1: Escrever o teste (vai falhar)**

Crie `prototipo/tests/integracao/storage-anexos.test.ts`:

```ts
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, criarUsuarioDeTeste, limparUsuario, type UsuarioDeTeste } from "../rls/helpers";
import { criarCanal } from "@/lib/canais/operacoes";
import { criarConteudo } from "@/lib/conteudos/operacoes";

describe("Storage: bucket anexos e RLS por caminho", () => {
  let membro: UsuarioDeTeste;
  let estranho: UsuarioDeTeste;
  let canalId: string;
  let contentId: string;
  let caminho: string;

  beforeAll(async () => {
    const sufixo = Date.now();
    membro = await criarUsuarioDeTeste(`membro-${sufixo}@teste.com`);
    estranho = await criarUsuarioDeTeste(`estranho-${sufixo}@teste.com`);
    canalId = await criarCanal(membro.cliente, { nome: "Canal de anexos", plataforma: "Outro" });
    contentId = await criarConteudo(membro.cliente, { canalId, status: "ideia", posicao: 0 });
    caminho = `${canalId}/${contentId}/teste.png`;
  });

  afterAll(async () => {
    await admin.storage.from("anexos").remove([caminho]);
    await admin.from("channels").delete().eq("id", canalId);
    await limparUsuario(membro.id);
    await limparUsuario(estranho.id);
  });

  const conteudoPng = new Uint8Array([137, 80, 78, 71]);

  it("bucket anexos existe e é privado", async () => {
    const { data, error } = await admin.storage.getBucket("anexos");
    expect(error).toBeNull();
    expect(data?.public).toBe(false);
  });

  it("membro do canal consegue enviar e ler um arquivo no caminho do conteúdo", async () => {
    const { error: erroUpload } = await membro.cliente.storage
      .from("anexos")
      .upload(caminho, conteudoPng, { contentType: "image/png" });
    expect(erroUpload).toBeNull();

    const { data, error } = await membro.cliente.storage.from("anexos").createSignedUrl(caminho, 60);
    expect(error).toBeNull();
    expect(data?.signedUrl).toBeTruthy();
  });

  it("estranho ao canal não consegue enviar nem ler no mesmo caminho", async () => {
    const outroCaminho = `${canalId}/${contentId}/estranho.png`;
    const { error: erroUpload } = await estranho.cliente.storage
      .from("anexos")
      .upload(outroCaminho, conteudoPng, { contentType: "image/png" });
    expect(erroUpload).not.toBeNull();

    const { data } = await estranho.cliente.storage.from("anexos").createSignedUrl(caminho, 60);
    expect(data).toBeNull();
  });

  it("membro consegue excluir o arquivo que enviou", async () => {
    const { error } = await membro.cliente.storage.from("anexos").remove([caminho]);
    expect(error).toBeNull();
  });
});
```

- [ ] **Step 2: Rodar e confirmar falha**

```bash
npm test -- tests/integracao/storage-anexos.test.ts
```

Expected: FAIL — bucket `anexos` não existe (`Bucket not found` ou equivalente).

- [ ] **Step 3: Escrever a migration**

Crie `prototipo/supabase/migrations/0005_storage_anexos.sql`:

```sql
insert into storage.buckets (id, name, public)
values ('anexos', 'anexos', false);

-- Caminho: <channel_id>/<content_id>/<uuid>.<ext>. O primeiro segmento do
-- caminho é o channel_id, o que permite checar pertencimento direto do
-- caminho, sem consultar attachments/contents.
create policy anexos_leitura on storage.objects for select using (
  bucket_id = 'anexos' and public.e_membro(((storage.foldername(name))[1])::uuid)
);

create policy anexos_insercao on storage.objects for insert with check (
  bucket_id = 'anexos' and public.e_membro(((storage.foldername(name))[1])::uuid)
);

create policy anexos_exclusao on storage.objects for delete using (
  bucket_id = 'anexos' and public.e_membro(((storage.foldername(name))[1])::uuid)
);
```

- [ ] **Step 4: Aplicar e rodar de novo**

```bash
npx supabase db reset
npm test -- tests/integracao/storage-anexos.test.ts
```

Expected: PASS em todos os casos. `supabase db reset` reaplica todas as migrations do zero, incluindo esta.

- [ ] **Step 5: Rodar a suíte completa**

```bash
npm test
```

Expected: nenhuma regressão nas migrations/testes anteriores.

- [ ] **Step 6: Commit**

```bash
git add prototipo/supabase/migrations/0005_storage_anexos.sql prototipo/tests/integracao/storage-anexos.test.ts
git commit -m "feat: bucket privado de anexos com RLS por caminho"
```

---

## Task 3: Camada de dados de anexos

**Files:**
- Create: `prototipo/lib/anexos/tipos.ts`
- Create: `prototipo/lib/anexos/consultas.ts`
- Create: `prototipo/lib/anexos/operacoes.ts`
- Test: `prototipo/tests/integracao/anexos.test.ts`

**Interfaces:**
- Consumes: `tests/rls/helpers.ts`; `lib/canais/operacoes.ts` `criarCanal`; `lib/conteudos/operacoes.ts` `criarConteudo`.
- Produces: tipo `Anexo` (`{ id, contentId, tipo: "imagem" | "link", url, nome, criadoPor }`); `listarAnexos(supabase, contentId)`; `criarAnexoImagem(supabase, { contentId, caminho, nome })`; `criarAnexoLink(supabase, { contentId, url, nome })`; `excluirAnexo(supabase, id)`. Usadas pelas Tasks 4 e 5.

- [ ] **Step 1: Definir o tipo**

Crie `prototipo/lib/anexos/tipos.ts`:

```ts
export type Anexo = {
  id: string;
  contentId: string;
  tipo: "imagem" | "link";
  url: string;
  nome: string | null;
  criadoPor: string;
};
```

- [ ] **Step 2: Escrever o teste de integração (vai falhar)**

Crie `prototipo/tests/integracao/anexos.test.ts`:

```ts
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, criarUsuarioDeTeste, limparUsuario, type UsuarioDeTeste } from "../rls/helpers";
import { criarCanal } from "@/lib/canais/operacoes";
import { criarConteudo } from "@/lib/conteudos/operacoes";
import { criarAnexoImagem, criarAnexoLink, excluirAnexo } from "@/lib/anexos/operacoes";
import { listarAnexos } from "@/lib/anexos/consultas";

describe("operações de anexos", () => {
  let membro: UsuarioDeTeste;
  let outro: UsuarioDeTeste;
  let canalId: string;
  let contentId: string;

  beforeAll(async () => {
    const sufixo = Date.now();
    membro = await criarUsuarioDeTeste(`membro-${sufixo}@teste.com`);
    outro = await criarUsuarioDeTeste(`outro-${sufixo}@teste.com`);
    canalId = await criarCanal(membro.cliente, { nome: "Canal com anexos", plataforma: "Outro" });
    contentId = await criarConteudo(membro.cliente, { canalId, status: "ideia", posicao: 0 });
  });

  afterAll(async () => {
    await admin.from("channels").delete().eq("id", canalId);
    await limparUsuario(membro.id);
    await limparUsuario(outro.id);
  });

  it("criarAnexoLink insere um anexo do tipo link", async () => {
    const id = await criarAnexoLink(membro.cliente, {
      contentId,
      url: "https://exemplo.com/referencia",
      nome: "Referência",
    });

    const { data } = await admin.from("attachments").select("*").eq("id", id).single();
    expect(data?.tipo).toBe("link");
    expect(data?.url).toBe("https://exemplo.com/referencia");
    expect(data?.nome).toBe("Referência");
    expect(data?.criado_por).toBe(membro.id);
  });

  it("criarAnexoImagem insere um anexo do tipo imagem apontando para o caminho do Storage", async () => {
    const caminho = `${canalId}/${contentId}/foto.png`;
    const id = await criarAnexoImagem(membro.cliente, { contentId, caminho, nome: "foto.png" });

    const { data } = await admin.from("attachments").select("*").eq("id", id).single();
    expect(data?.tipo).toBe("imagem");
    expect(data?.url).toBe(caminho);
  });

  it("excluirAnexo remove o registro", async () => {
    const id = await criarAnexoLink(membro.cliente, { contentId, url: "https://exemplo.com/x", nome: "X" });
    await excluirAnexo(membro.cliente, id);
    const { data } = await admin.from("attachments").select("id").eq("id", id).maybeSingle();
    expect(data).toBeNull();
  });

  it("estranho ao canal não consegue criar nem excluir anexo", async () => {
    const id = await criarAnexoLink(membro.cliente, { contentId, url: "https://exemplo.com/y", nome: "Y" });
    await expect(
      criarAnexoLink(outro.cliente, { contentId, url: "https://exemplo.com/z", nome: "Z" }),
    ).rejects.toThrow();
    await expect(excluirAnexo(outro.cliente, id)).rejects.toThrow();
  });

  it("listarAnexos devolve os anexos do conteúdo mapeados para o formato da aplicação", async () => {
    const idLink = await criarAnexoLink(membro.cliente, { contentId, url: "https://exemplo.com/listado", nome: "Listado" });
    const anexos = await listarAnexos(membro.cliente, contentId);
    const anexo = anexos.find((a) => a.id === idLink);
    expect(anexo?.tipo).toBe("link");
    expect(anexo?.nome).toBe("Listado");
    expect(anexo?.contentId).toBe(contentId);
  });
});
```

- [ ] **Step 3: Rodar e confirmar falha**

```bash
npm test -- tests/integracao/anexos.test.ts
```

Expected: FAIL — `@/lib/anexos/operacoes` e `@/lib/anexos/consultas` não existem.

- [ ] **Step 4: Implementar**

Crie `prototipo/lib/anexos/operacoes.ts`:

```ts
import type { SupabaseClient } from "@supabase/supabase-js";

export async function criarAnexoImagem(
  supabase: SupabaseClient,
  dados: { contentId: string; caminho: string; nome: string },
): Promise<string> {
  const { data: sessao } = await supabase.auth.getUser();
  if (!sessao.user) throw new Error("não autenticado");

  const { data, error } = await supabase
    .from("attachments")
    .insert({
      content_id: dados.contentId,
      tipo: "imagem",
      url: dados.caminho,
      nome: dados.nome,
      criado_por: sessao.user.id,
    })
    .select()
    .single();
  if (error) throw error;
  return data.id as string;
}

export async function criarAnexoLink(
  supabase: SupabaseClient,
  dados: { contentId: string; url: string; nome: string },
): Promise<string> {
  const { data: sessao } = await supabase.auth.getUser();
  if (!sessao.user) throw new Error("não autenticado");

  const { data, error } = await supabase
    .from("attachments")
    .insert({
      content_id: dados.contentId,
      tipo: "link",
      url: dados.url,
      nome: dados.nome,
      criado_por: sessao.user.id,
    })
    .select()
    .single();
  if (error) throw error;
  return data.id as string;
}

export async function excluirAnexo(supabase: SupabaseClient, id: string) {
  const { error, count } = await supabase.from("attachments").delete({ count: "exact" }).eq("id", id);
  if (error) throw error;
  if (!count) throw new Error("anexo não encontrado ou sem permissão para excluir");
}
```

Crie `prototipo/lib/anexos/consultas.ts`:

```ts
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Anexo } from "./tipos";

export async function listarAnexos(supabase: SupabaseClient, contentId: string): Promise<Anexo[]> {
  const { data, error } = await supabase
    .from("attachments")
    .select("id, content_id, tipo, url, nome, criado_por")
    .eq("content_id", contentId)
    .order("created_at", { ascending: true });
  if (error) throw error;

  return (data ?? []).map((a) => ({
    id: a.id,
    contentId: a.content_id,
    tipo: a.tipo,
    url: a.url,
    nome: a.nome,
    criadoPor: a.criado_por,
  }));
}
```

- [ ] **Step 5: Rodar de novo e confirmar sucesso**

```bash
npm test -- tests/integracao/anexos.test.ts
```

Expected: PASS em todos os casos.

- [ ] **Step 6: Commit**

```bash
git add prototipo/lib/anexos/tipos.ts prototipo/lib/anexos/consultas.ts prototipo/lib/anexos/operacoes.ts prototipo/tests/integracao/anexos.test.ts
git commit -m "feat: camada de dados de anexos"
```

---

## Task 4: Server Action de URL assinada

**Files:**
- Create: `prototipo/lib/anexos/acoes.ts`

**Interfaces:**
- Consumes: `criarClienteServidor()` (`lib/supabase/server.ts`, Fase 1).
- Produces: `gerarUrlAssinadaAction(caminho: string)` → `{ ok: true, url: string } | { ok: false, erro: string }`. Usada pela Task 5.

- [ ] **Step 1: Implementar**

Crie `prototipo/lib/anexos/acoes.ts`:

```ts
"use server";

import { criarClienteServidor } from "@/lib/supabase/server";

const UMA_HORA_EM_SEGUNDOS = 60 * 60;

export async function gerarUrlAssinadaAction(caminho: string) {
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.storage.from("anexos").createSignedUrl(caminho, UMA_HORA_EM_SEGUNDOS);

  if (error || !data) {
    return { ok: false as const, erro: "Não foi possível gerar o link do anexo." };
  }
  return { ok: true as const, url: data.signedUrl };
}
```

Sem `revalidatePath` aqui — é uma leitura (geração de URL assinada), não uma escrita; nada no cache de página muda.

- [ ] **Step 2: Verificação de tipos**

```bash
npx tsc --noEmit
```

Expected: sem erros originados deste arquivo.

- [ ] **Step 3: Commit**

```bash
git add prototipo/lib/anexos/acoes.ts
git commit -m "feat: server action de URL assinada para anexos"
```

---

## Task 5: `QuadroCanal` ganha anexos reais; upload de imagem e link no painel do card

**Files:**
- Modify: `prototipo/lib/quadro.tsx`
- Modify: `prototipo/components/PainelCard.tsx`

**Interfaces:**
- Consumes: `listarAnexos`, `criarAnexoImagem`, `criarAnexoLink`, `excluirAnexo` (Task 3); `gerarUrlAssinadaAction` (Task 4); `validarImagem` (Task 1); `criarClienteNavegador()` (já usado em `lib/quadro.tsx` desde a Fase 3).
- Produces: `useQuadro()` ganha `carregarAnexos(id)`, `enviarImagem(id, arquivo)`, `adicionarLink(id, dados)`, `removerAnexo(id, anexoId)`, e `anexosPorConteudo` passa a devolver dados reais (com `url` já resolvida para URL assinada, quando for imagem) em vez do array vazio fixo da Fase 3.

- [ ] **Step 1: Estender `lib/quadro.tsx`**

No tipo `Anexo` já exportado por este arquivo (`{ id, tipo, nome, url }`), **troque a definição local** por um re-export do tipo real:

```tsx
export type { Anexo } from "@/lib/anexos/tipos";
```

(remova a antiga `export type Anexo = { id: string; tipo: "imagem" | "link"; nome: string; url: string };` — o tipo real de `lib/anexos/tipos.ts` tem `contentId`/`criadoPor` a mais, mas os componentes que já leem `.tipo`/`.nome`/`.url` continuam funcionando sem mudança, já que são as mesmas chaves com os mesmos tipos.)

Adicione os imports no topo do arquivo:

```tsx
import { listarAnexos, criarAnexoImagem, criarAnexoLink, excluirAnexo } from "@/lib/anexos/operacoes";
import { validarImagem } from "@/lib/anexos/validacao";
import { gerarUrlAssinadaAction } from "@/lib/anexos/acoes";
import type { Anexo } from "@/lib/anexos/tipos";
```

(a função `listarAnexos` vem de `@/lib/anexos/consultas`, não `operacoes` — ajuste o import: `import { listarAnexos } from "@/lib/anexos/consultas";` separado dos outros três, que vêm de `operacoes`.)

Troque o estado e as funções de anexos por:

```tsx
  const [anexosPorId, setAnexosPorId] = useState<Record<string, Anexo[]>>({});
  const [carregandoAnexos, setCarregandoAnexos] = useState<Record<string, boolean>>({});
```

(adicione essas duas linhas junto aos outros `useState` já existentes no início de `QuadroCanal`, ao lado de `comentariosEfemeros`)

Logo abaixo dos `useState`s de `QuadroCanal` (antes do `useMemo`), adicione uma função `recarregarAnexos` **fora** do objeto `valor` — ela sempre busca do banco, sem depender de nenhum cache, e é chamada tanto pelo carregamento inicial quanto depois de qualquer escrita (upload/link novo), evitando o problema de uma função dentro do `useMemo` reler um `anexosPorId`/`carregandoAnexos` desatualizado da própria closure do render atual:

```tsx
  async function recarregarAnexos(id: string) {
    setCarregandoAnexos((atual) => ({ ...atual, [id]: true }));
    try {
      const anexos = await listarAnexos(supabase, id);
      const comUrl = await Promise.all(
        anexos.map(async (anexo) => {
          if (anexo.tipo !== "imagem") return anexo;
          const resultado = await gerarUrlAssinadaAction(anexo.url);
          return resultado.ok ? { ...anexo, url: resultado.url } : anexo;
        }),
      );
      setAnexosPorId((atual) => ({ ...atual, [id]: comUrl }));
    } catch {
      mostrar("Não foi possível carregar os anexos.");
    } finally {
      setCarregandoAnexos((atual) => ({ ...atual, [id]: false }));
    }
  }
```

E, dentro do objeto `valor` retornado por `useMemo`, troque:

```tsx
      anexosPorConteudo: () => [],
```

por:

```tsx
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

        const extensao = arquivo.name.includes(".") ? arquivo.name.split(".").pop() : "png";
        const caminho = `${conteudo.canalId}/${id}/${crypto.randomUUID()}.${extensao}`;

        try {
          const { error: erroUpload } = await supabase.storage
            .from("anexos")
            .upload(caminho, arquivo, { contentType: arquivo.type });
          if (erroUpload) throw erroUpload;

          await criarAnexoImagem(supabase, { contentId: id, caminho, nome: arquivo.name });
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
        setAnexosPorId((atual) => ({ ...atual, [id]: anteriores.filter((a) => a.id !== anexoId) }));
        try {
          await excluirAnexo(supabase, anexoId);
        } catch {
          setAnexosPorId((atual) => ({ ...atual, [id]: anteriores }));
          mostrar("Não foi possível remover o anexo. Tente novamente.");
        }
      },
```

Atualize o tipo `Ctx` no topo do arquivo, adicionando as quatro novas funções:

```tsx
  anexosPorConteudo: (id: string) => Anexo[];
  carregarAnexos: (id: string) => Promise<void>;
  enviarImagem: (id: string, arquivo: File) => Promise<void>;
  adicionarLink: (id: string, dados: { url: string; nome: string }) => Promise<void>;
  removerAnexo: (id: string, anexoId: string) => Promise<void>;
```

(substitua a linha `anexosPorConteudo: (id: string) => Anexo[];` já existente por este bloco de 5 linhas, no mesmo lugar)

Por fim, adicione `anexosPorId` e `carregandoAnexos` ao array de dependências do `useMemo` (junto aos já existentes).

- [ ] **Step 2: Painel do card — carregar anexos ao abrir, upload real, link real**

Em `prototipo/components/PainelCard.tsx`, importe as novas funções do contexto:

```tsx
  const {
    conteudos,
    aberto,
    abrir,
    atualizar,
    remover,
    comentariosPorConteudo,
    comentar,
    anexosPorConteudo,
    carregarAnexos,
    enviarImagem,
    adicionarLink,
    removerAnexo,
  } = useQuadro();
```

(substitua a linha atual `const { conteudos, aberto, abrir, atualizar, remover, comentariosPorConteudo, comentar } = useQuadro();` por essa)

Adicione um `useEffect` (junto aos outros dois já existentes, antes do `if (!conteudo) return null;`) que carrega os anexos assim que um card abre:

```tsx
  useEffect(() => {
    if (aberto) carregarAnexos(aberto);
  }, [aberto, carregarAnexos]);
```

Adicione estado local para o formulário de link, junto aos `useState` já existentes:

```tsx
  const [linkUrl, setLinkUrl] = useState("");
  const [linkNome, setLinkNome] = useState("");
  const [enviandoImagem, setEnviandoImagem] = useState(false);
```

Depois do `if (!conteudo) return null;`, adicione:

```tsx
  const anexos = anexosPorConteudo(conteudo.id);

  async function aoEscolherArquivo(evento: React.ChangeEvent<HTMLInputElement>) {
    const arquivo = evento.target.files?.[0];
    evento.target.value = "";
    if (!arquivo || !conteudo) return;
    setEnviandoImagem(true);
    await enviarImagem(conteudo.id, arquivo);
    setEnviandoImagem(false);
  }

  async function aoAdicionarLink(evento: React.FormEvent) {
    evento.preventDefault();
    if (!linkUrl.trim() || !conteudo) return;
    await adicionarLink(conteudo.id, { url: linkUrl.trim(), nome: linkNome.trim() || linkUrl.trim() });
    setLinkUrl("");
    setLinkNome("");
  }
```

Substitua a seção "Anexos" inteira (que hoje só tem os dois botões decorativos) por:

```tsx
          <section className="mt-6">
            <p className="mono-etiqueta mb-2">Anexos</p>
            <div className="flex flex-col gap-1.5">
              {anexos.map((a) => (
                <div
                  key={a.id}
                  className="flex items-center gap-2.5 rounded-lg border border-linha px-3 py-2 text-sm"
                >
                  {a.tipo === "imagem" ? (
                    <a href={a.url} target="_blank" rel="noreferrer" className="shrink-0">
                      <img src={a.url} alt={a.nome ?? ""} className="h-8 w-8 rounded object-cover" />
                    </a>
                  ) : (
                    <a href={a.url} target="_blank" rel="noreferrer" className="shrink-0">
                      <img
                        src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(a.url)}&sz=32`}
                        alt=""
                        className="h-4 w-4"
                      />
                    </a>
                  )}
                  <a
                    href={a.tipo === "link" ? a.url : undefined}
                    target={a.tipo === "link" ? "_blank" : undefined}
                    rel="noreferrer"
                    className="truncate"
                  >
                    {a.nome ?? a.url}
                  </a>
                  <span className="mono-etiqueta ml-auto">{a.tipo}</span>
                  <button
                    onClick={() => removerAnexo(conteudo.id, a.id)}
                    aria-label={`Remover ${a.nome ?? "anexo"}`}
                    className="grid h-6 w-6 shrink-0 place-items-center rounded text-tinta-3 transition-colors hover:bg-papel hover:text-alerta"
                  >
                    <X size={13} />
                  </button>
                </div>
              ))}

              <div className="flex gap-2">
                <label className="flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-linha py-2.5 text-sm text-tinta-2 transition-colors hover:border-acao hover:text-acao">
                  <ImagePlus size={15} /> {enviandoImagem ? "Enviando..." : "Enviar imagem"}
                  <input type="file" accept="image/*" className="hidden" disabled={enviandoImagem} onChange={aoEscolherArquivo} />
                </label>
              </div>

              <form onSubmit={aoAdicionarLink} className="flex gap-2">
                <input
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                  placeholder="https://..."
                  className="flex-1 rounded-lg border border-linha bg-papel px-3 py-2 text-sm outline-none placeholder:text-tinta-3 focus-visible:border-acao"
                />
                <input
                  value={linkNome}
                  onChange={(e) => setLinkNome(e.target.value)}
                  placeholder="Nome (opcional)"
                  className="w-32 rounded-lg border border-linha bg-papel px-3 py-2 text-sm outline-none placeholder:text-tinta-3 focus-visible:border-acao"
                />
                <button className="flex items-center gap-1.5 rounded-lg border border-linha px-3 py-2 text-sm text-tinta-2 transition-colors hover:text-tinta">
                  <Link2 size={15} /> Adicionar
                </button>
              </form>
            </div>
          </section>
```

- [ ] **Step 3: Verificação de tipos e testes**

```bash
npx tsc --noEmit
npm test
```

Expected: `tsc` limpo. Suíte completa em PASS (nenhuma alteração de comportamento nos testes existentes; os novos testes de anexos já passam desde a Task 3).

- [ ] **Step 4: Verificação manual**

```bash
npm run dev
```

1. Abra um card. Envie uma imagem pequena (PNG/JPG) — confirme que aparece na lista de anexos com miniatura, e que o card no quadro passa a mostrar o ícone de clipe com a contagem.
2. Tente enviar um PDF ou uma imagem maior que 5MB — confirme a mensagem de erro específica (via toast) e que nada é enviado.
3. Adicione um link de referência — confirme que aparece na lista com o favicon do domínio.
4. Remova um anexo — confirme que some da lista e (recarregando o card) continua removido.
5. Feche e reabra o mesmo card — confirme que os anexos carregam de novo (não ficam vazios).

- [ ] **Step 5: Commit**

```bash
git add prototipo/lib/quadro.tsx prototipo/components/PainelCard.tsx
git commit -m "feat: anexos reais no painel do card (upload de imagem e link)"
```

---

## Task 6: Editor de roteiro real com Tiptap

**Files:**
- Modify: `prototipo/package.json` (novas dependências)
- Modify: `prototipo/components/PainelCard.tsx`

**Interfaces:**
- Consumes: `atualizar` (já existe em `useQuadro()`, Fase 3/Task 5 desta fase).
- Produces: nenhuma interface nova consumida por outras tasks.

- [ ] **Step 1: Instalar o Tiptap**

```bash
cd "/c/Users/Usuario/Documents/Gerenciador de Conteudo/.worktrees/fase4-editor-anexos/prototipo"
npm install @tiptap/react @tiptap/starter-kit @tiptap/extension-placeholder
```

Se a instalação falhar ou `npx tsc --noEmit` acusar incompatibilidade real (não apenas avisos) depois de escrever o código do Step 2, PARE e reporte BLOCKED — não tente contornar forçando uma versão diferente por conta própria.

- [ ] **Step 2: Trocar o editor manual pelo Tiptap**

Em `prototipo/components/PainelCard.tsx`, adicione os imports do Tiptap:

```tsx
import { EditorContent, useEditor, BubbleMenu } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
```

Remova `editorRef` (`useRef<HTMLDivElement>(null)`) e a função `comando` — não são mais necessários. Remova também o `useEffect` que sincronizava `editorRef.current.innerHTML` a partir de `conteudo.roteiro` (o Tiptap gerencia seu próprio DOM; a sincronização passa a ser via `editor.commands.setContent`, no `useEffect` abaixo).

Adicione, no lugar do `useEffect` removido (mesma posição, antes do `if (!conteudo) return null;`):

```tsx
  const editor = useEditor({
    extensions: [StarterKit, Placeholder.configure({ placeholder: "Comece a escrever o roteiro…" })],
    content: conteudo?.roteiro ?? "",
    immediatelyRender: false,
    onUpdate: ({ editor }) => {
      if (conteudo) salvarComAtraso({ roteiro: editor.getHTML() });
    },
    editorProps: {
      attributes: { class: "editor-roteiro min-h-40 text-[15px] leading-relaxed outline-none" },
    },
  });

  useEffect(() => {
    if (!editor || !conteudo) return;
    if (editor.isFocused) return;
    if (editor.getHTML() !== conteudo.roteiro) {
      editor.commands.setContent(conteudo.roteiro, { emitUpdate: false });
    }
  }, [editor, conteudo?.id, conteudo?.roteiro]);
```

**Atenção — `salvarComAtraso` é referenciada dentro de `useEditor` antes de sua declaração no arquivo:** `useEditor` é um Hook e precisa continuar sendo chamado incondicionalmente antes do `if (!conteudo) return null;`, mas `salvarComAtraso` (uma função comum, não um Hook) está declarada mais abaixo no componente, depois desse `return`. Mova a declaração da função `salvarComAtraso` (e de `comando`, se ainda não removida no passo anterior) para ANTES da chamada a `useEditor` — funções declaradas com `function nome(...)` são "hoisted" dentro do escopo do componente, mas para maior clareza e para evitar depender de hoisting, reordene o arquivo assim: `useState`s → `useRef`s (o `timer` continua existindo) → declaração de `salvarComAtraso` → `useEditor` → os dois `useEffect` já existentes (Escape e o novo de sync do roteiro) → `if (!conteudo) return null;` → resto do corpo. Confirme com `npx tsc --noEmit` que não há erro de "usado antes de declarado".

Troque o cabeçalho da seção "Roteiro" (a barra de ferramentas fixa com os 5 botões `comando(...)`) — REMOVA a barra fixa inteira e o `<div ref={editorRef} contentEditable ...>` correspondente, substituindo por:

```tsx
          <section className="mt-6">
            <p className="mono-etiqueta mb-2">Roteiro</p>
            {editor && (
              <BubbleMenu editor={editor} className="flex items-center gap-0.5 rounded-lg border border-linha bg-superficie p-1 shadow-[0_8px_24px_-8px_rgba(20,22,26,0.35)]">
                <button
                  onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
                  aria-label="Título"
                  className={`${botaoFerramenta} ${editor.isActive("heading", { level: 2 }) ? "bg-acao-fraca text-acao" : ""}`}
                >
                  <Type size={14} />
                </button>
                <button
                  onClick={() => editor.chain().focus().toggleBold().run()}
                  aria-label="Negrito"
                  className={`${botaoFerramenta} ${editor.isActive("bold") ? "bg-acao-fraca text-acao" : ""}`}
                >
                  <Bold size={14} />
                </button>
                <button
                  onClick={() => editor.chain().focus().toggleItalic().run()}
                  aria-label="Itálico"
                  className={`${botaoFerramenta} ${editor.isActive("italic") ? "bg-acao-fraca text-acao" : ""}`}
                >
                  <Italic size={14} />
                </button>
                <button
                  onClick={() => editor.chain().focus().toggleBulletList().run()}
                  aria-label="Lista"
                  className={`${botaoFerramenta} ${editor.isActive("bulletList") ? "bg-acao-fraca text-acao" : ""}`}
                >
                  <List size={14} />
                </button>
                <button
                  onClick={() => editor.chain().focus().toggleBlockquote().run()}
                  aria-label="Citação"
                  className={`${botaoFerramenta} ${editor.isActive("blockquote") ? "bg-acao-fraca text-acao" : ""}`}
                >
                  <Quote size={14} />
                </button>
              </BubbleMenu>
            )}
            <EditorContent editor={editor} className="rounded-lg border border-transparent focus-within:border-linha focus-within:px-3" />
          </section>
```

A barra de ferramentas agora só aparece flutuando sobre o texto selecionado (`BubbleMenu`), como pede a spec, em vez de fixa no topo da seção.

- [ ] **Step 3: Verificação de tipos e testes**

```bash
npx tsc --noEmit
npm test
```

Expected: `tsc` limpo. Suíte completa em PASS (sem testes automatizados novos nesta task — é um componente de editor rico, verificado manualmente).

- [ ] **Step 4: Verificação manual**

```bash
npm run dev
```

1. Abra um card, escreva um roteiro, selecione um trecho de texto — confirme que a barrinha de formatação aparece flutuando sobre a seleção (não mais fixa).
2. Aplique negrito, itálico, título, lista e citação — confirme que cada botão reflete o estado ativo quando o cursor está sobre um texto já formatado.
3. Espere o indicador "SALVO", recarregue a página — confirme que o roteiro formatado persistiu.
4. Abra um card sem roteiro — confirme que aparece o placeholder "Comece a escrever o roteiro…".

- [ ] **Step 5: Commit**

```bash
git add prototipo/package.json prototipo/package-lock.json prototipo/components/PainelCard.tsx
git commit -m "feat: editor de roteiro real com Tiptap (barra de ferramentas na seleção)"
```

---

## Self-Review

**Cobertura da spec (Fase 4 = seção 9, item 4 — "Editor de roteiro e anexos (imagem e link)"):**
- Upload de imagem (arrastar ou escolher) → Task 5 (escolher via input de arquivo; "arrastar" não foi implementado — ver nota abaixo).
- Adicionar link de referência → Task 5.
- Miniatura para imagens, favicon para links → Task 5.
- Storage privado, caminho `<channel_id>/<content_id>/<uuid>.<ext>`, URL assinada de curta duração gerada no servidor, apenas para membros → Tasks 2 e 4.
- Upload: máximo 5MB, apenas imagens, validado no cliente com mensagem específica → Task 1.
- Editor de roteiro com barra de ferramentas mínima que aparece na seleção → Task 6.

**Nota de escopo:** a spec menciona "upload de imagem (arrastar ou escolher)" — esta fase implementa apenas "escolher" (input de arquivo clicável). Arrastar-e-soltar um arquivo do sistema operacional sobre a área de anexos é um adicional de UX que não muda nenhuma interface (`enviarImagem` já aceita qualquer `File`, viria de um `onDrop` em vez de um `onChange`) — fica como melhoria futura de baixo risco, não redefine nenhuma API desta fase.

**Fora de escopo desta fase, de propósito:** comentários persistidos e convite de equipe (Fase 5); calendário e sino ligados a dados reais (Fase 6); título/preview automático de link via scraping do servidor (usar apenas favicon por URL pública evita expor o servidor a SSRF ao buscar HTML arbitrário de terceiros — decisão deliberada, não uma lacuna).
