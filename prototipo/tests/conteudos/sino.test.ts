import { describe, expect, it } from "vitest";
import { agruparAvisos } from "@/lib/conteudos/sino";
import type { ConteudoComPrazo } from "@/lib/conteudos/tipos";

function isoEmDias(offset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d.toISOString().slice(0, 10);
}

function conteudo(parcial: Partial<ConteudoComPrazo> & { id: string; publicarEm: string }): ConteudoComPrazo {
  return { canalId: "canal-1", titulo: "t", status: "roteiro", ...parcial };
}

describe("agruparAvisos", () => {
  it("separa atrasados de prazos da semana e ignora publicados e fora da janela de 7 dias", () => {
    const conteudos: ConteudoComPrazo[] = [
      conteudo({ id: "atrasado", publicarEm: isoEmDias(-2) }),
      conteudo({ id: "hoje", publicarEm: isoEmDias(0) }),
      conteudo({ id: "em-3-dias", publicarEm: isoEmDias(3) }),
      conteudo({ id: "fora-da-janela", publicarEm: isoEmDias(10) }),
      conteudo({ id: "publicado", publicarEm: isoEmDias(-1), status: "publicado" }),
    ];

    const { atrasados, semana } = agruparAvisos(conteudos);

    expect(atrasados.map((a) => a.conteudo.id)).toEqual(["atrasado"]);
    expect(semana.map((a) => a.conteudo.id)).toEqual(["hoje", "em-3-dias"]);
  });

  it("calcula dias corretamente a partir do formato YYYY-MM-DD normalizado (regressão do bug de timestamp cru)", () => {
    const conteudos: ConteudoComPrazo[] = [conteudo({ id: "x", publicarEm: isoEmDias(1) })];
    const { semana } = agruparAvisos(conteudos);
    expect(semana).toHaveLength(1);
    expect(semana[0].dias).toBe(1);
    expect(Number.isNaN(semana[0].dias)).toBe(false);
  });
});
