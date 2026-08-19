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
-- auth.uid())" e nenhum "with check" próprio. O "with check" abaixo é
-- OBRIGATÓRIO — não remover. Sem ele, o "using" reaproveitado como check
-- da linha nova só valida autor_id; nada, NESTA política isoladamente,
-- impede UPDATE comments SET content_id = <content de canal alheio>, ou
-- seja, o autor "sequestrando" o próprio comentário para um card fora de
-- qualquer canal em que seja membro (mesma classe de brecha do Task 3:
-- UPDATE sem "with check" próprio herdando um "using" incompleto).
--
-- Nota de verificação: testamos essa reatribuição contra a política
-- literal do brief (sem este "with check") via psql direto (sem
-- RETURNING) e via chamada real ao PostgREST (sem .select() no update) —
-- em ambos os casos a tentativa já falhava com "new row violates row-level
-- security policy for table comments", porque o Postgres também combina a
-- política de SELECT da tabela (comments_leitura) na validação da linha
-- nova de um UPDATE (doc: "Application of Multiple Policies" — políticas
-- de SELECT e UPDATE aplicáveis ao mesmo comando são combinadas com AND).
-- Isso significa que, hoje, comments_leitura por si só também barraria
-- esse ataque. Mas essa proteção é acoplada à definição atual de
-- comments_leitura e desapareceria silenciosamente se ela for relaxada no
-- futuro por qualquer motivo não relacionado a este ataque — por isso não
-- é algo em que devemos confiar como garantia. O "with check" explícito
-- abaixo (espelhando comments_insercao) é a garantia real e autocontida:
-- não depende de nenhuma outra política, e é isso que deve ser tratado
-- como a proteção obrigatória contra esse vetor.
create policy comments_atualizacao on public.comments for update using (autor_id = auth.uid())
  with check (
    autor_id = auth.uid()
    and exists (
      select 1 from public.contents
      where contents.id = comments.content_id and public.e_membro(contents.channel_id)
    )
  );

create policy comments_exclusao on public.comments for delete using (autor_id = auth.uid());
