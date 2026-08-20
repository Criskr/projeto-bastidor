"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { diasAte, useLoja } from "@/lib/loja";
import { useConteudosComPrazo } from "@/lib/conteudos/hooks";

const OPCOES_PERIODO = [14, 30] as const;
const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

export default function Fita() {
  const { canalPorId } = useLoja();
  const { conteudos } = useConteudosComPrazo();
  const router = useRouter();
  const [periodo, setPeriodo] = useState<(typeof OPCOES_PERIODO)[number]>(14);

  const dias = Array.from({ length: periodo }, (_, i) => {
    const d = new Date();
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() + i);
    return d;
  });

  const atrasados = conteudos.filter((c) => {
    const n = diasAte(c.publicarEm);
    return c.status !== "publicado" && n !== null && n < 0;
  });

  return (
    <section className="overflow-hidden rounded-xl border border-linha bg-superficie">
      <div className="flex items-center justify-between border-b border-linha px-4 py-2.5">
        <div className="flex items-center gap-2">
          <p className="mono-etiqueta">Fita · próximos</p>
          <select
            value={periodo}
            onChange={(e) => setPeriodo(Number(e.target.value) as (typeof OPCOES_PERIODO)[number])}
            aria-label="Período da fita"
            className="mono-etiqueta cursor-pointer rounded border border-linha bg-superficie px-1.5 py-0.5 text-tinta-2 outline-none hover:border-tinta-3 focus-visible:border-acao"
          >
            {OPCOES_PERIODO.map((n) => (
              <option key={n} value={n}>
                {n} dias
              </option>
            ))}
          </select>
        </div>
        {atrasados.length > 0 && (
          <p className="font-mono text-[10px] tracking-wider text-alerta">
            {atrasados.length} ATRASADO{atrasados.length > 1 ? "S" : ""}
          </p>
        )}
      </div>

      <div className="flex overflow-x-auto">
        {dias.map((d, i) => {
          const iso = d.toISOString().slice(0, 10);
          const doDia = conteudos.filter((c) => c.publicarEm === iso);
          const hoje = i === 0;
          const fimDeSemana = d.getDay() === 0 || d.getDay() === 6;

          return (
            <div
              key={iso}
              className={`relative min-w-[74px] flex-1 border-r border-linha px-2 pt-2.5 pb-3 last:border-r-0 ${
                fimDeSemana ? "bg-papel/60" : ""
              }`}
            >
              {hoje && <span className="absolute inset-x-0 top-0 h-0.5 bg-acao" />}
              <p
                className={`font-mono text-[10px] tracking-wider ${
                  hoje ? "font-bold text-acao" : "text-tinta-3"
                }`}
              >
                {SEMANA[d.getDay()]} {String(d.getDate()).padStart(2, "0")}
              </p>

              <div className="mt-2 flex min-h-[52px] flex-col gap-1">
                {doDia.map((c) => {
                  const canal = canalPorId(c.canalId);
                  if (!canal) return null;
                  return (
                    <button
                      key={c.id}
                      onClick={() => router.push(`/canal/${canal.id}`)}
                      title={`${c.titulo} — ${canal.nome}`}
                      className="group flex items-center gap-1.5 rounded pl-1.5 text-left transition-colors hover:bg-papel"
                      style={{ borderLeft: `3px solid ${canal.cor}` }}
                    >
                      <span className="line-clamp-2 text-[11px] leading-tight text-tinta-2 group-hover:text-tinta">
                        {c.titulo}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
