"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Plus } from "lucide-react";
import Fita from "@/components/Fita";
import DialogoNovoCanal from "@/components/DialogoNovoCanal";
import { COLUNAS, diasAte, useLoja } from "@/lib/loja";
import { useConteudosComPrazo } from "@/lib/conteudos/hooks";

export default function Painel() {
  const { canais, canalPorId } = useLoja();
  const { conteudos } = useConteudosComPrazo();
  const router = useRouter();
  const [dialogoAberto, setDialogoAberto] = useState(false);

  const proximos = conteudos
    .filter((c) => c.status !== "publicado" && c.publicarEm)
    .sort((a, b) => (a.publicarEm! < b.publicarEm! ? -1 : 1))
    .slice(0, 6);

  return (
    <div className="mx-auto max-w-6xl px-5 py-8 md:px-8">
      <header className="mb-7">
        <p className="mono-etiqueta">
          {new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" })}
        </p>
        <h1 className="mt-1 font-display text-[34px] leading-none font-extrabold tracking-tight">
          O que está em produção
        </h1>
      </header>

      <Fita />

      <section className="mt-10">
        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="font-display text-lg font-bold tracking-tight">Canais</h2>
          <button
            onClick={() => setDialogoAberto(true)}
            className="flex items-center gap-1.5 text-sm text-acao transition-opacity hover:opacity-70"
          >
            <Plus size={15} /> Novo canal
          </button>
        </div>

        {canais.length === 0 ? (
          <div className="rounded-xl border border-dashed border-linha px-4 py-10 text-center">
            <p className="text-sm text-tinta-2">Você ainda não tem nenhum canal.</p>
            <button
              onClick={() => setDialogoAberto(true)}
              className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-acao px-3 py-2 text-sm font-medium text-sobre-acao transition-opacity hover:opacity-90"
            >
              <Plus size={15} /> Criar o primeiro canal
            </button>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {canais.map((canal) => {
              const doCanal = conteudos.filter((c) => c.canalId === canal.id);
              const emAberto = doCanal.filter((c) => c.status !== "publicado").length;
              return (
                <Link
                  key={canal.id}
                  href={`/canal/${canal.id}`}
                  className="group rounded-xl border border-linha bg-superficie p-4 transition-colors hover:border-tinta-3"
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className="grid h-9 w-9 place-items-center rounded-lg font-mono text-[11px] font-bold text-white"
                      style={{ background: canal.cor }}
                    >
                      {canal.inicial}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-medium">{canal.nome}</p>
                      <p className="mono-etiqueta">{canal.plataforma}</p>
                    </div>
                    <ArrowRight
                      size={16}
                      className="ml-auto text-tinta-3 transition-transform group-hover:translate-x-0.5"
                    />
                  </div>

                  <div className="mt-4 flex gap-px overflow-hidden rounded">
                    {COLUNAS.map((coluna) => {
                      const n = doCanal.filter((c) => c.status === coluna.id).length;
                      return (
                        <div
                          key={coluna.id}
                          title={`${coluna.nome}: ${n}`}
                          className="h-1.5 flex-1"
                          style={{ background: n ? canal.cor : "var(--color-linha)", opacity: n ? 0.3 + n * 0.2 : 1 }}
                        />
                      );
                    })}
                  </div>
                  <p className="mt-2 font-mono text-[11px] text-tinta-3">
                    {emAberto} em produção · {doCanal.length - emAberto} publicado
                    {doCanal.length - emAberto === 1 ? "" : "s"}
                  </p>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      <section className="mt-10">
        <h2 className="mb-3 font-display text-lg font-bold tracking-tight">Próximos prazos</h2>
        <div className="overflow-hidden rounded-xl border border-linha bg-superficie">
          {proximos.length === 0 && (
            <p className="px-4 py-6 text-sm text-tinta-2">Nenhum conteúdo com prazo marcado.</p>
          )}
          {proximos.map((c) => {
            const canal = canalPorId(c.canalId);
            if (!canal) return null;
            const dias = diasAte(c.publicarEm)!;
            return (
              <button
                key={c.id}
                onClick={() => router.push(`/canal/${canal.id}`)}
                className="flex w-full items-center gap-3 border-b border-linha px-4 py-3 text-left transition-colors last:border-0 hover:bg-papel"
              >
                <span className="h-7 w-1 shrink-0 rounded-full" style={{ background: canal.cor }} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{c.titulo}</span>
                  <span className="mono-etiqueta">
                    {canal.nome} · {COLUNAS.find((x) => x.id === c.status)?.nome}
                  </span>
                </span>
                <span
                  className="shrink-0 font-mono text-[11px] font-bold"
                  style={{
                    color: dias < 0 ? "var(--color-alerta)" : dias <= 3 ? "var(--color-ambar)" : "var(--color-tinta-3)",
                  }}
                >
                  {dias < 0 ? `${-dias} D DE ATRASO` : dias === 0 ? "HOJE" : `EM ${dias} D`}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {dialogoAberto && <DialogoNovoCanal aoFechar={() => setDialogoAberto(false)} />}
    </div>
  );
}
