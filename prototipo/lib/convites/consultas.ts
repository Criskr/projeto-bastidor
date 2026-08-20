import type { SupabaseClient } from "@supabase/supabase-js";
import type { Convite } from "./tipos";

export async function buscarConviteAtivo(supabase: SupabaseClient, canalId: string): Promise<Convite | null> {
  const { data, error } = await supabase
    .from("invites")
    .select("id, channel_id, token, expira_em, revogado_em")
    .eq("channel_id", canalId)
    .is("revogado_em", null)
    .gt("expira_em", new Date().toISOString())
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;

  return {
    id: data.id,
    canalId: data.channel_id,
    token: data.token,
    expiraEm: data.expira_em,
    revogadoEm: data.revogado_em,
  };
}
