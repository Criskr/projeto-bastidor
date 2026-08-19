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
-- auth.uid())" e nenhum "with check" próprio. Investigamos a mesma classe
-- de brecha do Task 3 (UPDATE sem "with check" reaproveitando o "using"):
-- o autor poderia tentar UPDATE comments SET content_id = <content de
-- canal alheio> para "sequestrar" o comentário para um card fora de
-- qualquer canal em que seja membro, já que o "using" reaproveitado só
-- checa autor_id.
--
-- Verificado empiricamente (psql direto, sem RETURNING, então não é um
-- artefato do RETURNING do PostgREST): com a política literal do brief,
-- essa tentativa já falha com "new row violates row-level security policy
-- for table comments". O motivo: o Postgres reavalia a linha nova de um
-- UPDATE também contra a política de SELECT da tabela (comments_leitura),
-- não só contra a de UPDATE — confirmado ao afrouxar comments_leitura para
-- "using (true)" nesse mesmo cenário, quando a reatribuição passou a ser
-- aceita. Como comments_leitura exige pertencimento do content_id ao canal
-- do usuário, a reatribuição para um content de canal alheio já é barrada
-- mesmo sem "with check" explícito aqui.
--
-- Mesmo assim, mantemos um "with check" explícito (espelhando
-- comments_insercao) em vez de depender dessa checagem implícita: ela só
-- protege enquanto comments_leitura permanecer estrita, e um "with check"
-- direto documenta a invariante (autor_id = auth.uid() e pertencimento do
-- content_id) sem acoplamento oculto a outra política.
create policy comments_atualizacao on public.comments for update using (autor_id = auth.uid())
  with check (
    autor_id = auth.uid()
    and exists (
      select 1 from public.contents
      where contents.id = comments.content_id and public.e_membro(contents.channel_id)
    )
  );

create policy comments_exclusao on public.comments for delete using (autor_id = auth.uid());
