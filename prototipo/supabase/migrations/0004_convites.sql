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
--
-- "on conflict (channel_id, user_id) do nothing" garante idempotência
-- (Step 3 do brief: token repetido não duplica nem lança erro) porque
-- channel_members.primary key é exatamente (channel_id, user_id) — o par
-- que o insert abaixo usa como alvo do conflito (Task 1, 0001_schema.sql).
-- Sem essa PK como índice único correspondente, "on conflict" apontaria
-- para um índice inexistente e a função falharia com erro do Postgres, não
-- silenciaria a repetição.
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
