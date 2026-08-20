"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useLoja } from "@/lib/loja";

const SEMANA = ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"];

export default function Calendario() {
  const { canais, canalPorId } = useLoja();
  const conteudos: { id: string; canalId: string; titulo: string; status: string; publicarEm: string | null }[] = [];
  const abrir = (_id: string) => {};
  const [mes, setMes] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [filtro, setFiltro] = useState<string[]>(canais.map((c) => c.id));

  const primeiro = new Date(mes.getFullYear(), mes.getMonth(), 1);
  const deslocamento = (primeiro.getDay() + 6) % 7; // semana começa na segunda
  const inicio = new Date(primeiro);
  inicio.setDate(inicio.getDate() - deslocamento);

  const celulas = Array.from({ length: 42 }, (_, i) => {
    const d = new Date(inicio);
    d.setDate(d.getDate() + i);
    return d;
  });

  const hojeIso = new Date().toISOString().slice(0, 10);
  const visiveis = conteudos.filter((c) => filtro.includes(c.canalId) && c.publicarEm);

  const alternar = (id: string) =>
    setFiltro((atual) => (atual.includes(id) ? atual.filter((x) => x !== id) : [...atual, id]));

  return (
    <div className="mx-auto max-w-6xl px-5 py-8 md:px-8">
      <header className="mb-5 flex flex-wrap items-center gap-4">
        <h1 className="font-display text-[28px] leading-none font-extrabold tracking-tight capitalize">
          {mes.toLocaleDateString("pt-BR", { month: "long", year: "numeric" })}
        </h1>

        <div className="flex items-center gap-1">
          <button
            onClick={() => setMes(new Date(mes.getFullYear(), mes.getMonth() - 1, 1))}
            aria-label="Mês anterior"
            className="grid h-8 w-8 place-items-center rounded-lg border border-linha bg-superficie text-tinta-2 transition-colors hover:text-tinta"
          >
            <ChevronLeft size={16} />
          </button>
          <button
            onClick={() => setMes(new Date(mes.getFullYear(), mes.getMonth() + 1, 1))}
            aria-label="Próximo mês"
            className="grid h-8 w-8 place-items-center rounded-lg border border-linha bg-superficie text-tinta-2 transition-colors hover:text-tinta"
          >
            <ChevronRight size={16} />
          </button>
          <button
            onClick={() => setMes(new Date(new Date().getFullYear(), new Date().getMonth(), 1))}
            className="ml-1 rounded-lg border border-linha bg-superficie px-2.5 py-1.5 text-sm text-tinta-2 transition-colors hover:text-tinta"
          >
            Hoje
          </button>
        </div>

        <div className="ml-auto flex flex-wrap gap-1.5">
          {canais.map((canal) => {
            const ativo = filtro.includes(canal.id);
            return (
              <button
                key={canal.id}
                onClick={() => alternar(canal.id)}
                className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[13px] transition-colors ${
                  ativo ? "border-transparent bg-superficie text-tinta" : "border-linha text-tinta-3"
                }`}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ background: ativo ? canal.cor : "var(--color-linha)" }}
                />
                {canal.nome}
              </button>
            );
          })}
        </div>
      </header>

      <div className="overflow-hidden rounded-xl border border-linha bg-superficie">
        <div className="grid grid-cols-7 border-b border-linha">
          {SEMANA.map((d) => (
            <div key={d} className="mono-etiqueta px-2 py-2">
              {d}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7">
          {celulas.map((d) => {
            const iso = d.toISOString().slice(0, 10);
            const doDia = visiveis.filter((c) => c.publicarEm === iso);
            const foraDoMes = d.getMonth() !== mes.getMonth();
            const hoje = iso === hojeIso;

            return (
              <div
                key={iso}
                className={`min-h-[104px] border-r border-b border-linha p-1.5 last:border-r-0 ${
                  foraDoMes ? "bg-papel/50" : ""
                }`}
              >
                <span
                  className={`inline-grid h-5 min-w-5 place-items-center rounded font-mono text-[11px] ${
                    hoje ? "bg-acao font-bold text-sobre-acao" : foraDoMes ? "text-tinta-3" : "text-tinta-2"
                  }`}
                >
                  {d.getDate()}
                </span>

                <div className="mt-1 flex flex-col gap-1">
                  {doDia.map((c) => {
                    const canal = canalPorId(c.canalId);
                    if (!canal) return null;
                    const publicado = c.status === "publicado";
                    return (
                      <button
                        key={c.id}
                        onClick={() => abrir(c.id)}
                        title={`${c.titulo} — ${canal.nome}`}
                        className="rounded px-1.5 py-1 text-left text-[11px] leading-tight transition-opacity hover:opacity-80"
                        style={{
                          background: publicado ? "transparent" : `${canal.cor}14`,
                          borderLeft: `3px solid ${canal.cor}`,
                          opacity: publicado ? 0.55 : 1,
                          textDecoration: publicado ? "line-through" : "none",
                        }}
                      >
                        <span className="line-clamp-2">{c.titulo}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <p className="mono-etiqueta mt-3">
        Conteúdos sem prazo não aparecem aqui — eles vivem no kanban do canal.
      </p>
    </div>
  );
}
