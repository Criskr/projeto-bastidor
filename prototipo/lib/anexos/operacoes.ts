import type { SupabaseClient } from "@supabase/supabase-js";

export async function criarAnexoImagem(
  supabase: SupabaseClient,
  dados: { contentId: string; caminho: string; nome: string },
): Promise<string> {
  const { data: sessao } = await supabase.auth.getUser();
  if (!sessao.user) throw new Error("não autenticado");

  const { data, error } = await supabase
    .from("attachments")
    .insert({
      content_id: dados.contentId,
      tipo: "imagem",
      url: dados.caminho,
      nome: dados.nome,
      criado_por: sessao.user.id,
    })
    .select()
    .single();
  if (error) throw error;
  return data.id as string;
}

export async function criarAnexoLink(
  supabase: SupabaseClient,
  dados: { contentId: string; url: string; nome: string },
): Promise<string> {
  const { data: sessao } = await supabase.auth.getUser();
  if (!sessao.user) throw new Error("não autenticado");

  const { data, error } = await supabase
    .from("attachments")
    .insert({
      content_id: dados.contentId,
      tipo: "link",
      url: dados.url,
      nome: dados.nome,
      criado_por: sessao.user.id,
    })
    .select()
    .single();
  if (error) throw error;
  return data.id as string;
}

export async function excluirAnexo(supabase: SupabaseClient, id: string) {
  const { error, count } = await supabase.from("attachments").delete({ count: "exact" }).eq("id", id);
  if (error) throw error;
  if (!count) throw new Error("anexo não encontrado ou sem permissão para excluir");
}
