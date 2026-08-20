import { diasAte } from "@/lib/loja";
import type { ConteudoComPrazo } from "./tipos";

export type Aviso = { conteudo: ConteudoComPrazo; dias: number };

export function agruparAvisos(conteudos: ConteudoComPrazo[]): { atrasados: Aviso[]; semana: Aviso[] } {
  const avisos = conteudos
    .filter((c) => c.status !== "publicado")
    .map((c) => ({ conteudo: c, dias: diasAte(c.publicarEm)! }))
    .filter((a) => a.dias <= 7)
    .sort((a, b) => a.dias - b.dias);

  return {
    atrasados: avisos.filter((a) => a.dias < 0),
    semana: avisos.filter((a) => a.dias >= 0),
  };
}
