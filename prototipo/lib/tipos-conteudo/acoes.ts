"use server";

import { revalidatePath } from "next/cache";
import { criarClienteServidor } from "@/lib/supabase/server";
import { atualizarTipo, criarTipo, excluirTipo } from "./operacoes";

function mensagemDeErro(erro: unknown): string {
  return erro instanceof Error ? erro.message : "Não foi possível completar a ação.";
}

export async function criarTipoAction(canalId: string, nome: string, ordem: number) {
  const supabase = await criarClienteServidor();
  try {
    await criarTipo(supabase, canalId, nome, ordem);
    revalidatePath("/", "layout");
    return { ok: true as const };
  } catch (erro) {
    return { ok: false as const, erro: mensagemDeErro(erro) };
  }
}

export async function atualizarTipoAction(id: string, campos: { nome?: string; ordem?: number }) {
  const supabase = await criarClienteServidor();
  try {
    await atualizarTipo(supabase, id, campos);
    revalidatePath("/", "layout");
    return { ok: true as const };
  } catch (erro) {
    return { ok: false as const, erro: mensagemDeErro(erro) };
  }
}

export async function excluirTipoAction(id: string) {
  const supabase = await criarClienteServidor();
  try {
    await excluirTipo(supabase, id);
    revalidatePath("/", "layout");
    return { ok: true as const };
  } catch (erro) {
    return { ok: false as const, erro: mensagemDeErro(erro) };
  }
}
