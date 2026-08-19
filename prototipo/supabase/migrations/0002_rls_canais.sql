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
