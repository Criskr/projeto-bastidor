"use server";

import { revalidatePath } from "next/cache";
import { criarClienteServidor } from "@/lib/supabase/server";
import { gerarConvite, revogarConvite } from "./operacoes";

function mensagemDeErro(erro: unknown): string {
  return erro instanceof Error ? erro.message : "Não foi possível completar a ação.";
}

export async function gerarConviteAction(canalId: string) {
  const supabase = await criarClienteServidor();
  try {
    await gerarConvite(supabase, canalId);
    revalidatePath(`/canal/${canalId}/configuracoes`);
    return { ok: true as const };
  } catch (erro) {
    return { ok: false as const, erro: mensagemDeErro(erro) };
  }
}

export async function revogarConviteAction(canalId: string, id: string) {
  const supabase = await criarClienteServidor();
  try {
    await revogarConvite(supabase, id);
    revalidatePath(`/canal/${canalId}/configuracoes`);
    return { ok: true as const };
  } catch (erro) {
    return { ok: false as const, erro: mensagemDeErro(erro) };
  }
}
