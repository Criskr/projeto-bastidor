"use server";

import { revalidatePath } from "next/cache";
import { criarClienteServidor } from "@/lib/supabase/server";
import { removerMembro } from "./operacoes";

export async function removerMembroAction(canalId: string, userId: string) {
  const supabase = await criarClienteServidor();
  try {
    await removerMembro(supabase, canalId, userId);
    revalidatePath(`/canal/${canalId}/configuracoes`);
    return { ok: true as const };
  } catch (erro) {
    return { ok: false as const, erro: erro instanceof Error ? erro.message : "Não foi possível completar a ação." };
  }
}
