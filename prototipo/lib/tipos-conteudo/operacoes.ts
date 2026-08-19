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
  const { error, count } = await supabase.from("content_types").update(campos, { count: "exact" }).eq("id", id);
  if (error) throw error;
  if (!count) throw new Error("tipo de conteúdo não encontrado ou sem permissão para atualizar");
}

export async function excluirTipo(supabase: SupabaseClient, id: string) {
  const { error, count } = await supabase.from("content_types").delete({ count: "exact" }).eq("id", id);
  if (error) throw error;
  if (!count) throw new Error("tipo de conteúdo não encontrado ou sem permissão para excluir");
}
