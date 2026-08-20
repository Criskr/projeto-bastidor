import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, criarUsuarioDeTeste, limparUsuario, type UsuarioDeTeste } from "../rls/helpers";
import { criarCanal } from "@/lib/canais/operacoes";
import { gerarConvite, revogarConvite } from "@/lib/convites/operacoes";
import { buscarConviteAtivo } from "@/lib/convites/consultas";

describe("operações de convites", () => {
  let dono: UsuarioDeTeste;
  let outro: UsuarioDeTeste;
  let canalId: string;

  beforeAll(async () => {
    const sufixo = Date.now();
    dono = await criarUsuarioDeTeste(`dono-${sufixo}@teste.com`);
    outro = await criarUsuarioDeTeste(`outro-${sufixo}@teste.com`);
    canalId = await criarCanal(dono.cliente, { nome: "Canal com convite", plataforma: "Outro" });
  });

  afterAll(async () => {
    await admin.from("channels").delete().eq("id", canalId);
    await limparUsuario(dono.id);
    await limparUsuario(outro.id);
  });

  it("buscarConviteAtivo devolve null quando não há nenhum convite", async () => {
    const convite = await buscarConviteAtivo(dono.cliente, canalId);
    expect(convite).toBeNull();
  });

  it("gerarConvite cria um convite válido por 7 dias", async () => {
    const id = await gerarConvite(dono.cliente, canalId);

    const { data } = await admin.from("invites").select("*").eq("id", id).single();
    expect(data?.channel_id).toBe(canalId);
    expect(data?.criado_por).toBe(dono.id);
    expect(data?.revogado_em).toBeNull();

    const diasAteExpirar = (new Date(data!.expira_em).getTime() - Date.now()) / 86400000;
    expect(diasAteExpirar).toBeGreaterThan(6.9);
    expect(diasAteExpirar).toBeLessThan(7.1);
  });

  it("buscarConviteAtivo devolve o convite recém-criado", async () => {
    const convite = await buscarConviteAtivo(dono.cliente, canalId);
    expect(convite?.canalId).toBe(canalId);
    expect(convite?.revogadoEm).toBeNull();
  });

  it("revogarConvite marca revogado_em e buscarConviteAtivo para de devolvê-lo", async () => {
    const convite = await buscarConviteAtivo(dono.cliente, canalId);
    await revogarConvite(dono.cliente, canalId);

    const { data } = await admin.from("invites").select("revogado_em").eq("id", convite!.id).single();
    expect(data?.revogado_em).not.toBeNull();

    const ativoDepois = await buscarConviteAtivo(dono.cliente, canalId);
    expect(ativoDepois).toBeNull();
  });

  it("quem não é dono não consegue gerar nem revogar convite", async () => {
    await expect(gerarConvite(outro.cliente, canalId)).rejects.toThrow();

    await gerarConvite(dono.cliente, canalId);
    await expect(revogarConvite(outro.cliente, canalId)).rejects.toThrow();
  });

  it("quem não é dono não consegue ler o convite ativo", async () => {
    await gerarConvite(dono.cliente, canalId);
    const convite = await buscarConviteAtivo(outro.cliente, canalId);
    expect(convite).toBeNull();
  });
});
