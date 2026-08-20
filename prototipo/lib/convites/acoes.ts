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

export async function revogarConviteAction(canalId: string) {
  const supabase = await criarClienteServidor();
  try {
    await revogarConvite(supabase, canalId);
    revalidatePath(`/canal/${canalId}/configuracoes`);
    return { ok: true as const };
  } catch (erro) {
    return { ok: false as const, erro: mensagemDeErro(erro) };
  }
}

export async function aceitarConviteAction(token: string) {
  const supabase = await criarClienteServidor();
  const { data: canalId, error } = await supabase.rpc("aceitar_convite", { token });

  if (error || !canalId) {
    const chave = error?.message?.includes("convite_expirado")
      ? "convite_expirado"
      : error?.message?.includes("convite_revogado")
        ? "convite_revogado"
        : "convite_invalido";
    return { ok: false as const, chave };
  }
  return { ok: true as const, canalId: canalId as string };
}
