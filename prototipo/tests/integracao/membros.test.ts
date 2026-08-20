import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, criarUsuarioDeTeste, limparUsuario, type UsuarioDeTeste } from "../rls/helpers";
import { criarCanal } from "@/lib/canais/operacoes";
import { listarMembros } from "@/lib/membros/consultas";
import { removerMembro } from "@/lib/membros/operacoes";

describe("operações de membros", () => {
  let dono: UsuarioDeTeste;
  let membro: UsuarioDeTeste;
  let estranho: UsuarioDeTeste;
  let canalId: string;

  beforeAll(async () => {
    const sufixo = Date.now();
    dono = await criarUsuarioDeTeste(`dono-${sufixo}@teste.com`);
    membro = await criarUsuarioDeTeste(`membro-${sufixo}@teste.com`);
    estranho = await criarUsuarioDeTeste(`estranho-${sufixo}@teste.com`);
    canalId = await criarCanal(dono.cliente, { nome: "Canal com membros", plataforma: "Outro" });
    await admin.from("channel_members").insert({ channel_id: canalId, user_id: membro.id, papel: "member" });
  });

  afterAll(async () => {
    await admin.from("channels").delete().eq("id", canalId);
    await limparUsuario(dono.id);
    await limparUsuario(membro.id);
    await limparUsuario(estranho.id);
  });

  it("listarMembros devolve dono e membro com nome e papel", async () => {
    const membros = await listarMembros(dono.cliente, canalId);
    expect(membros).toHaveLength(2);
    const papeis = membros.map((m) => m.papel).sort();
    expect(papeis).toEqual(["member", "owner"]);
    expect(membros.every((m) => typeof m.nome === "string" && m.nome.length > 0)).toBe(true);
  });

  it("estranho ao canal não vê a lista de membros", async () => {
    const membros = await listarMembros(estranho.cliente, canalId);
    expect(membros).toHaveLength(0);
  });

  it("dono consegue remover um membro", async () => {
    await removerMembro(dono.cliente, canalId, membro.id);
    const membros = await listarMembros(dono.cliente, canalId);
    expect(membros.map((m) => m.userId)).not.toContain(membro.id);
  });

  it("quem não é dono não consegue remover ninguém", async () => {
    await admin.from("channel_members").insert({ channel_id: canalId, user_id: membro.id, papel: "member" });
    await expect(removerMembro(estranho.cliente, canalId, membro.id)).rejects.toThrow();
    await expect(removerMembro(membro.cliente, canalId, membro.id)).rejects.toThrow();
  });
});
