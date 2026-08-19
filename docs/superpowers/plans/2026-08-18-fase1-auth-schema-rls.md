# Fase 1 — Auth, Schema e RLS — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ligar o Supabase real ao protótipo "Bastidor": schema completo com RLS testada e login por magic link funcionando, substituindo nada da UI existente (que continua com dados mockados até a Fase 2).

**Architecture:** Supabase local (Postgres + Auth) via CLI/Docker, migrations SQL versionadas, suíte de testes de integração RLS em Vitest rodando como três usuários reais (dono, membro, estranho). No lado Next.js, três arquivos finos de acesso ao Supabase (`client.ts`, `server.ts`, `middleware.ts`) seguindo o padrão `@supabase/ssr`, mais as rotas `/login` e `/auth/callback`.

**Tech Stack:** Next.js 16 (App Router) + TypeScript + React 19 (já em uso), Supabase (Postgres/Auth), `@supabase/supabase-js`, `@supabase/ssr`, Vitest, Supabase CLI + Docker Desktop (ambiente local).

**Spec:** `docs/superpowers/specs/2026-08-18-gestao-conteudo-design.md`

## Global Constraints

- Interface 100% em pt-BR — inclusive nomes de função SQL, mensagens, variáveis de domínio (`nome`, `titulo`, `sair`, etc.).
- RLS habilitada em **todas** as tabelas, sem exceção (seção 4 da spec).
- Autenticação só por magic link (OTP por e-mail) — sem senha, sem tela de cadastro separada.
- Modelo híbrido de acesso: leitura de página em Server Components/Server Actions; RLS é a linha de defesa real, não a UI.
- `channels.owner_id` também ganha uma linha em `channel_members` com papel `owner` — uma única checagem de pertencimento cobre tudo (seção 3 da spec).
- Não usar shadcn/ui: o protótipo já define um sistema de design próprio em `app/globals.css` (tokens `--color-*`, classes `mono-etiqueta`, fontes `--font-display/sans/mono`). Toda tela nova segue esses tokens.
- Testes de RLS rodam contra Supabase **local** (Docker), como três usuários distintos — é o teste mais importante do projeto (seção 8 da spec).

---

## Task 1: Bootstrap — git, dependências, Supabase CLI local

**Files:**
- Create: `.git` (repo na raiz `Gerenciador de Conteudo/`)
- Modify: `prototipo/package.json` (novas dependências)
- Create: `prototipo/supabase/config.toml` (via `supabase init`)
- Create: `prototipo/.env.local.example`
- Create: `prototipo/.env.test.example`

**Interfaces:**
- Produces: instância Supabase local rodando em `http://127.0.0.1:54321`, com Inbucket (captura de e-mail local) em `http://127.0.0.1:54324`, chaves `anon` e `service_role` disponíveis via `supabase status`.

- [ ] **Step 1: Inicializar o repositório git na raiz do projeto**

```bash
cd "/c/Users/Usuario/Documents/Gerenciador de Conteudo"
git init
git add docs prototipo
git commit -m "chore: estado inicial (spec de design + protótipo visual)"
```

- [ ] **Step 2: Confirmar Docker Desktop rodando**

```bash
docker info
```

Expected: sem erro de conexão (se der erro, Docker Desktop precisa estar aberto antes de continuar).

- [ ] **Step 3: Instalar dependências do Supabase no protótipo**

```bash
cd "/c/Users/Usuario/Documents/Gerenciador de Conteudo/prototipo"
npm install @supabase/supabase-js @supabase/ssr
npm install -D vitest dotenv
```

- [ ] **Step 4: Inicializar o projeto Supabase local**

```bash
npx supabase init
npx supabase start
```

Expected: ao final, o terminal imprime `API URL`, `anon key` e `service_role key`. Guarde esses três valores — são usados nos próximos steps.

- [ ] **Step 5: Criar os arquivos de ambiente**

Crie `prototipo/.env.local.example` (rastreado no git, sem segredos reais):

```
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_ANON_KEY=cole-a-anon-key-aqui
NEXT_PUBLIC_URL=http://localhost:3000
```

Copie para `prototipo/.env.local` (ignorado pelo git via `.env*` no `.gitignore` existente) e preencha com os valores reais impressos no Step 4.

Crie `prototipo/.env.test.example` (rastreado):

```
SUPABASE_URL=http://127.0.0.1:54321
SUPABASE_ANON_KEY=cole-a-anon-key-aqui
SUPABASE_SERVICE_ROLE_KEY=cole-a-service-role-key-aqui
```

Copie para `prototipo/.env.test.local` (ignorado) e preencha com os mesmos valores.

- [ ] **Step 6: Commit**

```bash
git add prototipo/package.json prototipo/package-lock.json prototipo/supabase/config.toml prototipo/.env.local.example prototipo/.env.test.example prototipo/.gitignore
git commit -m "chore: adiciona Supabase CLI local e dependências de auth"
```

---

## Task 2: Schema completo (sem RLS ainda)

**Files:**
- Create: `prototipo/supabase/migrations/0001_schema.sql`
- Create: `prototipo/vitest.config.ts`
- Create: `prototipo/tests/setup.ts`
- Test: `prototipo/tests/schema.smoke.test.ts`

**Interfaces:**
- Produces: tabelas `profiles`, `channels`, `channel_members`, `content_types`, `contents`, `attachments`, `comments`, `invites`; funções `public.lidar_novo_usuario()`, `public.adicionar_dono_como_membro()`, `public.tocar_updated_at()`.
- Consumes: nenhuma (primeira migration).

- [ ] **Step 1: Configurar Vitest**

Crie `prototipo/vitest.config.ts`:

```ts
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    setupFiles: ["./tests/setup.ts"],
    testTimeout: 15000,
  },
});
```

Crie `prototipo/tests/setup.ts`:

```ts
import { config } from "dotenv";

config({ path: ".env.test.local" });
```

Adicione o script em `prototipo/package.json` → `"scripts"`:

```json
"test": "vitest run"
```

- [ ] **Step 2: Escrever o teste de fumaça do schema (vai falhar)**

Crie `prototipo/tests/schema.smoke.test.ts`:

```ts
import { createClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

const admin = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const TABELAS = [
  "profiles",
  "channels",
  "channel_members",
  "content_types",
  "contents",
  "attachments",
  "comments",
  "invites",
] as const;

describe("schema: todas as tabelas existem e aceitam select vazio", () => {
  it.each(TABELAS)("%s", async (tabela) => {
    const { error } = await admin.from(tabela).select("*").limit(1);
    expect(error).toBeNull();
  });
});
```

- [ ] **Step 3: Rodar o teste e confirmar que falha**

```bash
npm test
```

Expected: FAIL em todas as tabelas com erro `relation "public.<tabela>" does not exist`.

- [ ] **Step 4: Escrever a migration do schema**

Crie `prototipo/supabase/migrations/0001_schema.sql`:

```sql
-- profiles: espelha auth.users, populada por trigger no cadastro
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nome text,
  avatar_url text,
  created_at timestamptz not null default now()
);

create function public.lidar_novo_usuario()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, nome)
  values (new.id, coalesce(new.raw_user_meta_data->>'nome', split_part(new.email, '@', 1)));
  return new;
end;
$$;

create trigger ao_criar_usuario
  after insert on auth.users
  for each row execute function public.lidar_novo_usuario();

-- channels
create table public.channels (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id),
  nome text not null,
  plataforma text not null,
  icone_url text,
  created_at timestamptz not null default now()
);

-- channel_members: o dono também tem uma linha aqui (papel 'owner'),
-- garantida pelo trigger abaixo — uma única checagem de pertencimento
-- cobre canal, conteúdos, comentários e anexos.
create table public.channel_members (
  channel_id uuid not null references public.channels(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  papel text not null check (papel in ('owner', 'member')),
  created_at timestamptz not null default now(),
  primary key (channel_id, user_id)
);

create function public.adicionar_dono_como_membro()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.channel_members (channel_id, user_id, papel)
  values (new.id, new.owner_id, 'owner');
  return new;
end;
$$;

create trigger ao_criar_canal
  after insert on public.channels
  for each row execute function public.adicionar_dono_como_membro();

-- content_types
create table public.content_types (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references public.channels(id) on delete cascade,
  nome text not null,
  ordem int not null default 0,
  created_at timestamptz not null default now()
);

-- contents: o card que evolui de ideia a publicado; ideia e roteiro
-- não são entidades separadas.
create table public.contents (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references public.channels(id) on delete cascade,
  content_type_id uuid references public.content_types(id) on delete set null,
  titulo text not null,
  notas text,
  roteiro text,
  status text not null default 'ideia'
    check (status in ('ideia', 'roteiro', 'edicao', 'pronto', 'publicado')),
  publicar_em timestamptz,
  posicao numeric not null,
  criado_por uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index contents_kanban_idx on public.contents (channel_id, status, posicao);
create index contents_calendario_idx on public.contents (channel_id, publicar_em);

create function public.tocar_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger contents_updated_at
  before update on public.contents
  for each row execute function public.tocar_updated_at();

-- attachments: imagens e links de referência na mesma tabela
create table public.attachments (
  id uuid primary key default gen_random_uuid(),
  content_id uuid not null references public.contents(id) on delete cascade,
  tipo text not null check (tipo in ('imagem', 'link')),
  url text not null,
  nome text,
  criado_por uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

-- comments
create table public.comments (
  id uuid primary key default gen_random_uuid(),
  content_id uuid not null references public.contents(id) on delete cascade,
  autor_id uuid not null references public.profiles(id),
  texto text not null,
  created_at timestamptz not null default now()
);

-- invites: link reutilizável por canal, validade 7 dias, revogável
create table public.invites (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references public.channels(id) on delete cascade,
  token text not null unique,
  criado_por uuid not null references public.profiles(id),
  expira_em timestamptz not null,
  revogado_em timestamptz,
  created_at timestamptz not null default now()
);

-- Supabase hospedado concede estes privilégios automaticamente quando uma
-- tabela é criada pelo Studio/editor SQL; migrations puras via CLI não
-- herdam isso e precisam declarar explicitamente. Sem RLS ainda habilitada
-- (Tasks 3-5), então isso NÃO abre acesso de leitura/escrita — só torna as
-- tabelas visíveis para o client service_role usado nos testes. Depois que
-- `enable row level security` entrar em cada tabela, uma tabela com RLS
-- habilitada e sem política nega todas as linhas por padrão mesmo com este
-- GRANT — a barreira de segurança real continua sendo a RLS, testada nas
-- Tasks 3-5.
grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete on all tables in schema public
  to anon, authenticated, service_role;
alter default privileges in schema public
  grant select, insert, update, delete on tables
  to anon, authenticated, service_role;
```

- [ ] **Step 5: Aplicar a migration e rodar o teste de novo**

```bash
npx supabase db reset
npm test
```

Expected: PASS nas 8 tabelas. `supabase db reset` reaplica todas as migrations do zero contra o banco local — é o comando a rodar sempre que uma migration nova for adicionada.

- [ ] **Step 6: Commit**

```bash
git add prototipo/supabase/migrations/0001_schema.sql prototipo/vitest.config.ts prototipo/tests/setup.ts prototipo/tests/schema.smoke.test.ts prototipo/package.json
git commit -m "feat: schema completo do banco (sem RLS ainda)"
```

---

## Task 3: RLS de profiles, channels e channel_members

**Files:**
- Create: `prototipo/supabase/migrations/0002_rls_canais.sql`
- Create: `prototipo/tests/rls/helpers.ts`
- Test: `prototipo/tests/rls/channels.test.ts`

**Interfaces:**
- Consumes: tabelas da Task 2.
- Produces: função `public.e_membro(canal uuid) returns boolean`; helpers de teste `admin`, `criarUsuarioDeTeste(email)`, `limparUsuario(id)` reaproveitados pelas próximas tasks de RLS.

- [ ] **Step 1: Escrever os helpers de teste**

Crie `prototipo/tests/rls/helpers.ts`:

```ts
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const URL = process.env.SUPABASE_URL!;
const ANON_KEY = process.env.SUPABASE_ANON_KEY!;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const SENHA_DE_TESTE = "senha-de-teste-123";

export const admin = createClient(URL, SERVICE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

export type UsuarioDeTeste = { id: string; cliente: SupabaseClient };

export async function criarUsuarioDeTeste(email: string): Promise<UsuarioDeTeste> {
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: SENHA_DE_TESTE,
    email_confirm: true,
  });
  if (error) throw error;

  const cliente = createClient(URL, ANON_KEY);
  const { error: erroLogin } = await cliente.auth.signInWithPassword({
    email,
    password: SENHA_DE_TESTE,
  });
  if (erroLogin) throw erroLogin;

  return { id: data.user!.id, cliente };
}

export async function limparUsuario(id: string) {
  await admin.auth.admin.deleteUser(id);
}
```

- [ ] **Step 2: Escrever o teste de RLS de channels/channel_members/profiles (vai falhar)**

Crie `prototipo/tests/rls/channels.test.ts`:

```ts
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, criarUsuarioDeTeste, limparUsuario, type UsuarioDeTeste } from "./helpers";

describe("RLS: profiles, channels, channel_members", () => {
  let dono: UsuarioDeTeste;
  let membro: UsuarioDeTeste;
  let estranho: UsuarioDeTeste;
  let canalId: string;

  beforeAll(async () => {
    const sufixo = Date.now();
    dono = await criarUsuarioDeTeste(`dono-${sufixo}@teste.com`);
    membro = await criarUsuarioDeTeste(`membro-${sufixo}@teste.com`);
    estranho = await criarUsuarioDeTeste(`estranho-${sufixo}@teste.com`);

    const { data, error } = await dono.cliente
      .from("channels")
      .insert({ owner_id: dono.id, nome: "Canal de teste", plataforma: "YouTube" })
      .select()
      .single();
    if (error) throw error;
    canalId = data.id;

    const { error: erroMembro } = await admin
      .from("channel_members")
      .insert({ channel_id: canalId, user_id: membro.id, papel: "member" });
    if (erroMembro) throw erroMembro;
  });

  afterAll(async () => {
    await admin.from("channels").delete().eq("id", canalId);
    await limparUsuario(dono.id);
    await limparUsuario(membro.id);
    await limparUsuario(estranho.id);
  });

  it("o cadastro cria um profile automaticamente", async () => {
    const { data, error } = await admin.from("profiles").select("id").eq("id", dono.id).single();
    expect(error).toBeNull();
    expect(data?.id).toBe(dono.id);
  });

  it("o dono é inserido automaticamente como membro com papel owner", async () => {
    const { data, error } = await admin
      .from("channel_members")
      .select("papel")
      .eq("channel_id", canalId)
      .eq("user_id", dono.id)
      .single();
    expect(error).toBeNull();
    expect(data?.papel).toBe("owner");
  });

  it("dono e membro leem o canal; estranho não vê nada", async () => {
    const { data: doDono } = await dono.cliente.from("channels").select("id").eq("id", canalId);
    const { data: doMembro } = await membro.cliente.from("channels").select("id").eq("id", canalId);
    const { data: doEstranho } = await estranho.cliente.from("channels").select("id").eq("id", canalId);

    expect(doDono).toHaveLength(1);
    expect(doMembro).toHaveLength(1);
    expect(doEstranho).toHaveLength(0);
  });

  it("membro consegue atualizar o canal; estranho não consegue excluir", async () => {
    const { error: erroAtualizar } = await membro.cliente
      .from("channels")
      .update({ nome: "Canal renomeado pelo membro" })
      .eq("id", canalId);
    expect(erroAtualizar).toBeNull();

    const { error: erroExcluir } = await estranho.cliente.from("channels").delete().eq("id", canalId);
    expect(erroExcluir).toBeNull(); // RLS filtra a linha, não levanta erro

    const { data: aindaExiste } = await admin.from("channels").select("id").eq("id", canalId).single();
    expect(aindaExiste).not.toBeNull();
  });

  it("só o dono pode excluir o canal", async () => {
    const { error } = await membro.cliente.from("channels").delete().eq("id", canalId);
    expect(error).toBeNull();

    const { data: aindaExiste } = await admin.from("channels").select("id").eq("id", canalId).single();
    expect(aindaExiste).not.toBeNull(); // membro não é dono: RLS não excluiu
  });

  it("estranho não consegue se auto-adicionar em channel_members", async () => {
    const { error } = await estranho.cliente
      .from("channel_members")
      .insert({ channel_id: canalId, user_id: estranho.id, papel: "member" });
    expect(error).not.toBeNull();
  });

  it("membro vê o profile do dono (compartilham canal); estranho não vê o profile do dono", async () => {
    const { data: viaMembro } = await membro.cliente.from("profiles").select("id").eq("id", dono.id);
    const { data: viaEstranho } = await estranho.cliente.from("profiles").select("id").eq("id", dono.id);

    expect(viaMembro).toHaveLength(1);
    expect(viaEstranho).toHaveLength(0);
  });
});
```

- [ ] **Step 3: Rodar e confirmar falha**

```bash
npm test -- tests/rls/channels.test.ts
```

Expected: FAIL — sem RLS habilitada, `estranho` consegue ler tudo (o teste "dono e membro leem... estranho não vê nada" falha porque `doEstranho` não está vazio).

- [ ] **Step 4: Escrever a migration de RLS**

Crie `prototipo/supabase/migrations/0002_rls_canais.sql`:

```sql
alter table public.profiles enable row level security;
alter table public.channels enable row level security;
alter table public.channel_members enable row level security;

-- Função central de checagem de pertencimento. SECURITY DEFINER é
-- obrigatório: sem ela, a política de channel_members consultaria a
-- própria tabela e o Postgres entraria em recursão infinita.
create function public.e_membro(canal uuid) returns boolean
language sql security definer stable as $$
  select exists (
    select 1 from public.channel_members
    where channel_id = canal and user_id = auth.uid()
  );
$$;

-- profiles
create policy profiles_leitura on public.profiles for select using (
  id = auth.uid()
  or exists (
    select 1 from public.channel_members cm1
    join public.channel_members cm2 on cm1.channel_id = cm2.channel_id
    where cm1.user_id = auth.uid() and cm2.user_id = profiles.id
  )
);

create policy profiles_escrita on public.profiles for update using (id = auth.uid());

-- channels
-- "owner_id = auth.uid()" está OR'ed aqui (e não só e_membro(id)) porque em
-- "insert ... returning" o Postgres reavalia a política de SELECT contra a
-- linha recém-criada ANTES do trigger ao_criar_canal (Task 2) inserir a
-- linha do dono em channel_members — sem essa cláusula, o próprio dono
-- levaria "new row violates row-level security policy" ao criar um canal.
-- Não amplia o acesso: o dono sempre acaba sendo membro (garantido pelo
-- trigger), isso só remove a dependência de timing entre o INSERT e o
-- AFTER INSERT trigger.
create policy channels_leitura on public.channels for select using (
  owner_id = auth.uid() or public.e_membro(id)
);
create policy channels_insercao on public.channels for insert with check (owner_id = auth.uid());
create policy channels_atualizacao on public.channels for update using (public.e_membro(id));
create policy channels_exclusao on public.channels for delete using (owner_id = auth.uid());

-- channels_atualizacao não tem "with check" próprio, então o Postgres usa o
-- mesmo "using" (e_membro(id)) para validar a linha nova — isso por si só
-- permitiria que qualquer membro fizesse UPDATE channels SET owner_id =
-- <o próprio id> e assumisse a posse do canal (e_membro continua
-- verdadeiro após a troca, então a política não barra). Esse trigger fecha
-- essa brecha: só quem já é o dono atual pode alterar owner_id.
create function public.impedir_transferencia_de_dono() returns trigger
language plpgsql as $$
begin
  if new.owner_id is distinct from old.owner_id and auth.uid() is distinct from old.owner_id then
    raise exception 'somente o dono atual do canal pode transferir a posse';
  end if;
  return new;
end;
$$;

create trigger antes_atualizar_canal
  before update on public.channels
  for each row execute function public.impedir_transferencia_de_dono();

-- channel_members
create policy channel_members_leitura on public.channel_members for select using (public.e_membro(channel_id));

create policy channel_members_insercao on public.channel_members for insert with check (
  exists (select 1 from public.channels where id = channel_id and owner_id = auth.uid())
);

create policy channel_members_exclusao on public.channel_members for delete using (
  exists (select 1 from public.channels where id = channel_id and owner_id = auth.uid())
);
```

- [ ] **Step 5: Aplicar e rodar de novo**

```bash
npx supabase db reset
npm test -- tests/rls/channels.test.ts
```

Expected: PASS em todos os casos.

- [ ] **Step 6: Commit**

```bash
git add prototipo/supabase/migrations/0002_rls_canais.sql prototipo/tests/rls/helpers.ts prototipo/tests/rls/channels.test.ts
git commit -m "feat: RLS de profiles, channels e channel_members com testes"
```

---

## Task 4: RLS de content_types, contents, attachments e comments

**Files:**
- Create: `prototipo/supabase/migrations/0003_rls_conteudo.sql`
- Test: `prototipo/tests/rls/conteudo.test.ts`

**Interfaces:**
- Consumes: `e_membro`, `criarUsuarioDeTeste`, `admin`, `limparUsuario` (Task 3).
- Produces: nenhuma interface nova consumida por tasks futuras (tabelas terminais de RLS).

- [ ] **Step 1: Escrever o teste (vai falhar)**

Crie `prototipo/tests/rls/conteudo.test.ts`:

```ts
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, criarUsuarioDeTeste, limparUsuario, type UsuarioDeTeste } from "./helpers";

describe("RLS: content_types, contents, attachments, comments", () => {
  let membro: UsuarioDeTeste;
  let estranho: UsuarioDeTeste;
  let canalId: string;
  let contentTypeId: string;
  let contentId: string;

  beforeAll(async () => {
    const sufixo = Date.now();
    const dono = await criarUsuarioDeTeste(`dono-${sufixo}@teste.com`);
    membro = await criarUsuarioDeTeste(`membro-${sufixo}@teste.com`);
    estranho = await criarUsuarioDeTeste(`estranho-${sufixo}@teste.com`);

    const { data: canal, error: erroCanal } = await dono.cliente
      .from("channels")
      .insert({ owner_id: dono.id, nome: "Canal de conteúdo", plataforma: "YouTube" })
      .select()
      .single();
    if (erroCanal) throw erroCanal;
    canalId = canal.id;

    await admin.from("channel_members").insert({ channel_id: canalId, user_id: membro.id, papel: "member" });

    const { data: tipo, error: erroTipo } = await membro.cliente
      .from("content_types")
      .insert({ channel_id: canalId, nome: "Vídeo longo", ordem: 0 })
      .select()
      .single();
    if (erroTipo) throw erroTipo;
    contentTypeId = tipo.id;

    const { data: conteudo, error: erroConteudo } = await membro.cliente
      .from("contents")
      .insert({
        channel_id: canalId,
        content_type_id: contentTypeId,
        titulo: "Card de teste",
        status: "ideia",
        posicao: 0,
        criado_por: membro.id,
      })
      .select()
      .single();
    if (erroConteudo) throw erroConteudo;
    contentId = conteudo.id;
  });

  afterAll(async () => {
    await admin.from("channels").delete().eq("id", canalId);
    await limparUsuario(membro.id);
    await limparUsuario(estranho.id);
  });

  it("membro lê content_types e contents; estranho não vê nenhum dos dois", async () => {
    const { data: tiposMembro } = await membro.cliente.from("content_types").select("id").eq("channel_id", canalId);
    const { data: tiposEstranho } = await estranho.cliente.from("content_types").select("id").eq("channel_id", canalId);
    const { data: cardsMembro } = await membro.cliente.from("contents").select("id").eq("channel_id", canalId);
    const { data: cardsEstranho } = await estranho.cliente.from("contents").select("id").eq("channel_id", canalId);

    expect(tiposMembro).toHaveLength(1);
    expect(tiposEstranho).toHaveLength(0);
    expect(cardsMembro).toHaveLength(1);
    expect(cardsEstranho).toHaveLength(0);
  });

  it("estranho não consegue criar conteúdo no canal alheio", async () => {
    const { error } = await estranho.cliente
      .from("contents")
      .insert({ channel_id: canalId, titulo: "Invasão", status: "ideia", posicao: 1, criado_por: estranho.id });
    expect(error).not.toBeNull();
  });

  it("attachments e comments seguem o pertencimento do conteúdo-pai", async () => {
    const { error: erroAnexoMembro } = await membro.cliente
      .from("attachments")
      .insert({ content_id: contentId, tipo: "link", url: "https://exemplo.com", criado_por: membro.id });
    expect(erroAnexoMembro).toBeNull();

    const { error: erroAnexoEstranho } = await estranho.cliente
      .from("attachments")
      .insert({ content_id: contentId, tipo: "link", url: "https://exemplo.com", criado_por: estranho.id });
    expect(erroAnexoEstranho).not.toBeNull();

    const { data: anexosEstranho } = await estranho.cliente.from("attachments").select("id").eq("content_id", contentId);
    expect(anexosEstranho).toHaveLength(0);

    const { error: erroComentarioMembro } = await membro.cliente
      .from("comments")
      .insert({ content_id: contentId, texto: "Comentário do membro", autor_id: membro.id });
    expect(erroComentarioMembro).toBeNull();

    const { data: comentariosEstranho } = await estranho.cliente.from("comments").select("id").eq("content_id", contentId);
    expect(comentariosEstranho).toHaveLength(0);
  });

  it("só o autor do comentário pode editar ou excluir", async () => {
    const { data: comentario } = await membro.cliente
      .from("comments")
      .insert({ content_id: contentId, texto: "Editável só pelo autor", autor_id: membro.id })
      .select()
      .single();

    const { error: erroEdicaoEstranho } = await estranho.cliente
      .from("comments")
      .update({ texto: "tentativa de invasão" })
      .eq("id", comentario!.id);
    expect(erroEdicaoEstranho).toBeNull(); // RLS filtra, não levanta erro

    const { data: continuaIgual } = await admin.from("comments").select("texto").eq("id", comentario!.id).single();
    expect(continuaIgual?.texto).toBe("Editável só pelo autor");
  });
});
```

- [ ] **Step 2: Rodar e confirmar falha**

```bash
npm test -- tests/rls/conteudo.test.ts
```

Expected: FAIL — sem RLS, `estranho` lê e escreve livremente.

- [ ] **Step 3: Escrever a migration**

Crie `prototipo/supabase/migrations/0003_rls_conteudo.sql`:

```sql
alter table public.content_types enable row level security;
alter table public.contents enable row level security;
alter table public.attachments enable row level security;
alter table public.comments enable row level security;

-- content_types
create policy content_types_leitura on public.content_types for select using (public.e_membro(channel_id));
create policy content_types_escrita on public.content_types for all
  using (public.e_membro(channel_id)) with check (public.e_membro(channel_id));

-- contents
create policy contents_leitura on public.contents for select using (public.e_membro(channel_id));
create policy contents_escrita on public.contents for all
  using (public.e_membro(channel_id)) with check (public.e_membro(channel_id));

-- attachments: pertencimento via canal do conteúdo-pai
create policy attachments_leitura on public.attachments for select using (
  exists (
    select 1 from public.contents
    where contents.id = attachments.content_id and public.e_membro(contents.channel_id)
  )
);

create policy attachments_escrita on public.attachments for all using (
  exists (
    select 1 from public.contents
    where contents.id = attachments.content_id and public.e_membro(contents.channel_id)
  )
) with check (
  exists (
    select 1 from public.contents
    where contents.id = attachments.content_id and public.e_membro(contents.channel_id)
  )
);

-- comments: leitura e inserção por qualquer membro; edição/exclusão só pelo autor
create policy comments_leitura on public.comments for select using (
  exists (
    select 1 from public.contents
    where contents.id = comments.content_id and public.e_membro(contents.channel_id)
  )
);

create policy comments_insercao on public.comments for insert with check (
  autor_id = auth.uid()
  and exists (
    select 1 from public.contents
    where contents.id = comments.content_id and public.e_membro(contents.channel_id)
  )
);

-- comments_atualizacao: o brief original só tinha "using (autor_id =
-- auth.uid())" e nenhum "with check" próprio. O "with check" abaixo
-- (espelhando comments_insercao) é OBRIGATÓRIO — não remover. Sem este
-- "with check", o Postgres reaproveita o "using" (autor_id = auth.uid())
-- também para validar a linha nova de um UPDATE, o que por si só não
-- impede o autor de reatribuir "content_id" para um conteúdo de um canal
-- ao qual ele não pertence (mesma classe de brecha do Task 3: UPDATE sem
-- "with check" próprio herdando um "using" incompleto).
--
-- Não dependa de nenhuma proteção implícita vinda de comments_leitura: não
-- temos evidência conclusiva de que o Postgres reforça a política de
-- SELECT sobre a linha nova em um UPDATE puro (sem RETURNING) — os testes
-- feitos via PostgREST (supabase-js) não isolam esse caso, porque o
-- PostgREST envolve UPDATEs em um CTE com RETURNING internamente mesmo sem
-- .select() no cliente, para calcular a contagem de linhas afetadas. Este
-- "with check" é a única garantia que este código de fato depende dela.
create policy comments_atualizacao on public.comments for update using (autor_id = auth.uid())
  with check (
    autor_id = auth.uid()
    and exists (
      select 1 from public.contents
      where contents.id = comments.content_id and public.e_membro(contents.channel_id)
    )
  );

create policy comments_exclusao on public.comments for delete using (autor_id = auth.uid());
```

- [ ] **Step 4: Aplicar e rodar de novo**

```bash
npx supabase db reset
npm test -- tests/rls/conteudo.test.ts
```

Expected: PASS em todos os casos.

- [ ] **Step 5: Commit**

```bash
git add prototipo/supabase/migrations/0003_rls_conteudo.sql prototipo/tests/rls/conteudo.test.ts
git commit -m "feat: RLS de content_types, contents, attachments e comments com testes"
```

---

## Task 5: invites e aceitar_convite

**Files:**
- Create: `prototipo/supabase/migrations/0004_convites.sql`
- Test: `prototipo/tests/rls/convites.test.ts`

**Interfaces:**
- Consumes: `e_membro`, `criarUsuarioDeTeste`, `admin`, `limparUsuario` (Task 3).
- Produces: função `public.aceitar_convite(token text) returns uuid` — usada depois pela rota `/auth/callback` (Task 8) e futuramente por `/convite/[token]` (Fase 5).

- [ ] **Step 1: Escrever o teste (vai falhar)**

Crie `prototipo/tests/rls/convites.test.ts`:

```ts
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, criarUsuarioDeTeste, limparUsuario, type UsuarioDeTeste } from "./helpers";

function tokenAleatorio() {
  return `tok_${Math.random().toString(36).slice(2)}${Date.now()}`;
}

describe("RLS + função: invites e aceitar_convite", () => {
  let dono: UsuarioDeTeste;
  let convidado: UsuarioDeTeste;
  let estranho: UsuarioDeTeste;
  let canalId: string;

  beforeAll(async () => {
    const sufixo = Date.now();
    dono = await criarUsuarioDeTeste(`dono-${sufixo}@teste.com`);
    convidado = await criarUsuarioDeTeste(`convidado-${sufixo}@teste.com`);
    estranho = await criarUsuarioDeTeste(`estranho-${sufixo}@teste.com`);

    const { data: canal, error } = await dono.cliente
      .from("channels")
      .insert({ owner_id: dono.id, nome: "Canal com convite", plataforma: "Podcast" })
      .select()
      .single();
    if (error) throw error;
    canalId = canal.id;
  });

  afterAll(async () => {
    await admin.from("channels").delete().eq("id", canalId);
    await limparUsuario(dono.id);
    await limparUsuario(convidado.id);
    await limparUsuario(estranho.id);
  });

  it("só o dono lê e cria invites do canal", async () => {
    const token = tokenAleatorio();
    const { error: erroCriar } = await estranho.cliente
      .from("invites")
      .insert({ channel_id: canalId, token, criado_por: estranho.id, expira_em: new Date(Date.now() + 6.048e8).toISOString() });
    expect(erroCriar).not.toBeNull();

    const { error: erroCriarDono } = await dono.cliente
      .from("invites")
      .insert({ channel_id: canalId, token, criado_por: dono.id, expira_em: new Date(Date.now() + 6.048e8).toISOString() });
    expect(erroCriarDono).toBeNull();

    const { data: leituraEstranho } = await estranho.cliente.from("invites").select("id").eq("channel_id", canalId);
    expect(leituraEstranho).toHaveLength(0);
  });

  it("token válido: aceitar_convite adiciona o usuário como member e devolve o channel_id", async () => {
    const token = tokenAleatorio();
    await admin.from("invites").insert({
      channel_id: canalId,
      token,
      criado_por: dono.id,
      expira_em: new Date(Date.now() + 6.048e8).toISOString(),
    });

    const { data, error } = await convidado.cliente.rpc("aceitar_convite", { token });
    expect(error).toBeNull();
    expect(data).toBe(canalId);

    const { data: membro } = await admin
      .from("channel_members")
      .select("papel")
      .eq("channel_id", canalId)
      .eq("user_id", convidado.id)
      .single();
    expect(membro?.papel).toBe("member");
  });

  it("token repetido é idempotente: não duplica a linha nem lança erro", async () => {
    const token = tokenAleatorio();
    await admin.from("invites").insert({
      channel_id: canalId,
      token,
      criado_por: dono.id,
      expira_em: new Date(Date.now() + 6.048e8).toISOString(),
    });

    await convidado.cliente.rpc("aceitar_convite", { token });
    const { error } = await convidado.cliente.rpc("aceitar_convite", { token });
    expect(error).toBeNull();

    const { count } = await admin
      .from("channel_members")
      .select("*", { count: "exact", head: true })
      .eq("channel_id", canalId)
      .eq("user_id", convidado.id);
    expect(count).toBe(1);
  });

  it("token expirado é rejeitado", async () => {
    const token = tokenAleatorio();
    await admin.from("invites").insert({
      channel_id: canalId,
      token,
      criado_por: dono.id,
      expira_em: new Date(Date.now() - 1000).toISOString(),
    });

    const { error } = await estranho.cliente.rpc("aceitar_convite", { token });
    expect(error).not.toBeNull();
  });

  it("token revogado é rejeitado", async () => {
    const token = tokenAleatorio();
    await admin.from("invites").insert({
      channel_id: canalId,
      token,
      criado_por: dono.id,
      expira_em: new Date(Date.now() + 6.048e8).toISOString(),
      revogado_em: new Date().toISOString(),
    });

    const { error } = await estranho.cliente.rpc("aceitar_convite", { token });
    expect(error).not.toBeNull();
  });

  it("token inexistente é rejeitado", async () => {
    const { error } = await estranho.cliente.rpc("aceitar_convite", { token: "token-que-nao-existe" });
    expect(error).not.toBeNull();
  });
});
```

- [ ] **Step 2: Rodar e confirmar falha**

```bash
npm test -- tests/rls/convites.test.ts
```

Expected: FAIL — tabela `invites` sem RLS e função `aceitar_convite` inexistente (erro `function public.aceitar_convite(...) does not exist` nos testes de RPC).

- [ ] **Step 3: Escrever a migration**

Crie `prototipo/supabase/migrations/0004_convites.sql`:

```sql
alter table public.invites enable row level security;

create policy invites_leitura on public.invites for select using (
  exists (select 1 from public.channels where id = invites.channel_id and owner_id = auth.uid())
);

create policy invites_escrita on public.invites for all using (
  exists (select 1 from public.channels where id = invites.channel_id and owner_id = auth.uid())
) with check (
  exists (select 1 from public.channels where id = invites.channel_id and owner_id = auth.uid())
);

-- Resgate de convite: única exceção do sistema que escreve fora do RLS.
-- Quem clica no link ainda não é membro, então nenhuma política o
-- deixaria entrar — daí o SECURITY DEFINER, de propósito e isolado.
create function public.aceitar_convite(token text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  convite public.invites;
begin
  select * into convite from public.invites where invites.token = aceitar_convite.token;

  if convite is null then
    raise exception 'convite_invalido';
  end if;
  if convite.revogado_em is not null then
    raise exception 'convite_revogado';
  end if;
  if convite.expira_em < now() then
    raise exception 'convite_expirado';
  end if;

  insert into public.channel_members (channel_id, user_id, papel)
  values (convite.channel_id, auth.uid(), 'member')
  on conflict (channel_id, user_id) do nothing;

  return convite.channel_id;
end;
$$;
```

- [ ] **Step 4: Aplicar e rodar de novo**

```bash
npx supabase db reset
npm test
```

Expected: PASS em toda a suíte (`schema.smoke.test.ts`, `channels.test.ts`, `conteudo.test.ts`, `convites.test.ts`).

- [ ] **Step 5: Commit**

```bash
git add prototipo/supabase/migrations/0004_convites.sql prototipo/tests/rls/convites.test.ts
git commit -m "feat: RLS de invites e função aceitar_convite com testes"
```

---

## Task 6: Clientes Supabase para o Next.js (browser, server, middleware)

**Files:**
- Create: `prototipo/lib/supabase/client.ts`
- Create: `prototipo/lib/supabase/server.ts`
- Create: `prototipo/middleware.ts`

**Interfaces:**
- Consumes: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (Task 1).
- Produces: `criarClienteNavegador()`, `criarClienteServidor()` — usados pelas Tasks 7–9 e por toda a Fase 2 em diante.

- [ ] **Step 1: Cliente de navegador**

Crie `prototipo/lib/supabase/client.ts`:

```ts
import { createBrowserClient } from "@supabase/ssr";

export function criarClienteNavegador() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
}
```

- [ ] **Step 2: Cliente de servidor**

Crie `prototipo/lib/supabase/server.ts`:

```ts
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

export async function criarClienteServidor() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (lista) => {
          try {
            lista.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
          } catch {
            // chamado a partir de um Server Component sem permissão de escrita;
            // o middleware (abaixo) garante o refresh da sessão nesse caso.
          }
        },
      },
    },
  );
}
```

- [ ] **Step 3: Middleware de proteção de rotas**

Crie `prototipo/middleware.ts`:

```ts
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const ROTAS_PUBLICAS = ["/login", "/auth/callback", "/convite"];

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (lista) => {
          lista.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          lista.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    },
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const rotaPublica = ROTAS_PUBLICAS.some((rota) => request.nextUrl.pathname.startsWith(rota));

  if (!user && !rotaPublica) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
```

- [ ] **Step 4: Verificação manual**

```bash
npm run dev
```

Abra `http://localhost:3000` no navegador. Expected: redireciona para `/login` (a rota ainda não existe — 404 esperado neste ponto; a Task 7 cria a página). Se o comportamento for outro (ex.: erro 500 sobre variável de ambiente ausente), confira `prototipo/.env.local`.

- [ ] **Step 5: Commit**

```bash
git add prototipo/lib/supabase/client.ts prototipo/lib/supabase/server.ts prototipo/middleware.ts
git commit -m "feat: clientes Supabase (navegador/servidor) e middleware de sessão"
```

---

## Task 7: Página de login (magic link)

**Files:**
- Create: `prototipo/lib/supabase/acoes.ts`
- Create: `prototipo/app/login/page.tsx`

**Interfaces:**
- Consumes: `criarClienteServidor()` (Task 6).
- Produces: `enviarLinkAcesso(email: string)`, `sair()` — `sair` é usado pela Task 9.

- [ ] **Step 1: Server actions de autenticação**

Crie `prototipo/lib/supabase/acoes.ts`:

```ts
"use server";

import { redirect } from "next/navigation";
import { criarClienteServidor } from "@/lib/supabase/server";

export async function enviarLinkAcesso(email: string) {
  const supabase = await criarClienteServidor();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      emailRedirectTo: `${process.env.NEXT_PUBLIC_URL}/auth/callback`,
    },
  });

  if (error) return { ok: false as const, erro: error.message };
  return { ok: true as const };
}

export async function sair() {
  const supabase = await criarClienteServidor();
  await supabase.auth.signOut();
  redirect("/login");
}
```

- [ ] **Step 2: Página de login**

Crie `prototipo/app/login/page.tsx`:

```tsx
"use client";

import { useState } from "react";
import { enviarLinkAcesso } from "@/lib/supabase/acoes";

export default function Login() {
  const [email, setEmail] = useState("");
  const [estado, setEstado] = useState<"ocioso" | "enviando" | "enviado" | "erro">("ocioso");
  const [erro, setErro] = useState("");

  async function aoEnviar(evento: React.FormEvent) {
    evento.preventDefault();
    setEstado("enviando");
    const resultado = await enviarLinkAcesso(email);
    if (resultado.ok) {
      setEstado("enviado");
    } else {
      setErro(resultado.erro);
      setEstado("erro");
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-papel px-5">
      <div className="w-full max-w-sm rounded-xl border border-linha bg-superficie p-7">
        <p className="mono-etiqueta">Bastidor</p>
        <h1 className="mt-1 font-display text-2xl font-extrabold tracking-tight">Entrar</h1>

        {estado === "enviado" ? (
          <p className="mt-5 text-sm text-tinta-2">
            Enviamos um link para <strong className="text-tinta">{email}</strong>. Clique nele para entrar.
          </p>
        ) : (
          <form onSubmit={aoEnviar} className="mt-5 flex flex-col gap-3">
            <input
              type="email"
              required
              placeholder="voce@email.com"
              value={email}
              onChange={(evento) => setEmail(evento.target.value)}
              className="rounded-lg border border-linha bg-papel px-3 py-2 text-sm outline-none focus-visible:border-acao"
            />
            <button
              type="submit"
              disabled={estado === "enviando"}
              className="rounded-lg bg-acao px-3 py-2 text-sm font-medium text-sobre-acao transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              {estado === "enviando" ? "Enviando..." : "Enviar link de acesso"}
            </button>
            {estado === "erro" && <p className="text-sm text-alerta">{erro}</p>}
          </form>
        )}
      </div>
    </div>
  );
}
```

- [ ] **Step 3: Verificação manual**

```bash
npm run dev
```

Abra `http://localhost:3000/login`, digite um e-mail e envie. Expected: tela muda para o estado "enviado" com a mensagem de confirmação. Abra `http://127.0.0.1:54324` (Inbucket) e confirme que o e-mail com o magic link chegou.

- [ ] **Step 4: Commit**

```bash
git add prototipo/lib/supabase/acoes.ts prototipo/app/login/page.tsx
git commit -m "feat: tela de login por magic link"
```

---

## Task 8: Callback de autenticação (troca de código por sessão + resgate de convite)

**Files:**
- Create: `prototipo/app/auth/callback/route.ts`

**Interfaces:**
- Consumes: `criarClienteServidor()` (Task 6), RPC `aceitar_convite` (Task 5).
- Produces: cookie `bastidor:convite` como contrato lido por esta rota — será escrito futuramente por `/convite/[token]` na Fase 5.

- [ ] **Step 1: Escrever a rota de callback**

Crie `prototipo/app/auth/callback/route.ts`:

```ts
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { criarClienteServidor } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");

  if (!code) {
    return NextResponse.redirect(`${origin}/login?erro=link_invalido`);
  }

  const supabase = await criarClienteServidor();
  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    return NextResponse.redirect(`${origin}/login?erro=link_invalido`);
  }

  const cookieStore = await cookies();
  const token = cookieStore.get("bastidor:convite")?.value;

  if (token) {
    cookieStore.delete("bastidor:convite");
    const { data: canalId, error: erroConvite } = await supabase.rpc("aceitar_convite", { token });
    if (!erroConvite && canalId) {
      return NextResponse.redirect(`${origin}/canal/${canalId}`);
    }
  }

  return NextResponse.redirect(`${origin}/`);
}
```

- [ ] **Step 2: Verificação manual**

Com o servidor rodando (`npm run dev`), repita o login em `/login`, abra o Inbucket (`http://127.0.0.1:54324`) e clique no link do e-mail mais recente. Expected: navegador é redirecionado para `http://localhost:3000/`, autenticado (sem token de convite pendente, cai no fallback `/`).

- [ ] **Step 3: Commit**

```bash
git add prototipo/app/auth/callback/route.ts
git commit -m "feat: callback de autenticação com resgate de convite pendente"
```

---

## Task 9: Sessão real na sidebar, logout e verificação ponta a ponta

**Files:**
- Modify: `prototipo/app/layout.tsx`
- Modify: `prototipo/components/Estrutura.tsx`

**Interfaces:**
- Consumes: `criarClienteServidor()` (Task 6), `sair()` (Task 7).

- [ ] **Step 1: Buscar o usuário autenticado no layout raiz**

Em `prototipo/app/layout.tsx`, troque a função por uma versão `async` que busca o usuário e passa o e-mail para `Estrutura`:

```tsx
import type { Metadata } from "next";
import { Bricolage_Grotesque, Instrument_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { Loja } from "@/lib/loja";
import Estrutura from "@/components/Estrutura";
import { criarClienteServidor } from "@/lib/supabase/server";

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
        <Loja>
          <Estrutura emailUsuario={user?.email ?? null}>{children}</Estrutura>
        </Loja>
      </body>
    </html>
  );
}
```

- [ ] **Step 2: Receber o e-mail e trocar o rodapé estático por sessão real + logout**

Em `prototipo/components/Estrutura.tsx`, ajuste a assinatura e o bloco final da sidebar:

```tsx
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Bell, CalendarRange, LayoutGrid, LogOut, Plus } from "lucide-react";
import { CANAIS, canalPorId, diasAte, useLoja } from "@/lib/loja";
import { sair } from "@/lib/supabase/acoes";
import PainelCard from "@/components/PainelCard";
import SeletorTema from "@/components/SeletorTema";

export default function Estrutura({
  children,
  emailUsuario,
}: {
  children: React.ReactNode;
  emailUsuario: string | null;
}) {
```

(mantém o corpo do componente igual até o rodapé da sidebar, trocando apenas este bloco:)

```tsx
        <div className="mt-auto flex items-center gap-2.5 px-2.5 pt-6">
          <span className="grid h-7 w-7 place-items-center rounded-full bg-tinta font-mono text-[10px] font-bold text-papel">
            {emailUsuario?.slice(0, 2).toUpperCase() ?? "??"}
          </span>
          <span className="min-w-0 flex-1 truncate text-sm text-tinta-2">{emailUsuario ?? "—"}</span>
          <form action={sair}>
            <button
              type="submit"
              aria-label="Sair"
              className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-tinta-3 transition-colors hover:bg-papel hover:text-tinta"
            >
              <LogOut size={15} />
            </button>
          </form>
        </div>
```

- [ ] **Step 3: Verificação manual ponta a ponta**

```bash
npm run dev
```

1. Abra `http://localhost:3000/` deslogado → espera redirecionar para `/login`.
2. Faça login com um e-mail de teste, clique no link no Inbucket.
3. Confirme que caiu no dashboard (`/`) e que a sidebar mostra o e-mail real (não mais "contatogg.cristofer" fixo).
4. Clique no botão de sair → espera voltar para `/login`.
5. Tente acessar `http://localhost:3000/` de novo → espera redirecionar para `/login` (sessão realmente encerrada).

- [ ] **Step 4: Rodar a suíte completa de testes uma última vez**

```bash
npm test
```

Expected: todos os testes de `tests/schema.smoke.test.ts` e `tests/rls/*.test.ts` em PASS.

- [ ] **Step 5: Commit**

```bash
git add prototipo/app/layout.tsx prototipo/components/Estrutura.tsx
git commit -m "feat: sessão real na sidebar com logout; fecha a Fase 1 (auth + schema + RLS)"
```

---

## Self-Review

**Cobertura da spec (Fase 1 = seção 9, item 1 — "Auth (magic link), schema completo, RLS com testes passando"):**
- Schema completo das 8 tabelas da seção 3 → Task 2.
- `e_membro()` e trigger dono-como-membro → Tasks 2–3.
- RLS de todas as tabelas da tabela da seção 4 → Tasks 3–5.
- `aceitar_convite` com os 4 cenários da seção 8 (válido, expirado, revogado, repetido) → Task 5.
- Tela `/login` da seção 6 → Task 7.
- `/auth/callback` com resgate de convite da seção 6 → Task 8.
- Modelo híbrido servidor/cliente e magic link da seção 2 → Tasks 6–9.
- Testes de RLS como "o teste mais importante do projeto" (seção 8), rodando como três usuários → Tasks 3–5.

**Fora de escopo desta fase, de propósito:** CRUD de canais pela UI, kanban real, editor de roteiro, anexos reais, comentários pela UI, `/convite/[token]`, `/canal/[id]/configuracoes`, calendário e sino ligados a dados reais — tudo isso é Fases 2–6, listadas na spec e ainda usando `lib/loja.tsx` (mock) até lá.
