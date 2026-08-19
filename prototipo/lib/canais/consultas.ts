import type { SupabaseClient } from "@supabase/supabase-js";
import { corDoCanal, inicialDoCanal } from "./apresentacao";
import type { Canal } from "./tipos";

export async function listarCanais(supabase: SupabaseClient): Promise<Canal[]> {
  const { data: canais, error } = await supabase
    .from("channels")
    .select("id, nome, plataforma, icone_url, owner_id")
    .order("created_at", { ascending: true });
  if (error) throw error;
  if (!canais || canais.length === 0) return [];

  const { data: tipos, error: erroTipos } = await supabase
    .from("content_types")
    .select("id, channel_id, nome, ordem")
    .in(
      "channel_id",
      canais.map((c) => c.id),
    )
    .order("ordem", { ascending: true });
  if (erroTipos) throw erroTipos;

  return canais.map((canal) => ({
    id: canal.id,
    nome: canal.nome,
    plataforma: canal.plataforma,
    iconeUrl: canal.icone_url,
    ownerId: canal.owner_id,
    cor: corDoCanal(canal.id),
    inicial: inicialDoCanal(canal.nome),
    tipos: (tipos ?? [])
      .filter((t) => t.channel_id === canal.id)
      .map((t) => ({ id: t.id, nome: t.nome, ordem: t.ordem })),
  }));
}
