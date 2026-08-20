import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, criarUsuarioDeTeste, limparUsuario, type UsuarioDeTeste } from "../rls/helpers";
import { criarCanal } from "@/lib/canais/operacoes";
import { criarConteudo, atualizarConteudo } from "@/lib/conteudos/operacoes";
import { listarConteudosComPrazo } from "@/lib/conteudos/consultas";

describe("listarConteudosComPrazo", () => {
  let membro: UsuarioDeTeste;
  let estranho: UsuarioDeTeste;
  let canalId: string;
  let comPrazoId: string;
  let semPrazoId: string;

  beforeAll(async () => {
    const sufixo = Date.now();
    membro = await criarUsuarioDeTeste(`membro-${sufixo}@teste.com`);
    estranho = await criarUsuarioDeTeste(`estranho-${sufixo}@teste.com`);
    canalId = await criarCanal(membro.cliente, { nome: "Canal com prazos", plataforma: "Outro" });

    comPrazoId = await criarConteudo(membro.cliente, { canalId, status: "ideia", posicao: 0 });
    await atualizarConteudo(membro.cliente, comPrazoId, { publicarEm: "2026-09-15" });

    semPrazoId = await criarConteudo(membro.cliente, { canalId, status: "ideia", posicao: 1 });
  });

  afterAll(async () => {
    await admin.from("channels").delete().eq("id", canalId);
    await limparUsuario(membro.id);
    await limparUsuario(estranho.id);
  });

  it("devolve só os conteúdos com publicar_em marcado", async () => {
    const conteudos = await listarConteudosComPrazo(membro.cliente);
    const ids = conteudos.map((c) => c.id);
    expect(ids).toContain(comPrazoId);
    expect(ids).not.toContain(semPrazoId);
  });

  it("mapeia os campos corretamente", async () => {
    const conteudos = await listarConteudosComPrazo(membro.cliente);
    const conteudo = conteudos.find((c) => c.id === comPrazoId);
    expect(conteudo?.canalId).toBe(canalId);
    expect(conteudo?.publicarEm.slice(0, 10)).toBe("2026-09-15");
    expect(conteudo?.status).toBe("ideia");
  });

  it("a RLS já restringe aos canais do próprio usuário, sem precisar filtrar por canal_id", async () => {
    const conteudos = await listarConteudosComPrazo(estranho.cliente);
    expect(conteudos.map((c) => c.id)).not.toContain(comPrazoId);
  });
});
