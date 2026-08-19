import type { SupabaseClient } from "@supabase/supabase-js";
import { presetsPorPlataforma } from "./presets";

export async function criarCanal(
  supabase: SupabaseClient,
  dados: { nome: string; plataforma: string },
): Promise<string> {
  const { data: sessao } = await supabase.auth.getUser();
  if (!sessao.user) throw new Error("não autenticado");

  const { data: canal, error } = await supabase
    .from("channels")
    .insert({ owner_id: sessao.user.id, nome: dados.nome.trim(), plataforma: dados.plataforma })
    .select()
    .single();
  if (error) throw error;

  const tipos = presetsPorPlataforma(dados.plataforma);
  if (tipos.length > 0) {
    const { error: erroTipos } = await supabase
      .from("content_types")
      .insert(tipos.map((nome, ordem) => ({ channel_id: canal.id, nome, ordem })));
    if (erroTipos) throw erroTipos;
  }

  return canal.id as string;
}

export async function atualizarCanal(
  supabase: SupabaseClient,
  id: string,
  campos: { nome?: string; plataforma?: string },
) {
  const dados = campos.nome !== undefined ? { ...campos, nome: campos.nome.trim() } : campos;
  const { error, count } = await supabase.from("channels").update(dados, { count: "exact" }).eq("id", id);
  if (error) throw error;
  if (!count) throw new Error("canal não encontrado ou sem permissão para atualizar");
}

export async function excluirCanal(supabase: SupabaseClient, id: string) {
  const { error, count } = await supabase.from("channels").delete({ count: "exact" }).eq("id", id);
  if (error) throw error;
  if (!count) throw new Error("somente o dono pode excluir o canal");
}
