"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  DndContext,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { useLoja, type Canal } from "@/lib/loja";
import { useConteudosComPrazo } from "@/lib/conteudos/hooks";
import { atualizarConteudo } from "@/lib/conteudos/operacoes";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { useToasts } from "@/lib/toasts";
import type { ConteudoComPrazo } from "@/lib/conteudos/tipos";

const SEMANA = ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"];

export default function Calendario() {
  const { canais, canalPorId } = useLoja();
  const { conteudos, recarregar } = useConteudosComPrazo();
  const { mostrar } = useToasts();
  const [mes, setMes] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [filtro, setFiltro] = useState<string[]>(canais.map((c) => c.id));
  const sensores = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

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
  const visiveis = conteudos.filter((c) => filtro.includes(c.canalId));

  const alternar = (id: string) =>
    setFiltro((atual) => (atual.includes(id) ? atual.filter((x) => x !== id) : [...atual, id]));

  async function aoSoltar({ active, over }: DragEndEvent) {
    if (!over) return;
    const conteudoId = String(active.id);
    const novaData = String(over.id);
    const conteudo = conteudos.find((c) => c.id === conteudoId);
    if (!conteudo || conteudo.publicarEm.slice(0, 10) === novaData) return;

    const supabase = criarClienteNavegador();
    try {
      await atualizarConteudo(supabase, conteudoId, { publicarEm: novaData });
      await recarregar();
    } catch {
      mostrar("Não foi possível remarcar. Tente novamente.");
    }
  }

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

      <DndContext sensors={sensores} onDragEnd={aoSoltar}>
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
              const doDia = visiveis.filter((c) => c.publicarEm.slice(0, 10) === iso);
              const foraDoMes = d.getMonth() !== mes.getMonth();
              const hoje = iso === hojeIso;

              return (
                <DiaCelula key={iso} iso={iso} foraDoMes={foraDoMes} hoje={hoje} numero={d.getDate()}>
                  {doDia.map((c) => {
                    const canal = canalPorId(c.canalId);
                    if (!canal) return null;
                    return <CartaoDia key={c.id} conteudo={c} canal={canal} />;
                  })}
                </DiaCelula>
              );
            })}
          </div>
        </div>
      </DndContext>

      <p className="mono-etiqueta mt-3">
        Conteúdos sem prazo não aparecem aqui — eles vivem no kanban do canal. Arraste um card para outro dia para
        remarcar.
      </p>
    </div>
  );
}

function DiaCelula({
  iso,
  foraDoMes,
  hoje,
  numero,
  children,
}: {
  iso: string;
  foraDoMes: boolean;
  hoje: boolean;
  numero: number;
  children: React.ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: iso });

  return (
    <div
      ref={setNodeRef}
      className={`min-h-[104px] border-r border-b border-linha p-1.5 last:border-r-0 ${
        isOver ? "bg-acao-fraca" : foraDoMes ? "bg-papel/50" : ""
      }`}
    >
      <span
        className={`inline-grid h-5 min-w-5 place-items-center rounded font-mono text-[11px] ${
          hoje ? "bg-acao font-bold text-sobre-acao" : foraDoMes ? "text-tinta-3" : "text-tinta-2"
        }`}
      >
        {numero}
      </span>
      <div className="mt-1 flex flex-col gap-1">{children}</div>
    </div>
  );
}

function CartaoDia({ conteudo, canal }: { conteudo: ConteudoComPrazo; canal: Canal }) {
  const router = useRouter();
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: conteudo.id });
  const publicado = conteudo.status === "publicado";

  const estilo = {
    transform: CSS.Translate.toString(transform),
    opacity: isDragging ? 0.4 : publicado ? 0.55 : 1,
  };

  return (
    <button
      ref={setNodeRef}
      style={{
        ...estilo,
        background: publicado ? "transparent" : `${canal.cor}14`,
        borderLeft: `3px solid ${canal.cor}`,
        textDecoration: publicado ? "line-through" : "none",
      }}
      onClick={() => router.push(`/canal/${canal.id}`)}
      title={`${conteudo.titulo} — ${canal.nome}`}
      className="cursor-grab rounded px-1.5 py-1 text-left text-[11px] leading-tight transition-opacity hover:opacity-80"
      {...attributes}
      {...listeners}
    >
      <span className="line-clamp-2">{conteudo.titulo}</span>
    </button>
  );
}
