import type { SupabaseClient } from "@supabase/supabase-js";
import type { Anexo } from "./tipos";

export async function listarAnexos(supabase: SupabaseClient, contentId: string): Promise<Anexo[]> {
  const { data, error } = await supabase
    .from("attachments")
    .select("id, content_id, tipo, url, nome, criado_por")
    .eq("content_id", contentId)
    .order("created_at", { ascending: true });
  if (error) throw error;

  return (data ?? []).map((a) => ({
    id: a.id,
    contentId: a.content_id,
    tipo: a.tipo,
    url: a.url,
    nome: a.nome,
    criadoPor: a.criado_por,
  }));
}
