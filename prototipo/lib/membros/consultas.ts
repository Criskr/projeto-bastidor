import type { SupabaseClient } from "@supabase/supabase-js";
import type { Membro } from "./tipos";

export async function listarMembros(supabase: SupabaseClient, canalId: string): Promise<Membro[]> {
  const { data, error } = await supabase
    .from("channel_members")
    .select("user_id, papel, profiles(nome)")
    .eq("channel_id", canalId);
  if (error) throw error;

  return (data ?? []).map((m) => ({
    userId: m.user_id,
    nome: (m.profiles as unknown as { nome: string | null } | null)?.nome ?? "Alguém",
    papel: m.papel,
  }));
}
