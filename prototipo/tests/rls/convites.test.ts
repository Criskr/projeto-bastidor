import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, criarUsuarioDeTeste, limparUsuario, type UsuarioDeTeste } from "./helpers";

function tokenAleatorio() {
  return `tok_${Math.random().toString(36).slice(2)}${Date.now()}`;
}

describe("RLS + função: invites e aceitar_convite", () => {
  let dono: UsuarioDeTeste;
  let convidado: UsuarioDeTeste;
  let estranho: UsuarioDeTeste;
  let canalId: string;

  beforeAll(async () => {
    const sufixo = Date.now();
    dono = await criarUsuarioDeTeste(`dono-${sufixo}@teste.com`);
    convidado = await criarUsuarioDeTeste(`convidado-${sufixo}@teste.com`);
    estranho = await criarUsuarioDeTeste(`estranho-${sufixo}@teste.com`);

    const { data: canal, error } = await dono.cliente
      .from("channels")
      .insert({ owner_id: dono.id, nome: "Canal com convite", plataforma: "Podcast" })
      .select()
      .single();
    if (error) throw error;
    canalId = canal.id;
  });

  afterAll(async () => {
    await admin.from("channels").delete().eq("id", canalId);
    await limparUsuario(dono.id);
    await limparUsuario(convidado.id);
    await limparUsuario(estranho.id);
  });

  it("só o dono lê e cria invites do canal", async () => {
    const token = tokenAleatorio();
    const { error: erroCriar } = await estranho.cliente
      .from("invites")
      .insert({ channel_id: canalId, token, criado_por: estranho.id, expira_em: new Date(Date.now() + 6.048e8).toISOString() });
    expect(erroCriar).not.toBeNull();

    const { error: erroCriarDono } = await dono.cliente
      .from("invites")
      .insert({ channel_id: canalId, token, criado_por: dono.id, expira_em: new Date(Date.now() + 6.048e8).toISOString() });
    expect(erroCriarDono).toBeNull();

    const { data: leituraEstranho } = await estranho.cliente.from("invites").select("id").eq("channel_id", canalId);
    expect(leituraEstranho).toHaveLength(0);
  });

  it("token válido: aceitar_convite adiciona o usuário como member e devolve o channel_id", async () => {
    const token = tokenAleatorio();
    await admin.from("invites").insert({
      channel_id: canalId,
      token,
      criado_por: dono.id,
      expira_em: new Date(Date.now() + 6.048e8).toISOString(),
    });

    const { data, error } = await convidado.cliente.rpc("aceitar_convite", { token });
    expect(error).toBeNull();
    expect(data).toBe(canalId);

    const { data: membro } = await admin
      .from("channel_members")
      .select("papel")
      .eq("channel_id", canalId)
      .eq("user_id", convidado.id)
      .single();
    expect(membro?.papel).toBe("member");
  });

  it("token repetido é idempotente: não duplica a linha nem lança erro", async () => {
    const token = tokenAleatorio();
    await admin.from("invites").insert({
      channel_id: canalId,
      token,
      criado_por: dono.id,
      expira_em: new Date(Date.now() + 6.048e8).toISOString(),
    });

    await convidado.cliente.rpc("aceitar_convite", { token });
    const { error } = await convidado.cliente.rpc("aceitar_convite", { token });
    expect(error).toBeNull();

    const { count } = await admin
      .from("channel_members")
      .select("*", { count: "exact", head: true })
      .eq("channel_id", canalId)
      .eq("user_id", convidado.id);
    expect(count).toBe(1);
  });

  it("token expirado é rejeitado", async () => {
    const token = tokenAleatorio();
    await admin.from("invites").insert({
      channel_id: canalId,
      token,
      criado_por: dono.id,
      expira_em: new Date(Date.now() - 1000).toISOString(),
    });

    const { error } = await estranho.cliente.rpc("aceitar_convite", { token });
    expect(error).not.toBeNull();
  });

  it("token revogado é rejeitado", async () => {
    const token = tokenAleatorio();
    await admin.from("invites").insert({
      channel_id: canalId,
      token,
      criado_por: dono.id,
      expira_em: new Date(Date.now() + 6.048e8).toISOString(),
      revogado_em: new Date().toISOString(),
    });

    const { error } = await estranho.cliente.rpc("aceitar_convite", { token });
    expect(error).not.toBeNull();
  });

  it("token inexistente é rejeitado", async () => {
    const { error } = await estranho.cliente.rpc("aceitar_convite", { token: "token-que-nao-existe" });
    expect(error).not.toBeNull();
  });
});
