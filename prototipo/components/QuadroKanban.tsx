"use client";

import Link from "next/link";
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
import { COLUNAS, diasAte, type Status } from "@/lib/loja";
import { useQuadro } from "@/lib/quadro";
import type { Canal } from "@/lib/canais/tipos";
import type { Conteudo } from "@/lib/conteudos/tipos";
import PainelCard from "@/components/PainelCard";

export default function QuadroKanban({ canal }: { canal: Canal }) {
  const { conteudos, mover, criar, abrir } = useQuadro();
  const [arrastando, setArrastando] = useState<string | null>(null);
  const [criando, setCriando] = useState(false);

  const sensores = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  const porColuna = (s: Status) => conteudos.filter((c) => c.status === s).sort((a, b) => a.posicao - b.posicao);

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

    const alvo = conteudos.find((c) => c.id === idAlvo);
    if (!alvo || alvo.id === idAtivo) return;
    const listaComAtivo = porColuna(alvo.status);
    const indiceAtivoAntes = listaComAtivo.findIndex((c) => c.id === idAtivo);
    const lista = listaComAtivo.filter((c) => c.id !== idAtivo);
    const indiceAlvo = lista.indexOf(alvo);
    const arrastandoParaBaixo = indiceAtivoAntes !== -1 && indiceAtivoAntes < listaComAtivo.indexOf(alvo);
    mover(idAtivo, alvo.status, arrastandoParaBaixo ? indiceAlvo + 1 : indiceAlvo);
  }

  async function aoAdicionar(status: Status) {
    setCriando(true);
    const id = await criar(status);
    setCriando(false);
    if (id) abrir(id);
  }

  const emArrasto = conteudos.find((c) => c.id === arrastando) ?? null;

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
            {canal.plataforma} · {canal.tipos.map((t) => t.nome).join(" · ")}
          </p>
        </div>

        <div className="ml-auto flex items-center gap-3">
          <Link
            href={`/canal/${canal.id}/configuracoes`}
            className="flex items-center gap-1.5 rounded-lg border border-linha bg-superficie px-2.5 py-1.5 text-sm text-tinta-2 transition-colors hover:text-tinta"
          >
            <UserPlus size={15} /> Convidar
          </Link>
          <Link
            href={`/canal/${canal.id}/configuracoes`}
            aria-label="Configurações do canal"
            className="grid h-8 w-8 place-items-center rounded-lg border border-linha bg-superficie text-tinta-2 transition-colors hover:text-tinta"
          >
            <Settings2 size={15} />
          </Link>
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
              canal={canal}
              aoAdicionar={() => aoAdicionar(coluna.id)}
              criando={criando}
            />
          ))}
        </div>

        <DragOverlay>
          {emArrasto && <Cartao conteudo={emArrasto} canal={canal} arrastavel={false} />}
        </DragOverlay>
      </DndContext>

      <PainelCard canal={canal} />
    </div>
  );
}

function Coluna({
  id,
  nome,
  itens,
  canal,
  aoAdicionar,
  criando,
}: {
  id: Status;
  nome: string;
  itens: Conteudo[];
  canal: Canal;
  aoAdicionar: () => void;
  criando: boolean;
}) {
  const { setNodeRef, isOver } = useDroppable({ id });

  return (
    <section className="flex w-[268px] shrink-0 flex-col">
      <div className="mb-2 flex items-center gap-2 px-1">
        <h2 className="text-[13px] font-semibold">{nome}</h2>
        <span className="font-mono text-[11px] text-tinta-3">{itens.length}</span>
        <button
          onClick={aoAdicionar}
          disabled={criando}
          aria-label={`Adicionar em ${nome}`}
          className="ml-auto grid h-6 w-6 place-items-center rounded text-tinta-3 transition-colors hover:bg-superficie hover:text-tinta disabled:pointer-events-none disabled:opacity-50"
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
            <Cartao key={conteudo.id} conteudo={conteudo} canal={canal} arrastavel />
          ))}
        </SortableContext>

        {itens.length === 0 && (
          <button
            onClick={aoAdicionar}
            disabled={criando}
            className="m-1 rounded-lg border border-dashed border-linha py-6 text-[13px] text-tinta-3 transition-colors hover:border-acao hover:text-acao disabled:pointer-events-none disabled:opacity-50"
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
  canal,
  arrastavel,
}: {
  conteudo: Conteudo;
  canal: Canal;
  arrastavel: boolean;
}) {
  const { abrir, comentariosPorConteudo } = useQuadro();
  const sortable = useSortable({ id: conteudo.id, disabled: !arrastavel });
  const dias = diasAte(conteudo.publicarEm);
  const nomeTipo = canal?.tipos.find((t) => t.id === conteudo.tipoId)?.nome ?? null;
  const comentarios = comentariosPorConteudo(conteudo.id);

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
        {nomeTipo && (
          <span
            className="rounded px-1.5 py-0.5 font-mono text-[9px] tracking-wider uppercase"
            style={{ background: `${canal?.cor}14`, color: canal?.cor }}
          >
            {nomeTipo}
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
          {conteudo.totalAnexos > 0 && (
            <span className="flex items-center gap-0.5 font-mono text-[10px]">
              <Paperclip size={11} /> {conteudo.totalAnexos}
            </span>
          )}
          {comentarios.length > 0 && (
            <span className="flex items-center gap-0.5 font-mono text-[10px]">
              <MessageSquare size={11} /> {comentarios.length}
            </span>
          )}
        </span>
      </div>
    </article>
  );
}
