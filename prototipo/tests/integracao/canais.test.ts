import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, criarUsuarioDeTeste, limparUsuario, type UsuarioDeTeste } from "../rls/helpers";
import { criarCanal, atualizarCanal, excluirCanal } from "@/lib/canais/operacoes";
import { listarCanais } from "@/lib/canais/consultas";

describe("operações de canais", () => {
  let dono: UsuarioDeTeste;
  let outro: UsuarioDeTeste;
  const canaisCriados: string[] = [];

  beforeAll(async () => {
    const sufixo = Date.now();
    dono = await criarUsuarioDeTeste(`dono-${sufixo}@teste.com`);
    outro = await criarUsuarioDeTeste(`outro-${sufixo}@teste.com`);
  });

  afterAll(async () => {
    for (const id of canaisCriados) await admin.from("channels").delete().eq("id", id);
    await limparUsuario(dono.id);
    await limparUsuario(outro.id);
  });

  it("cria o canal e os tipos de conteúdo do preset da plataforma", async () => {
    const id = await criarCanal(dono.cliente, { nome: "Canal YouTube", plataforma: "YouTube" });
    canaisCriados.push(id);

    const { data: canal } = await admin.from("channels").select("*").eq("id", id).single();
    expect(canal?.nome).toBe("Canal YouTube");
    expect(canal?.owner_id).toBe(dono.id);

    const { data: tipos } = await admin
      .from("content_types")
      .select("nome, ordem")
      .eq("channel_id", id)
      .order("ordem");
    expect(tipos?.map((t) => t.nome)).toEqual(["Vídeo longo", "Shorts"]);
  });

  it("plataforma 'Outro' não cria tipos de conteúdo", async () => {
    const id = await criarCanal(dono.cliente, { nome: "Canal sem preset", plataforma: "Outro" });
    canaisCriados.push(id);

    const { data: tipos } = await admin.from("content_types").select("id").eq("channel_id", id);
    expect(tipos).toHaveLength(0);
  });

  it("atualizarCanal renomeia o canal", async () => {
    const id = await criarCanal(dono.cliente, { nome: "Nome antigo", plataforma: "Outro" });
    canaisCriados.push(id);

    await atualizarCanal(dono.cliente, id, { nome: "Nome novo" });

    const { data: canal } = await admin.from("channels").select("nome").eq("id", id).single();
    expect(canal?.nome).toBe("Nome novo");
  });

  it("excluirCanal remove o canal quando quem chama é o dono", async () => {
    const id = await criarCanal(dono.cliente, { nome: "Canal a excluir", plataforma: "Outro" });

    await excluirCanal(dono.cliente, id);

    const { data: canal } = await admin.from("channels").select("id").eq("id", id).maybeSingle();
    expect(canal).toBeNull();
  });

  it("excluirCanal lança erro quando quem chama não é o dono", async () => {
    const id = await criarCanal(dono.cliente, { nome: "Canal protegido", plataforma: "Outro" });
    canaisCriados.push(id);

    await expect(excluirCanal(outro.cliente, id)).rejects.toThrow();
  });

  it("listarCanais devolve os canais do usuário com os tipos de conteúdo aninhados e ordenados", async () => {
    const id = await criarCanal(dono.cliente, { nome: "Canal listado", plataforma: "Podcast" });
    canaisCriados.push(id);

    const canais = await listarCanais(dono.cliente);
    const canal = canais.find((c) => c.id === id);
    expect(canal?.tipos.map((t) => t.nome)).toEqual(["Episódio"]);
    expect(canal?.ownerId).toBe(dono.id);
  });
});
