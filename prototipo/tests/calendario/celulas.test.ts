import { describe, expect, it } from "vitest";
import { celulasDaSemana, celulasDoMes } from "@/lib/calendario/celulas";

describe("celulasDoMes", () => {
  it("monta 42 células (6 semanas) começando na segunda-feira e cobrindo o mês inteiro", () => {
    const celulas = celulasDoMes(new Date(2026, 7, 15)); // agosto/2026
    expect(celulas).toHaveLength(42);
    expect(celulas[0].getDay()).toBe(1);
    expect(celulas[0].getTime()).toBeLessThanOrEqual(new Date(2026, 7, 1).getTime());
    expect(celulas[41].getTime()).toBeGreaterThanOrEqual(new Date(2026, 7, 31).getTime());
  });
});

describe("celulasDaSemana", () => {
  it("monta 7 células começando na segunda-feira da semana da referência", () => {
    const referencia = new Date(2026, 7, 20);
    const celulas = celulasDaSemana(referencia);
    expect(celulas).toHaveLength(7);
    expect(celulas[0].getDay()).toBe(1);
    expect(celulas[6].getDay()).toBe(0);
    expect(celulas.some((d) => d.toDateString() === referencia.toDateString())).toBe(true);
  });
});
