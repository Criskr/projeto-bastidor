"use server";

import { revalidatePath } from "next/cache";
import { criarClienteServidor } from "@/lib/supabase/server";
import { atualizarCanal, criarCanal, excluirCanal } from "./operacoes";

function mensagemDeErro(erro: unknown): string {
  return erro instanceof Error ? erro.message : "Não foi possível completar a ação.";
}

export async function criarCanalAction(dados: { nome: string; plataforma: string }) {
  const supabase = await criarClienteServidor();
  try {
    const id = await criarCanal(supabase, dados);
    revalidatePath("/", "layout");
    return { ok: true as const, id };
  } catch (erro) {
    return { ok: false as const, erro: mensagemDeErro(erro) };
  }
}

export async function atualizarCanalAction(id: string, campos: { nome?: string; plataforma?: string }) {
  const supabase = await criarClienteServidor();
  try {
    await atualizarCanal(supabase, id, campos);
    revalidatePath("/", "layout");
    return { ok: true as const };
  } catch (erro) {
    return { ok: false as const, erro: mensagemDeErro(erro) };
  }
}

export async function excluirCanalAction(id: string) {
  const supabase = await criarClienteServidor();
  try {
    await excluirCanal(supabase, id);
    revalidatePath("/", "layout");
    return { ok: true as const };
  } catch (erro) {
    return { ok: false as const, erro: mensagemDeErro(erro) };
  }
}
