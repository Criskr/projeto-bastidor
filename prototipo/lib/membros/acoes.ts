"use server";

import { revalidatePath } from "next/cache";
import { criarClienteServidor } from "@/lib/supabase/server";
import { removerMembro } from "./operacoes";

export async function removerMembroAction(canalId: string, userId: string) {
  const supabase = await criarClienteServidor();
  try {
    const { data: canal, error: erroCanal } = await supabase
      .from("channels")
      .select("owner_id")
      .eq("id", canalId)
      .single();
    if (erroCanal) throw erroCanal;
    if (canal.owner_id === userId) {
      throw new Error("O dono do canal não pode remover a própria associação.");
    }

    await removerMembro(supabase, canalId, userId);
    revalidatePath(`/canal/${canalId}/configuracoes`);
    return { ok: true as const };
  } catch (erro) {
    return { ok: false as const, erro: erro instanceof Error ? erro.message : "Não foi possível completar a ação." };
  }
}
