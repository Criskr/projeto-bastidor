import { describe, expect, it } from "vitest";
import { extrairCamposAnteriores } from "@/lib/quadro";
import type { Conteudo } from "@/lib/conteudos/tipos";

const CONTEUDO_BASE: Conteudo = {
  id: "c1",
  canalId: "canal1",
  tipoId: "tipo1",
  titulo: "Título original",
  notas: "Notas originais",
  roteiro: "<p>Roteiro original</p>",
  status: "ideia",
  publicarEm: "2026-09-01",
  posicao: 0,
  criadoPor: "user1",
  totalAnexos: 0,
};

describe("extrairCamposAnteriores", () => {
  it("devolve só os campos presentes em `campos`, com os valores atuais do conteúdo", () => {
    const resultado = extrairCamposAnteriores(CONTEUDO_BASE, { titulo: "Título novo" });
    expect(resultado).toEqual({ titulo: "Título original" });
  });

  it("cobre múltiplos campos ao mesmo tempo", () => {
    const resultado = extrairCamposAnteriores(CONTEUDO_BASE, {
      titulo: "Novo",
      notas: "Novas notas",
    });
    expect(resultado).toEqual({ titulo: "Título original", notas: "Notas originais" });
  });

  it("não inclui campos que não estavam em `campos`", () => {
    const resultado = extrairCamposAnteriores(CONTEUDO_BASE, { roteiro: "<p>Novo</p>" });
    expect(resultado).toEqual({ roteiro: "<p>Roteiro original</p>" });
    expect(resultado).not.toHaveProperty("titulo");
  });

  it("devolve objeto vazio quando `campos` é vazio", () => {
    expect(extrairCamposAnteriores(CONTEUDO_BASE, {})).toEqual({});
  });
});
