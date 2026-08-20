import type { SupabaseClient } from "@supabase/supabase-js";

export async function criarComentario(
  supabase: SupabaseClient,
  dados: { contentId: string; texto: string },
): Promise<string> {
  const { data: sessao } = await supabase.auth.getUser();
  if (!sessao.user) throw new Error("não autenticado");

  const { data, error } = await supabase
    .from("comments")
    .insert({ content_id: dados.contentId, texto: dados.texto, autor_id: sessao.user.id })
    .select()
    .single();
  if (error) throw error;
  return data.id as string;
}
