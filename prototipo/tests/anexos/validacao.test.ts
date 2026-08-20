import { describe, expect, it } from "vitest";
import { validarImagem } from "@/lib/anexos/validacao";

describe("validarImagem", () => {
  it("aceita uma imagem dentro do limite de tamanho", () => {
    expect(validarImagem({ type: "image/png", size: 1024 * 1024 })).toEqual({ ok: true });
  });

  it("rejeita arquivos que não são imagem", () => {
    const resultado = validarImagem({ type: "application/pdf", size: 1024 });
    expect(resultado.ok).toBe(false);
    if (!resultado.ok) expect(resultado.erro).toMatch(/imagem/i);
  });

  it("rejeita imagens maiores que 5MB", () => {
    const resultado = validarImagem({ type: "image/png", size: 6 * 1024 * 1024 });
    expect(resultado.ok).toBe(false);
    if (!resultado.ok) expect(resultado.erro).toMatch(/5\s?MB/i);
  });

  it("aceita exatamente 5MB", () => {
    expect(validarImagem({ type: "image/jpeg", size: 5 * 1024 * 1024 })).toEqual({ ok: true });
  });
});
