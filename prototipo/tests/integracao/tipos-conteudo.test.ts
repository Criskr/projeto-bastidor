import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, criarUsuarioDeTeste, limparUsuario, type UsuarioDeTeste } from "../rls/helpers";
import { criarCanal } from "@/lib/canais/operacoes";
import { criarTipo, atualizarTipo, excluirTipo } from "@/lib/tipos-conteudo/operacoes";

describe("operações de tipos de conteúdo", () => {
  let dono: UsuarioDeTeste;
  let canalId: string;

  beforeAll(async () => {
    dono = await criarUsuarioDeTeste(`dono-${Date.now()}@teste.com`);
    canalId = await criarCanal(dono.cliente, { nome: "Canal de tipos", plataforma: "Outro" });
  });

  afterAll(async () => {
    await admin.from("channels").delete().eq("id", canalId);
    await limparUsuario(dono.id);
  });

  it("criarTipo adiciona um tipo de conteúdo ao canal", async () => {
    await criarTipo(dono.cliente, canalId, "Live", 0);
    const { data } = await admin.from("content_types").select("nome").eq("channel_id", canalId);
    expect(data?.map((t) => t.nome)).toContain("Live");
  });

  it("atualizarTipo renomeia e reordena", async () => {
    await criarTipo(dono.cliente, canalId, "Bastidor", 1);
    const { data: tipo } = await admin
      .from("content_types")
      .select("id")
      .eq("channel_id", canalId)
      .eq("nome", "Bastidor")
      .single();

    await atualizarTipo(dono.cliente, tipo!.id, { nome: "Making of", ordem: 5 });

    const { data: atualizado } = await admin
      .from("content_types")
      .select("nome, ordem")
      .eq("id", tipo!.id)
      .single();
    expect(atualizado?.nome).toBe("Making of");
    expect(atualizado?.ordem).toBe(5);
  });

  it("excluirTipo remove o tipo de conteúdo", async () => {
    await criarTipo(dono.cliente, canalId, "Temporário", 9);
    const { data: tipo } = await admin
      .from("content_types")
      .select("id")
      .eq("channel_id", canalId)
      .eq("nome", "Temporário")
      .single();

    await excluirTipo(dono.cliente, tipo!.id);

    const { data: sumiu } = await admin.from("content_types").select("id").eq("id", tipo!.id).maybeSingle();
    expect(sumiu).toBeNull();
  });
});
