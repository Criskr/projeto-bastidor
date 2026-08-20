import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, criarUsuarioDeTeste, limparUsuario, type UsuarioDeTeste } from "../rls/helpers";
import { criarCanal } from "@/lib/canais/operacoes";
import { criarConteudo } from "@/lib/conteudos/operacoes";
import { criarComentario } from "@/lib/comentarios/operacoes";
import { listarComentarios } from "@/lib/comentarios/consultas";

describe("operações de comentários", () => {
  let membro: UsuarioDeTeste;
  let outro: UsuarioDeTeste;
  let canalId: string;
  let contentId: string;

  beforeAll(async () => {
    const sufixo = Date.now();
    membro = await criarUsuarioDeTeste(`membro-${sufixo}@teste.com`);
    outro = await criarUsuarioDeTeste(`outro-${sufixo}@teste.com`);
    canalId = await criarCanal(membro.cliente, { nome: "Canal com comentários", plataforma: "Outro" });
    contentId = await criarConteudo(membro.cliente, { canalId, status: "ideia", posicao: 0 });
  });

  afterAll(async () => {
    await admin.from("channels").delete().eq("id", canalId);
    await limparUsuario(membro.id);
    await limparUsuario(outro.id);
  });

  it("criarComentario insere um comentário atribuído ao autor da sessão", async () => {
    const id = await criarComentario(membro.cliente, { contentId, texto: "Primeiro comentário" });

    const { data } = await admin.from("comments").select("*").eq("id", id).single();
    expect(data?.texto).toBe("Primeiro comentário");
    expect(data?.autor_id).toBe(membro.id);
    expect(data?.content_id).toBe(contentId);
  });

  it("estranho ao canal não consegue comentar", async () => {
    await expect(
      criarComentario(outro.cliente, { contentId, texto: "Invasão" }),
    ).rejects.toThrow();
  });

  it("listarComentarios devolve os comentários com o nome do autor, em ordem cronológica", async () => {
    await criarComentario(membro.cliente, { contentId, texto: "Segundo comentário" });

    const comentarios = await listarComentarios(membro.cliente, contentId);
    expect(comentarios.length).toBeGreaterThanOrEqual(2);
    expect(comentarios[0].texto).toBe("Primeiro comentário");
    expect(comentarios.every((c) => typeof c.autorNome === "string" && c.autorNome.length > 0)).toBe(true);
    expect(comentarios.every((c) => c.contentId === contentId)).toBe(true);
  });

  it("estranho ao canal não consegue listar os comentários", async () => {
    const comentarios = await listarComentarios(outro.cliente, contentId);
    expect(comentarios).toHaveLength(0);
  });
});
