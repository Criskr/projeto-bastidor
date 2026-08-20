import type { SupabaseClient } from "@supabase/supabase-js";
import type { Comentario } from "./tipos";

export async function listarComentarios(supabase: SupabaseClient, contentId: string): Promise<Comentario[]> {
  const { data, error } = await supabase
    .from("comments")
    .select("id, content_id, autor_id, texto, created_at, profiles(nome)")
    .eq("content_id", contentId)
    .order("created_at", { ascending: true });
  if (error) throw error;

  return (data ?? []).map((c) => ({
    id: c.id,
    contentId: c.content_id,
    autorId: c.autor_id,
    autorNome: (c.profiles as unknown as { nome: string | null } | null)?.nome ?? "Alguém",
    texto: c.texto,
    criadoEm: c.created_at,
  }));
}
