"use client";

import { useParams } from "next/navigation";
import { useState } from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { MessageSquare, Paperclip, Plus, Settings2, UserPlus } from "lucide-react";
import { COLUNAS, canalPorId, diasAte, useLoja, type Conteudo, type Status } from "@/lib/loja";

export default function Kanban() {
  const { id } = useParams<{ id: string }>();
  const canal = canalPorId(id);
  const { conteudos, mover, criar, abrir } = useLoja();
  const [arrastando, setArrastando] = useState<string | null>(null);

  const sensores = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));
  const doCanal = conteudos.filter((c) => c.canalId === canal.id);
  const porColuna = (s: Status) => doCanal.filter((c) => c.status === s);

  function aoSoltar({ active, over }: DragEndEvent) {
    setArrastando(null);
    if (!over) return;

    const idAtivo = String(active.id);
    const idAlvo = String(over.id);
    const colunaAlvo = COLUNAS.find((c) => c.id === idAlvo)?.id;

    if (colunaAlvo) {
      mover(idAtivo, colunaAlvo, porColuna(colunaAlvo).length);
      return;
    }

    const alvo = doCanal.find((c) => c.id === idAlvo);
    if (!alvo || alvo.id === idAtivo) return;
    const lista = porColuna(alvo.status).filter((c) => c.id !== idAtivo);
    mover(idAtivo, alvo.status, lista.indexOf(alvo));
  }

  const emArrasto = doCanal.find((c) => c.id === arrastando) ?? null;

  return (
    <div className="flex h-[calc(100vh-3.5rem)] flex-col">
      <header className="flex items-center gap-3 px-5 py-5 md:px-8">
        <span
          className="grid h-10 w-10 place-items-center rounded-lg font-mono text-[12px] font-bold text-white"
          style={{ background: canal.cor }}
        >
          {canal.inicial}
        </span>
        <div>
          <h1 className="font-display text-2xl leading-none font-extrabold tracking-tight">{canal.nome}</h1>
          <p className="mono-etiqueta mt-1">
            {canal.plataforma} · {canal.tipos.join(" · ")}
          </p>
        </div>

        <div className="ml-auto flex items-center gap-3">
          <div className="hidden items-center -space-x-1.5 sm:flex">
            {canal.membros.map((m) => (
              <span
                key={m.nome}
                title={m.nome}
                className="grid h-7 w-7 place-items-center rounded-full border-2 border-papel bg-superficie font-mono text-[9px] font-bold text-tinta-2"
              >
                {m.inicial}
              </span>
            ))}
          </div>
          <button className="flex items-center gap-1.5 rounded-lg border border-linha bg-superficie px-2.5 py-1.5 text-sm text-tinta-2 transition-colors hover:text-tinta">
            <UserPlus size={15} /> Convidar
          </button>
          <button
            aria-label="Configurações do canal"
            className="grid h-8 w-8 place-items-center rounded-lg border border-linha bg-superficie text-tinta-2 transition-colors hover:text-tinta"
          >
            <Settings2 size={15} />
          </button>
        </div>
      </header>

      <DndContext
        sensors={sensores}
        collisionDetection={closestCorners}
        onDragStart={({ active }: DragStartEvent) => setArrastando(String(active.id))}
        onDragEnd={aoSoltar}
        onDragCancel={() => setArrastando(null)}
      >
        <div className="flex flex-1 gap-3 overflow-x-auto px-5 pb-6 md:px-8">
          {COLUNAS.map((coluna) => (
            <Coluna
              key={coluna.id}
              id={coluna.id}
              nome={coluna.nome}
              itens={porColuna(coluna.id)}
              cor={canal.cor}
              aoAdicionar={() => abrir(criar(canal.id, coluna.id))}
            />
          ))}
        </div>

        <DragOverlay>
          {emArrasto && <Cartao conteudo={emArrasto} cor={canal.cor} arrastavel={false} />}
        </DragOverlay>
      </DndContext>
    </div>
  );
}

function Coluna({
  id,
  nome,
  itens,
  cor,
  aoAdicionar,
}: {
  id: Status;
  nome: string;
  itens: Conteudo[];
  cor: string;
  aoAdicionar: () => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id });

  return (
    <section className="flex w-[268px] shrink-0 flex-col">
      <div className="mb-2 flex items-center gap-2 px-1">
        <h2 className="text-[13px] font-semibold">{nome}</h2>
        <span className="font-mono text-[11px] text-tinta-3">{itens.length}</span>
        <button
          onClick={aoAdicionar}
          aria-label={`Adicionar em ${nome}`}
          className="ml-auto grid h-6 w-6 place-items-center rounded text-tinta-3 transition-colors hover:bg-superficie hover:text-tinta"
        >
          <Plus size={14} />
        </button>
      </div>

      <div
        ref={setNodeRef}
        className={`flex flex-1 flex-col gap-2 rounded-xl p-1.5 transition-colors ${
          isOver ? "bg-acao-fraca" : "bg-tinta/[0.025]"
        }`}
      >
        <SortableContext items={itens.map((i) => i.id)} strategy={verticalListSortingStrategy}>
          {itens.map((conteudo) => (
            <Cartao key={conteudo.id} conteudo={conteudo} cor={cor} arrastavel />
          ))}
        </SortableContext>

        {itens.length === 0 && (
          <button
            onClick={aoAdicionar}
            className="m-1 rounded-lg border border-dashed border-linha py-6 text-[13px] text-tinta-3 transition-colors hover:border-acao hover:text-acao"
          >
            Arraste um card ou crie um novo
          </button>
        )}
      </div>
    </section>
  );
}

function Cartao({
  conteudo,
  cor,
  arrastavel,
}: {
  conteudo: Conteudo;
  cor: string;
  arrastavel: boolean;
}) {
  const { abrir } = useLoja();
  const sortable = useSortable({ id: conteudo.id, disabled: !arrastavel });
  const dias = diasAte(conteudo.publicarEm);

  const estilo = arrastavel
    ? {
        transform: CSS.Translate.toString(sortable.transform),
        transition: sortable.transition,
        opacity: sortable.isDragging ? 0.35 : 1,
      }
    : { boxShadow: "0 16px 40px -16px rgba(20,22,26,0.45)", cursor: "grabbing" };

  return (
    <article
      ref={arrastavel ? sortable.setNodeRef : undefined}
      style={estilo}
      {...(arrastavel ? sortable.attributes : {})}
      {...(arrastavel ? sortable.listeners : {})}
      onClick={() => abrir(conteudo.id)}
      className="cursor-grab rounded-lg border border-linha bg-superficie p-3 transition-shadow hover:shadow-[0_6px_16px_-10px_rgba(20,22,26,0.4)]"
    >
      <p className="text-[13.5px] leading-snug font-medium">
        {conteudo.titulo || <span className="text-tinta-3">Sem título</span>}
      </p>

      <div className="mt-2.5 flex items-center gap-2">
        {conteudo.tipo && (
          <span
            className="rounded px-1.5 py-0.5 font-mono text-[9px] tracking-wider uppercase"
            style={{ background: `${cor}14`, color: cor }}
          >
            {conteudo.tipo}
          </span>
        )}
        {dias !== null && conteudo.status !== "publicado" && (
          <span
            className="font-mono text-[10px] font-bold"
            style={{
              color: dias < 0 ? "var(--color-alerta)" : dias <= 3 ? "var(--color-ambar)" : "var(--color-tinta-3)",
            }}
          >
            {dias < 0 ? `${-dias} D DE ATRASO` : dias === 0 ? "HOJE" : `EM ${dias} D`}
          </span>
        )}

        <span className="ml-auto flex items-center gap-2 text-tinta-3">
          {conteudo.anexos.length > 0 && (
            <span className="flex items-center gap-0.5 font-mono text-[10px]">
              <Paperclip size={11} /> {conteudo.anexos.length}
            </span>
          )}
          {conteudo.comentarios.length > 0 && (
            <span className="flex items-center gap-0.5 font-mono text-[10px]">
              <MessageSquare size={11} /> {conteudo.comentarios.length}
            </span>
          )}
        </span>
      </div>
    </article>
  );
}
