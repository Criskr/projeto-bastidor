import type { SupabaseClient } from "@supabase/supabase-js";

const SETE_DIAS_EM_MS = 7 * 24 * 60 * 60 * 1000;

export async function gerarConvite(supabase: SupabaseClient, canalId: string): Promise<string> {
  const { data: sessao } = await supabase.auth.getUser();
  if (!sessao.user) throw new Error("não autenticado");

  const { data, error } = await supabase
    .from("invites")
    .insert({
      channel_id: canalId,
      token: crypto.randomUUID(),
      criado_por: sessao.user.id,
      expira_em: new Date(Date.now() + SETE_DIAS_EM_MS).toISOString(),
    })
    .select()
    .single();
  if (error) throw error;
  return data.id as string;
}

export async function revogarConvite(supabase: SupabaseClient, id: string) {
  const { error, count } = await supabase
    .from("invites")
    .update({ revogado_em: new Date().toISOString() }, { count: "exact" })
    .eq("id", id);
  if (error) throw error;
  if (!count) throw new Error("convite não encontrado ou sem permissão para revogar");
}
