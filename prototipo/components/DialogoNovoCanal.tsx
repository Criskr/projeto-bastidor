"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { criarCanalAction } from "@/lib/canais/acoes";

const PLATAFORMAS = ["YouTube", "TikTok", "Instagram", "Podcast", "Outro"];

export default function DialogoNovoCanal({ aoFechar }: { aoFechar: () => void }) {
  const [nome, setNome] = useState("");
  const [plataforma, setPlataforma] = useState(PLATAFORMAS[0]);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");

  async function aoEnviar(evento: React.FormEvent) {
    evento.preventDefault();
    setEnviando(true);
    setErro("");
    const resultado = await criarCanalAction({ nome, plataforma });
    if (resultado.ok) {
      aoFechar();
    } else {
      setErro(resultado.erro);
      setEnviando(false);
    }
  }

  return (
    <>
      <div className="fixed inset-0 z-40 bg-tinta/15 backdrop-blur-[1px]" onClick={aoFechar} />
      <div className="fixed inset-0 z-50 grid place-items-center px-5">
        <div className="w-full max-w-sm rounded-xl border border-linha bg-superficie p-6 shadow-[0_24px_60px_-24px_rgba(20,22,26,0.4)]">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-lg font-bold tracking-tight">Novo canal</h2>
            <button
              onClick={aoFechar}
              aria-label="Fechar"
              className="grid h-7 w-7 place-items-center rounded-md text-tinta-3 transition-colors hover:bg-papel hover:text-tinta"
            >
              <X size={15} />
            </button>
          </div>

          <form onSubmit={aoEnviar} className="flex flex-col gap-3">
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="mono-etiqueta">Nome</span>
              <input
                required
                autoFocus
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder="Ex.: Cristofer Responde"
                className="rounded-lg border border-linha bg-papel px-3 py-2 text-sm outline-none focus-visible:border-acao"
              />
            </label>

            <label className="flex flex-col gap-1.5 text-sm">
              <span className="mono-etiqueta">Plataforma</span>
              <select
                value={plataforma}
                onChange={(e) => setPlataforma(e.target.value)}
                className="rounded-lg border border-linha bg-papel px-3 py-2 text-sm outline-none focus-visible:border-acao"
              >
                {PLATAFORMAS.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </label>

            {erro && <p className="text-sm text-alerta">{erro}</p>}

            <button
              type="submit"
              disabled={enviando}
              className="mt-1 rounded-lg bg-acao px-3 py-2 text-sm font-medium text-sobre-acao transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              {enviando ? "Criando..." : "Criar canal"}
            </button>
          </form>
        </div>
      </div>
    </>
  );
}
