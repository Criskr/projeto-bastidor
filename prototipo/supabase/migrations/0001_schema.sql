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
