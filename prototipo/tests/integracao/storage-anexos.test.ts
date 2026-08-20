import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, criarUsuarioDeTeste, limparUsuario, type UsuarioDeTeste } from "../rls/helpers";
import { criarCanal } from "@/lib/canais/operacoes";
import { criarConteudo } from "@/lib/conteudos/operacoes";

describe("Storage: bucket anexos e RLS por caminho", () => {
  let membro: UsuarioDeTeste;
  let estranho: UsuarioDeTeste;
  let canalId: string;
  let contentId: string;
  let caminho: string;

  beforeAll(async () => {
    const sufixo = Date.now();
    membro = await criarUsuarioDeTeste(`membro-${sufixo}@teste.com`);
    estranho = await criarUsuarioDeTeste(`estranho-${sufixo}@teste.com`);
    canalId = await criarCanal(membro.cliente, { nome: "Canal de anexos", plataforma: "Outro" });
    contentId = await criarConteudo(membro.cliente, { canalId, status: "ideia", posicao: 0 });
    caminho = `${canalId}/${contentId}/teste.png`;
  });

  afterAll(async () => {
    await admin.storage.from("anexos").remove([caminho]);
    await admin.from("channels").delete().eq("id", canalId);
    await limparUsuario(membro.id);
    await limparUsuario(estranho.id);
  });

  const conteudoPng = new Uint8Array([137, 80, 78, 71]);

  it("bucket anexos existe e é privado", async () => {
    const { data, error } = await admin.storage.getBucket("anexos");
    expect(error).toBeNull();
    expect(data?.public).toBe(false);
  });

  it("membro do canal consegue enviar e ler um arquivo no caminho do conteúdo", async () => {
    const { error: erroUpload } = await membro.cliente.storage
      .from("anexos")
      .upload(caminho, conteudoPng, { contentType: "image/png" });
    expect(erroUpload).toBeNull();

    const { data, error } = await membro.cliente.storage.from("anexos").createSignedUrl(caminho, 60);
    expect(error).toBeNull();
    expect(data?.signedUrl).toBeTruthy();
  });

  it("estranho ao canal não consegue enviar nem ler no mesmo caminho", async () => {
    const outroCaminho = `${canalId}/${contentId}/estranho.png`;
    const { error: erroUpload } = await estranho.cliente.storage
      .from("anexos")
      .upload(outroCaminho, conteudoPng, { contentType: "image/png" });
    expect(erroUpload).not.toBeNull();

    const { data } = await estranho.cliente.storage.from("anexos").createSignedUrl(caminho, 60);
    expect(data).toBeNull();
  });

  it("membro consegue excluir o arquivo que enviou", async () => {
    const { error } = await membro.cliente.storage.from("anexos").remove([caminho]);
    expect(error).toBeNull();
  });

  it("membro de outro canal não consegue enviar nem ler no caminho deste canal", async () => {
    const outroCanalId = await criarCanal(estranho.cliente, { nome: "Canal do estranho", plataforma: "Outro" });
    const caminhoAlheio = `${canalId}/${contentId}/invasao.png`;

    const { error: erroUpload } = await estranho.cliente.storage
      .from("anexos")
      .upload(caminhoAlheio, conteudoPng, { contentType: "image/png" });
    expect(erroUpload).not.toBeNull();

    const { data } = await estranho.cliente.storage.from("anexos").createSignedUrl(caminhoAlheio, 60);
    expect(data).toBeNull();

    await admin.from("channels").delete().eq("id", outroCanalId);
  });
});
