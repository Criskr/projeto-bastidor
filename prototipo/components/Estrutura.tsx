"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { useEffect } from "react";
import { Bell, CalendarRange, LayoutGrid, LogOut, Plus } from "lucide-react";
import { diasAte, useLoja } from "@/lib/loja";
import { useConteudosComPrazo } from "@/lib/conteudos/hooks";
import { sair } from "@/lib/supabase/acoes";
import DialogoNovoCanal from "@/components/DialogoNovoCanal";
import SeletorTema from "@/components/SeletorTema";

export default function Estrutura({
  children,
  emailUsuario,
}: {
  children: React.ReactNode;
  emailUsuario: string | null;
}) {
  const caminho = usePathname();
  const router = useRouter();
  const { canais, canalPorId } = useLoja();
  const { conteudos, recarregar } = useConteudosComPrazo();
  const [sino, setSino] = useState(false);
  const [dialogoAberto, setDialogoAberto] = useState(false);

  // Estrutura persiste entre navegações (é o layout, não a página) — sem
  // isto, o sino ficaria com os prazos da primeira carga da sessão inteira,
  // mesmo depois de o usuário editar prazos no kanban de outro canal.
  useEffect(() => {
    recarregar();
  }, [caminho, recarregar]);

  const avisos = conteudos
    .filter((c) => c.status !== "publicado" && c.publicarEm)
    .map((c) => ({ c, d: diasAte(c.publicarEm)! }))
    .filter((a) => a.d <= 7)
    .sort((a, b) => a.d - b.d);

  const atrasados = avisos.filter((a) => a.d < 0);
  const semana = avisos.filter((a) => a.d >= 0);

  const linkClasse = (ativo: boolean) =>
    `flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors ${
      ativo ? "bg-acao-fraca text-acao font-medium" : "text-tinta-2 hover:bg-papel hover:text-tinta"
    }`;

  return (
    <div className="flex min-h-screen">
      <aside className="hidden w-60 shrink-0 flex-col border-r border-linha bg-superficie px-3 py-5 md:flex">
        <Link href="/" className="mb-7 flex items-baseline gap-1.5 px-2.5">
          <span className="font-display text-[22px] font-extrabold tracking-tight">Bastidor</span>
          <span className="h-1.5 w-1.5 rounded-full bg-acao" />
        </Link>

        <nav className="flex flex-col gap-0.5">
          <Link href="/" className={linkClasse(caminho === "/")}>
            <LayoutGrid size={16} /> Painel
          </Link>
          <Link href="/calendario" className={linkClasse(caminho === "/calendario")}>
            <CalendarRange size={16} /> Calendário
          </Link>
        </nav>

        <p className="mono-etiqueta mt-7 mb-2 px-2.5">Canais</p>
        <nav className="flex flex-col gap-0.5">
          {canais.map((canal) => (
            <Link
              key={canal.id}
              href={`/canal/${canal.id}`}
              className={linkClasse(caminho === `/canal/${canal.id}`)}
            >
              <span
                className="grid h-6 w-6 shrink-0 place-items-center rounded-md font-mono text-[9px] font-bold text-white"
                style={{ background: canal.cor }}
              >
                {canal.inicial}
              </span>
              <span className="truncate">{canal.nome}</span>
            </Link>
          ))}
          <button
            onClick={() => setDialogoAberto(true)}
            className="mt-1 flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-tinta-3 transition-colors hover:bg-papel hover:text-tinta"
          >
            <Plus size={16} /> Novo canal
          </button>
        </nav>

        <div className="mt-auto flex items-center gap-2.5 px-2.5 pt-6">
          <span className="grid h-7 w-7 place-items-center rounded-full bg-tinta font-mono text-[10px] font-bold text-papel">
            {emailUsuario?.slice(0, 2).toUpperCase() ?? "??"}
          </span>
          <span className="min-w-0 flex-1 truncate text-sm text-tinta-2">{emailUsuario ?? "—"}</span>
          <form action={sair}>
            <button
              type="submit"
              aria-label="Sair"
              className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-tinta-3 transition-colors hover:bg-papel hover:text-tinta"
            >
              <LogOut size={15} />
            </button>
          </form>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-linha bg-superficie/85 px-5 backdrop-blur md:justify-end">
          <Link href="/" className="font-display text-lg font-extrabold md:hidden">
            Bastidor
          </Link>
          <div className="flex items-center gap-3">
            <SeletorTema />
            <div className="relative">
            <button
              onClick={() => setSino((v) => !v)}
              aria-label="Prazos próximos"
              className="relative grid h-9 w-9 place-items-center rounded-lg text-tinta-2 transition-colors hover:bg-papel hover:text-tinta"
            >
              <Bell size={17} />
              {avisos.length > 0 && (
                <span
                  className="absolute top-1 right-1 grid h-4 min-w-4 place-items-center rounded-full px-1 font-mono text-[9px] font-bold text-white"
                  style={{ background: atrasados.length ? "var(--color-alerta)" : "var(--color-ambar)" }}
                >
                  {avisos.length}
                </span>
              )}
            </button>

            {sino && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setSino(false)} />
                <div className="absolute right-0 z-40 mt-2 w-80 overflow-hidden rounded-xl border border-linha bg-superficie shadow-[0_12px_40px_-12px_rgba(20,22,26,0.28)]">
                  {avisos.length === 0 && (
                    <p className="px-4 py-6 text-sm text-tinta-2">Nenhum prazo nos próximos sete dias.</p>
                  )}
                  {[
                    { titulo: "Atrasados", itens: atrasados },
                    { titulo: "Esta semana", itens: semana },
                  ]
                    .filter((g) => g.itens.length)
                    .map((grupo) => (
                      <div key={grupo.titulo} className="border-b border-linha last:border-0">
                        <p className="mono-etiqueta bg-papel px-4 py-2">{grupo.titulo}</p>
                        {grupo.itens.map(({ c, d }) => {
                          const canal = canalPorId(c.canalId);
                          if (!canal) return null;
                          return (
                            <button
                              key={c.id}
                              onClick={() => {
                                setSino(false);
                                router.push(`/canal/${canal.id}`);
                              }}
                              className="flex w-full items-start gap-2.5 px-4 py-2.5 text-left transition-colors hover:bg-papel"
                            >
                              <span
                                className="mt-1.5 h-2 w-2 shrink-0 rounded-full"
                                style={{ background: canal.cor }}
                              />
                              <span className="min-w-0">
                                <span className="block truncate text-sm">{c.titulo || "Sem título"}</span>
                                <span className="font-mono text-[11px] text-tinta-3">
                                  {d < 0 ? `${-d} d de atraso` : d === 0 ? "hoje" : `em ${d} d`} · {canal.nome}
                                </span>
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    ))}
                </div>
              </>
            )}
            </div>
          </div>
        </header>

        <main className="min-w-0 flex-1">{children}</main>
      </div>

      {dialogoAberto && <DialogoNovoCanal aoFechar={() => setDialogoAberto(false)} />}
    </div>
  );
}
