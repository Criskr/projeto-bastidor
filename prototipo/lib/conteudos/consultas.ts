import type { SupabaseClient } from "@supabase/supabase-js";
import type { Conteudo, ConteudoComPrazo } from "./tipos";

export async function listarConteudos(supabase: SupabaseClient, canalId: string): Promise<Conteudo[]> {
  const { data, error } = await supabase
    .from("contents")
    .select("id, channel_id, content_type_id, titulo, notas, roteiro, status, publicar_em, posicao, criado_por")
    .eq("channel_id", canalId)
    .order("status", { ascending: true })
    .order("posicao", { ascending: true });
  if (error) throw error;
  if (!data || data.length === 0) return [];

  const { data: anexos, error: erroAnexos } = await supabase
    .from("attachments")
    .select("content_id")
    .in(
      "content_id",
      data.map((c) => c.id),
    );
  if (erroAnexos) throw erroAnexos;

  const contagemPorConteudo = new Map<string, number>();
  for (const a of anexos ?? []) {
    contagemPorConteudo.set(a.content_id, (contagemPorConteudo.get(a.content_id) ?? 0) + 1);
  }

  return data.map((c) => ({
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
    totalAnexos: contagemPorConteudo.get(c.id) ?? 0,
  }));
}

export async function listarConteudosComPrazo(supabase: SupabaseClient): Promise<ConteudoComPrazo[]> {
  const { data, error } = await supabase
    .from("contents")
    .select("id, channel_id, titulo, status, publicar_em")
    .not("publicar_em", "is", null)
    .order("publicar_em", { ascending: true });
  if (error) throw error;

  return (data ?? []).map((c) => ({
    id: c.id,
    canalId: c.channel_id,
    titulo: c.titulo,
    status: c.status,
    publicarEm: String(c.publicar_em).slice(0, 10),
  }));
}
