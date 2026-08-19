import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, criarUsuarioDeTeste, limparUsuario, type UsuarioDeTeste } from "./helpers";

describe("RLS: content_types, contents, attachments, comments", () => {
  let membro: UsuarioDeTeste;
  let estranho: UsuarioDeTeste;
  let canalId: string;
  let contentTypeId: string;
  let contentId: string;

  beforeAll(async () => {
    const sufixo = Date.now();
    const dono = await criarUsuarioDeTeste(`dono-${sufixo}@teste.com`);
    membro = await criarUsuarioDeTeste(`membro-${sufixo}@teste.com`);
    estranho = await criarUsuarioDeTeste(`estranho-${sufixo}@teste.com`);

    const { data: canal, error: erroCanal } = await dono.cliente
      .from("channels")
      .insert({ owner_id: dono.id, nome: "Canal de conteúdo", plataforma: "YouTube" })
      .select()
      .single();
    if (erroCanal) throw erroCanal;
    canalId = canal.id;

    await admin.from("channel_members").insert({ channel_id: canalId, user_id: membro.id, papel: "member" });

    const { data: tipo, error: erroTipo } = await membro.cliente
      .from("content_types")
      .insert({ channel_id: canalId, nome: "Vídeo longo", ordem: 0 })
      .select()
      .single();
    if (erroTipo) throw erroTipo;
    contentTypeId = tipo.id;

    const { data: conteudo, error: erroConteudo } = await membro.cliente
      .from("contents")
      .insert({
        channel_id: canalId,
        content_type_id: contentTypeId,
        titulo: "Card de teste",
        status: "ideia",
        posicao: 0,
        criado_por: membro.id,
      })
      .select()
      .single();
    if (erroConteudo) throw erroConteudo;
    contentId = conteudo.id;
  });

  afterAll(async () => {
    await admin.from("channels").delete().eq("id", canalId);
    await limparUsuario(membro.id);
    await limparUsuario(estranho.id);
  });

  it("membro lê content_types e contents; estranho não vê nenhum dos dois", async () => {
    const { data: tiposMembro } = await membro.cliente.from("content_types").select("id").eq("channel_id", canalId);
    const { data: tiposEstranho } = await estranho.cliente.from("content_types").select("id").eq("channel_id", canalId);
    const { data: cardsMembro } = await membro.cliente.from("contents").select("id").eq("channel_id", canalId);
    const { data: cardsEstranho } = await estranho.cliente.from("contents").select("id").eq("channel_id", canalId);

    expect(tiposMembro).toHaveLength(1);
    expect(tiposEstranho).toHaveLength(0);
    expect(cardsMembro).toHaveLength(1);
    expect(cardsEstranho).toHaveLength(0);
  });

  it("estranho não consegue criar conteúdo no canal alheio", async () => {
    const { error } = await estranho.cliente
      .from("contents")
      .insert({ channel_id: canalId, titulo: "Invasão", status: "ideia", posicao: 1, criado_por: estranho.id });
    expect(error).not.toBeNull();
  });

  it("attachments e comments seguem o pertencimento do conteúdo-pai", async () => {
    const { error: erroAnexoMembro } = await membro.cliente
      .from("attachments")
      .insert({ content_id: contentId, tipo: "link", url: "https://exemplo.com", criado_por: membro.id });
    expect(erroAnexoMembro).toBeNull();

    const { error: erroAnexoEstranho } = await estranho.cliente
      .from("attachments")
      .insert({ content_id: contentId, tipo: "link", url: "https://exemplo.com", criado_por: estranho.id });
    expect(erroAnexoEstranho).not.toBeNull();

    const { data: anexosEstranho } = await estranho.cliente.from("attachments").select("id").eq("content_id", contentId);
    expect(anexosEstranho).toHaveLength(0);

    const { error: erroComentarioMembro } = await membro.cliente
      .from("comments")
      .insert({ content_id: contentId, texto: "Comentário do membro", autor_id: membro.id });
    expect(erroComentarioMembro).toBeNull();

    const { data: comentariosEstranho } = await estranho.cliente.from("comments").select("id").eq("content_id", contentId);
    expect(comentariosEstranho).toHaveLength(0);
  });

  it("só o autor do comentário pode editar ou excluir", async () => {
    const { data: comentario } = await membro.cliente
      .from("comments")
      .insert({ content_id: contentId, texto: "Editável só pelo autor", autor_id: membro.id })
      .select()
      .single();

    const { error: erroEdicaoEstranho } = await estranho.cliente
      .from("comments")
      .update({ texto: "tentativa de invasão" })
      .eq("id", comentario!.id);
    expect(erroEdicaoEstranho).toBeNull(); // RLS filtra, não levanta erro

    const { data: continuaIgual } = await admin.from("comments").select("texto").eq("id", comentario!.id).single();
    expect(continuaIgual?.texto).toBe("Editável só pelo autor");
  });

  it("autor do comentário não consegue reatribuir content_id para um conteúdo de canal alheio", async () => {
    const { data: canalAlheio, error: erroCanalAlheio } = await estranho.cliente
      .from("channels")
      .insert({ owner_id: estranho.id, nome: "Canal alheio", plataforma: "YouTube" })
      .select()
      .single();
    if (erroCanalAlheio) throw erroCanalAlheio;

    const { data: contentAlheio, error: erroContentAlheio } = await estranho.cliente
      .from("contents")
      .insert({ channel_id: canalAlheio.id, titulo: "Conteúdo alheio", status: "ideia", posicao: 0, criado_por: estranho.id })
      .select()
      .single();
    if (erroContentAlheio) throw erroContentAlheio;

    const { data: comentario } = await membro.cliente
      .from("comments")
      .insert({ content_id: contentId, texto: "não deve ser sequestrado", autor_id: membro.id })
      .select()
      .single();

    const { error: erroReatribuicao } = await membro.cliente
      .from("comments")
      .update({ content_id: contentAlheio.id })
      .eq("id", comentario!.id);
    expect(erroReatribuicao).not.toBeNull(); // with check de comments_atualizacao barra a reatribuição

    const { data: linhaAtual } = await admin.from("comments").select("content_id").eq("id", comentario!.id).single();
    expect(linhaAtual?.content_id).toBe(contentId);

    await admin.from("channels").delete().eq("id", canalAlheio.id);
  });
});
