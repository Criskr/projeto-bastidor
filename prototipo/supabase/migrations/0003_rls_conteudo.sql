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
