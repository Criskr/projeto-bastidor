import type { SupabaseClient } from "@supabase/supabase-js";
import type { Conteudo } from "./tipos";

export async function listarConteudos(supabase: SupabaseClient, canalId: string): Promise<Conteudo[]> {
  const { data, error } = await supabase
    .from("contents")
    .select("id, channel_id, content_type_id, titulo, notas, roteiro, status, publicar_em, posicao, criado_por")
    .eq("channel_id", canalId)
    .order("status", { ascending: true })
    .order("posicao", { ascending: true });
  if (error) throw error;

  return (data ?? []).map((c) => ({
    id: c.id,
    canalId: c.channel_id,
    tipoId: c.content_type_id,
    titulo: c.titulo,
    notas: c.notas ?? "",
    roteiro: c.roteiro ?? "",
    status: c.status,
    publicarEm: c.publicar_em ? String(c.publicar_em).slice(0, 10) : null,
    posicao: Number(c.posicao),
    criadoPor: c.criado_por,
  }));
}
