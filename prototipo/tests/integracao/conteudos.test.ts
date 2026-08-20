import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, criarUsuarioDeTeste, limparUsuario, type UsuarioDeTeste } from "../rls/helpers";
import { criarCanal } from "@/lib/canais/operacoes";
import { criarConteudo, atualizarConteudo, excluirConteudo } from "@/lib/conteudos/operacoes";
import { criarTipo } from "@/lib/tipos-conteudo/operacoes";
import { listarConteudos } from "@/lib/conteudos/consultas";

describe("operações de conteúdos", () => {
  let membro: UsuarioDeTeste;
  let outro: UsuarioDeTeste;
  let canalId: string;
  let tipoId: string;

  beforeAll(async () => {
    const sufixo = Date.now();
    membro = await criarUsuarioDeTeste(`membro-${sufixo}@teste.com`);
    outro = await criarUsuarioDeTeste(`outro-${sufixo}@teste.com`);
    canalId = await criarCanal(membro.cliente, { nome: "Canal de conteúdos", plataforma: "Outro" });

    await criarTipo(membro.cliente, canalId, "Vídeo", 0);
    const { data: tipo } = await admin
      .from("content_types")
      .select("id")
      .eq("channel_id", canalId)
      .eq("nome", "Vídeo")
      .single();
    tipoId = tipo!.id;
  });

  afterAll(async () => {
    await admin.from("channels").delete().eq("id", canalId);
    await limparUsuario(membro.id);
    await limparUsuario(outro.id);
  });

  it("criarConteudo cria um card na coluna e posição pedidas", async () => {
    const id = await criarConteudo(membro.cliente, { canalId, status: "ideia", posicao: 0 });

    const { data } = await admin.from("contents").select("*").eq("id", id).single();
    expect(data?.channel_id).toBe(canalId);
    expect(data?.status).toBe("ideia");
    expect(data?.posicao).toBe(0);
    expect(data?.titulo).toBe("");
    expect(data?.criado_por).toBe(membro.id);
  });

  it("atualizarConteudo atualiza campos parciais (título, tipo, notas, roteiro, prazo)", async () => {
    const id = await criarConteudo(membro.cliente, { canalId, status: "ideia", posicao: 1 });

    await atualizarConteudo(membro.cliente, id, { titulo: "Título novo" });
    await atualizarConteudo(membro.cliente, id, { tipoId });
    await atualizarConteudo(membro.cliente, id, { notas: "Notas", roteiro: "<p>Rascunho</p>" });
    await atualizarConteudo(membro.cliente, id, { publicarEm: "2026-09-01" });

    const { data } = await admin.from("contents").select("*").eq("id", id).single();
    expect(data?.titulo).toBe("Título novo");
    expect(data?.content_type_id).toBe(tipoId);
    expect(data?.notas).toBe("Notas");
    expect(data?.roteiro).toBe("<p>Rascunho</p>");
    expect(data?.publicar_em?.slice(0, 10)).toBe("2026-09-01");
  });

  it("atualizarConteudo move status e posicao (drag entre colunas)", async () => {
    const id = await criarConteudo(membro.cliente, { canalId, status: "ideia", posicao: 0 });

    await atualizarConteudo(membro.cliente, id, { status: "roteiro", posicao: 5.5 });

    const { data } = await admin.from("contents").select("status, posicao").eq("id", id).single();
    expect(data?.status).toBe("roteiro");
    expect(data?.posicao).toBe(5.5);
  });

  it("excluirConteudo remove o card", async () => {
    const id = await criarConteudo(membro.cliente, { canalId, status: "ideia", posicao: 2 });

    await excluirConteudo(membro.cliente, id);

    const { data } = await admin.from("contents").select("id").eq("id", id).maybeSingle();
    expect(data).toBeNull();
  });

  it("estranho ao canal não consegue criar, atualizar nem excluir conteúdo", async () => {
    const id = await criarConteudo(membro.cliente, { canalId, status: "ideia", posicao: 3 });

    await expect(
      criarConteudo(outro.cliente, { canalId, status: "ideia", posicao: 4 }),
    ).rejects.toThrow();
    await expect(atualizarConteudo(outro.cliente, id, { titulo: "Invasão" })).rejects.toThrow();
    await expect(excluirConteudo(outro.cliente, id)).rejects.toThrow();
  });

  it("listarConteudos devolve os cards do canal mapeados para o formato da aplicação", async () => {
    const id = await criarConteudo(membro.cliente, { canalId, status: "edicao", posicao: 9 });
    await atualizarConteudo(membro.cliente, id, { titulo: "Card listado", tipoId });

    const conteudos = await listarConteudos(membro.cliente, canalId);
    const conteudo = conteudos.find((c) => c.id === id);
    expect(conteudo?.titulo).toBe("Card listado");
    expect(conteudo?.status).toBe("edicao");
    expect(conteudo?.posicao).toBe(9);
    expect(conteudo?.canalId).toBe(canalId);
    expect(conteudo?.tipoId).toBe(tipoId);
  });
});
