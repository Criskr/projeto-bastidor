-- Backstop para o cliente aceitar só http(s) em links de referência
-- (a validação principal já acontece na UI, isto é a segunda camada).
alter table public.attachments
  add constraint attachments_url_esquema_valido
  check (tipo <> 'link' or url ~* '^https?://');

-- Limites do bucket aplicados no servidor — sem isto, a validação de
-- tamanho/tipo de prototipo/lib/anexos/validacao.ts só existe no
-- navegador e pode ser contornada chamando a API diretamente.
update storage.buckets
set file_size_limit = 5242880,
    allowed_mime_types = array['image/png', 'image/jpeg', 'image/gif', 'image/webp']
where id = 'anexos';

-- attachments_escrita (Fase 1) não constrangia criado_por: qualquer
-- membro do canal podia inserir um anexo atribuído a outro usuário. A
-- camada de aplicação já preenche criado_por honestamente a partir da
-- sessão (lib/anexos/operacoes.ts), mas isso é cortesia, não garantia —
-- fecha a mesma classe de brecha que os outros "with check" do projeto
-- já fecham (ex.: comments_insercao).
drop policy attachments_escrita on public.attachments;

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
  and criado_por = auth.uid()
);
