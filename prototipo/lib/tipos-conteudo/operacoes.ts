import type { SupabaseClient } from "@supabase/supabase-js";

export async function criarTipo(supabase: SupabaseClient, canalId: string, nome: string, ordem: number) {
  const { error } = await supabase.from("content_types").insert({ channel_id: canalId, nome, ordem });
  if (error) throw error;
}

export async function atualizarTipo(
  supabase: SupabaseClient,
  id: string,
  campos: { nome?: string; ordem?: number },
) {
  const { error } = await supabase.from("content_types").update(campos).eq("id", id);
  if (error) throw error;
}

export async function excluirTipo(supabase: SupabaseClient, id: string) {
  const { error } = await supabase.from("content_types").delete().eq("id", id);
  if (error) throw error;
}
