"use client";

import { useState } from "react";
import { enviarLinkAcesso } from "@/lib/supabase/acoes";

export default function Login() {
  const [email, setEmail] = useState("");
  const [estado, setEstado] = useState<"ocioso" | "enviando" | "enviado" | "erro">("ocioso");
  const [erro, setErro] = useState("");

  async function aoEnviar(evento: React.FormEvent) {
    evento.preventDefault();
    setEstado("enviando");
    const resultado = await enviarLinkAcesso(email);
    if (resultado.ok) {
      setEstado("enviado");
    } else {
      setErro(resultado.erro);
      setEstado("erro");
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-papel px-5">
      <div className="w-full max-w-sm rounded-xl border border-linha bg-superficie p-7">
        <p className="mono-etiqueta">Bastidor</p>
        <h1 className="mt-1 font-display text-2xl font-extrabold tracking-tight">Entrar</h1>

        {estado === "enviado" ? (
          <p className="mt-5 text-sm text-tinta-2">
            Enviamos um link para <strong className="text-tinta">{email}</strong>. Clique nele para entrar.
          </p>
        ) : (
          <form onSubmit={aoEnviar} className="mt-5 flex flex-col gap-3">
            <input
              type="email"
              required
              placeholder="voce@email.com"
              value={email}
              onChange={(evento) => setEmail(evento.target.value)}
              className="rounded-lg border border-linha bg-papel px-3 py-2 text-sm outline-none focus-visible:border-acao"
            />
            <button
              type="submit"
              disabled={estado === "enviando"}
              className="rounded-lg bg-acao px-3 py-2 text-sm font-medium text-sobre-acao transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              {estado === "enviando" ? "Enviando..." : "Enviar link de acesso"}
            </button>
            {estado === "erro" && <p className="text-sm text-alerta">{erro}</p>}
          </form>
        )}
      </div>
    </div>
  );
}
