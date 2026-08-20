import type { SupabaseClient } from "@supabase/supabase-js";

export async function removerMembro(supabase: SupabaseClient, canalId: string, userId: string) {
  const { error, count } = await supabase
    .from("channel_members")
    .delete({ count: "exact" })
    .eq("channel_id", canalId)
    .eq("user_id", userId);
  if (error) throw error;
  if (!count) throw new Error("membro não encontrado ou sem permissão para remover");
}
