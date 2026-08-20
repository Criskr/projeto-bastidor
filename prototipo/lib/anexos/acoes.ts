"use server";

import { criarClienteServidor } from "@/lib/supabase/server";

const UMA_HORA_EM_SEGUNDOS = 60 * 60;

export async function gerarUrlAssinadaAction(caminho: string) {
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.storage.from("anexos").createSignedUrl(caminho, UMA_HORA_EM_SEGUNDOS);

  if (error || !data) {
    return { ok: false as const, erro: "Não foi possível gerar o link do anexo." };
  }
  return { ok: true as const, url: data.signedUrl };
}
