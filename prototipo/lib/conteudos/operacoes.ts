import type { SupabaseClient } from "@supabase/supabase-js";
import type { Status } from "@/lib/loja";

export async function criarConteudo(
  supabase: SupabaseClient,
  dados: { canalId: string; status: Status; posicao: number },
): Promise<string> {
  const { data: sessao } = await supabase.auth.getUser();
  if (!sessao.user) throw new Error("não autenticado");

  const { data, error } = await supabase
    .from("contents")
    .insert({
      channel_id: dados.canalId,
      status: dados.status,
      posicao: dados.posicao,
      titulo: "",
      criado_por: sessao.user.id,
    })
    .select()
    .single();
  if (error) throw error;

  return data.id as string;
}

export async function atualizarConteudo(
  supabase: SupabaseClient,
  id: string,
  campos: Partial<{
    titulo: string;
    tipoId: string | null;
    notas: string;
    roteiro: string;
    status: Status;
    posicao: number;
    publicarEm: string | null;
  }>,
) {
  const dados: Record<string, unknown> = {};
  if (campos.titulo !== undefined) dados.titulo = campos.titulo;
  if (campos.tipoId !== undefined) dados.content_type_id = campos.tipoId;
  if (campos.notas !== undefined) dados.notas = campos.notas;
  if (campos.roteiro !== undefined) dados.roteiro = campos.roteiro;
  if (campos.status !== undefined) dados.status = campos.status;
  if (campos.posicao !== undefined) dados.posicao = campos.posicao;
  if (campos.publicarEm !== undefined) dados.publicar_em = campos.publicarEm;

  const { error, count } = await supabase.from("contents").update(dados, { count: "exact" }).eq("id", id);
  if (error) throw error;
  if (!count) throw new Error("conteúdo não encontrado ou sem permissão para atualizar");
}

export async function excluirConteudo(supabase: SupabaseClient, id: string) {
  const { error, count } = await supabase.from("contents").delete({ count: "exact" }).eq("id", id);
  if (error) throw error;
  if (!count) throw new Error("conteúdo não encontrado ou sem permissão para excluir");
}
