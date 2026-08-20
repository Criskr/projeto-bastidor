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
