import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, criarUsuarioDeTeste, limparUsuario, type UsuarioDeTeste } from "./helpers";

describe("RLS: profiles, channels, channel_members", () => {
  let dono: UsuarioDeTeste;
  let membro: UsuarioDeTeste;
  let estranho: UsuarioDeTeste;
  let canalId: string;

  beforeAll(async () => {
    const sufixo = Date.now();
    dono = await criarUsuarioDeTeste(`dono-${sufixo}@teste.com`);
    membro = await criarUsuarioDeTeste(`membro-${sufixo}@teste.com`);
    estranho = await criarUsuarioDeTeste(`estranho-${sufixo}@teste.com`);

    const { data, error } = await dono.cliente
      .from("channels")
      .insert({ owner_id: dono.id, nome: "Canal de teste", plataforma: "YouTube" })
      .select()
      .single();
    if (error) throw error;
    canalId = data.id;

    const { error: erroMembro } = await admin
      .from("channel_members")
      .insert({ channel_id: canalId, user_id: membro.id, papel: "member" });
    if (erroMembro) throw erroMembro;
  });

  afterAll(async () => {
    await admin.from("channels").delete().eq("id", canalId);
    await limparUsuario(dono.id);
    await limparUsuario(membro.id);
    await limparUsuario(estranho.id);
  });

  it("o cadastro cria um profile automaticamente", async () => {
    const { data, error } = await admin.from("profiles").select("id").eq("id", dono.id).single();
    expect(error).toBeNull();
    expect(data?.id).toBe(dono.id);
  });

  it("o dono é inserido automaticamente como membro com papel owner", async () => {
    const { data, error } = await admin
      .from("channel_members")
      .select("papel")
      .eq("channel_id", canalId)
      .eq("user_id", dono.id)
      .single();
    expect(error).toBeNull();
    expect(data?.papel).toBe("owner");
  });

  it("dono e membro leem o canal; estranho não vê nada", async () => {
    const { data: doDono } = await dono.cliente.from("channels").select("id").eq("id", canalId);
    const { data: doMembro } = await membro.cliente.from("channels").select("id").eq("id", canalId);
    const { data: doEstranho } = await estranho.cliente.from("channels").select("id").eq("id", canalId);

    expect(doDono).toHaveLength(1);
    expect(doMembro).toHaveLength(1);
    expect(doEstranho).toHaveLength(0);
  });

  it("membro consegue atualizar o canal; estranho não consegue excluir", async () => {
    const { error: erroAtualizar } = await membro.cliente
      .from("channels")
      .update({ nome: "Canal renomeado pelo membro" })
      .eq("id", canalId);
    expect(erroAtualizar).toBeNull();

    const { error: erroExcluir } = await estranho.cliente.from("channels").delete().eq("id", canalId);
    expect(erroExcluir).toBeNull(); // RLS filtra a linha, não levanta erro

    const { data: aindaExiste } = await admin.from("channels").select("id").eq("id", canalId).single();
    expect(aindaExiste).not.toBeNull();
  });

  it("só o dono pode excluir o canal", async () => {
    const { error } = await membro.cliente.from("channels").delete().eq("id", canalId);
    expect(error).toBeNull();

    const { data: aindaExiste } = await admin.from("channels").select("id").eq("id", canalId).single();
    expect(aindaExiste).not.toBeNull(); // membro não é dono: RLS não excluiu
  });

  it("estranho não consegue se auto-adicionar em channel_members", async () => {
    const { error } = await estranho.cliente
      .from("channel_members")
      .insert({ channel_id: canalId, user_id: estranho.id, papel: "member" });
    expect(error).not.toBeNull();
  });

  it("membro vê o profile do dono (compartilham canal); estranho não vê o profile do dono", async () => {
    const { data: viaMembro } = await membro.cliente.from("profiles").select("id").eq("id", dono.id);
    const { data: viaEstranho } = await estranho.cliente.from("profiles").select("id").eq("id", dono.id);

    expect(viaMembro).toHaveLength(1);
    expect(viaEstranho).toHaveLength(0);
  });
});
