import { describe, expect, it } from "vitest";
import { calcularPosicao } from "@/lib/conteudos/posicao";

describe("calcularPosicao", () => {
  it("coluna vazia devolve 0", () => {
    expect(calcularPosicao([], 0)).toBe(0);
  });

  it("no topo devolve min - 1", () => {
    expect(calcularPosicao([5, 10, 20], 0)).toBe(4);
  });

  it("no fim devolve max + 1", () => {
    expect(calcularPosicao([5, 10, 20], 3)).toBe(21);
  });

  it("entre dois vizinhos devolve a média", () => {
    expect(calcularPosicao([5, 10, 20], 1)).toBe(7.5);
    expect(calcularPosicao([5, 10, 20], 2)).toBe(15);
  });

  it("coluna com um único item: no topo e no fim são os dois únicos casos possíveis", () => {
    expect(calcularPosicao([10], 0)).toBe(9);
    expect(calcularPosicao([10], 1)).toBe(11);
  });
});
