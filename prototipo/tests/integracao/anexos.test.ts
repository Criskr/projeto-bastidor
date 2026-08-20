import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, criarUsuarioDeTeste, limparUsuario, type UsuarioDeTeste } from "../rls/helpers";
import { criarCanal } from "@/lib/canais/operacoes";
import { criarConteudo } from "@/lib/conteudos/operacoes";
import { criarAnexoImagem, criarAnexoLink, excluirAnexo } from "@/lib/anexos/operacoes";
import { listarAnexos } from "@/lib/anexos/consultas";

describe("operações de anexos", () => {
  let membro: UsuarioDeTeste;
  let outro: UsuarioDeTeste;
  let canalId: string;
  let contentId: string;

  beforeAll(async () => {
    const sufixo = Date.now();
    membro = await criarUsuarioDeTeste(`membro-${sufixo}@teste.com`);
    outro = await criarUsuarioDeTeste(`outro-${sufixo}@teste.com`);
    canalId = await criarCanal(membro.cliente, { nome: "Canal com anexos", plataforma: "Outro" });
    contentId = await criarConteudo(membro.cliente, { canalId, status: "ideia", posicao: 0 });
  });

  afterAll(async () => {
    await admin.from("channels").delete().eq("id", canalId);
    await limparUsuario(membro.id);
    await limparUsuario(outro.id);
  });

  it("criarAnexoLink insere um anexo do tipo link", async () => {
    const id = await criarAnexoLink(membro.cliente, {
      contentId,
      url: "https://exemplo.com/referencia",
      nome: "Referência",
    });

    const { data } = await admin.from("attachments").select("*").eq("id", id).single();
    expect(data?.tipo).toBe("link");
    expect(data?.url).toBe("https://exemplo.com/referencia");
    expect(data?.nome).toBe("Referência");
    expect(data?.criado_por).toBe(membro.id);
  });

  it("criarAnexoImagem insere um anexo do tipo imagem apontando para o caminho do Storage", async () => {
    const caminho = `${canalId}/${contentId}/foto.png`;
    const id = await criarAnexoImagem(membro.cliente, { contentId, caminho, nome: "foto.png" });

    const { data } = await admin.from("attachments").select("*").eq("id", id).single();
    expect(data?.tipo).toBe("imagem");
    expect(data?.url).toBe(caminho);
  });

  it("excluirAnexo remove o registro", async () => {
    const id = await criarAnexoLink(membro.cliente, { contentId, url: "https://exemplo.com/x", nome: "X" });
    await excluirAnexo(membro.cliente, id);
    const { data } = await admin.from("attachments").select("id").eq("id", id).maybeSingle();
    expect(data).toBeNull();
  });

  it("estranho ao canal não consegue criar nem excluir anexo", async () => {
    const id = await criarAnexoLink(membro.cliente, { contentId, url: "https://exemplo.com/y", nome: "Y" });
    await expect(
      criarAnexoLink(outro.cliente, { contentId, url: "https://exemplo.com/z", nome: "Z" }),
    ).rejects.toThrow();
    await expect(excluirAnexo(outro.cliente, id)).rejects.toThrow();
  });

  it("listarAnexos devolve os anexos do conteúdo mapeados para o formato da aplicação", async () => {
    const idLink = await criarAnexoLink(membro.cliente, { contentId, url: "https://exemplo.com/listado", nome: "Listado" });
    const anexos = await listarAnexos(membro.cliente, contentId);
    const anexo = anexos.find((a) => a.id === idLink);
    expect(anexo?.tipo).toBe("link");
    expect(anexo?.nome).toBe("Listado");
    expect(anexo?.contentId).toBe(contentId);
  });
});
