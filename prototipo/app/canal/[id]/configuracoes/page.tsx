"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowUp, Plus, Trash2, UserMinus, Link as LinkIcon, Copy } from "lucide-react";
import { useLoja } from "@/lib/loja";
import { atualizarCanalAction, excluirCanalAction } from "@/lib/canais/acoes";
import { atualizarTipoAction, criarTipoAction, excluirTipoAction } from "@/lib/tipos-conteudo/acoes";
import { PLATAFORMAS } from "@/lib/canais/presets";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { listarMembros } from "@/lib/membros/consultas";
import { removerMembroAction } from "@/lib/membros/acoes";
import { buscarConviteAtivo } from "@/lib/convites/consultas";
import { gerarConviteAction, revogarConviteAction } from "@/lib/convites/acoes";
import { useToasts } from "@/lib/toasts";
import type { Membro } from "@/lib/membros/tipos";
import type { Convite } from "@/lib/convites/tipos";

export default function ConfiguracoesCanal() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { canalPorId, usuarioId } = useLoja();
  const { mostrar } = useToasts();
  const canal = canalPorId(id);

  const [nome, setNome] = useState(canal?.nome ?? "");
  const [plataforma, setPlataforma] = useState(canal?.plataforma ?? PLATAFORMAS[0]);
  const [novoTipo, setNovoTipo] = useState("");
  const [confirmacaoExclusao, setConfirmacaoExclusao] = useState("");
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [membros, setMembros] = useState<Membro[]>([]);
  const [convite, setConvite] = useState<Convite | null>(null);
  const [carregandoConvite, setCarregandoConvite] = useState(false);
  const [copiado, setCopiado] = useState(false);

  useEffect(() => {
    if (!canal) return;
    const supabase = criarClienteNavegador();
    listarMembros(supabase, canal.id)
      .then(setMembros)
      .catch(() => mostrar("Não foi possível carregar os membros."));
    buscarConviteAtivo(supabase, canal.id)
      .then(setConvite)
      .catch(() => mostrar("Não foi possível carregar o convite ativo."));
  }, [canal?.id]);

  if (!canal) {
    return (
      <div className="mx-auto max-w-2xl px-5 py-16 text-center">
        <p className="text-tinta-2">Você não tem acesso a este canal.</p>
      </div>
    );
  }

  if (canal.ownerId !== usuarioId) {
    return (
      <div className="mx-auto max-w-2xl px-5 py-16 text-center">
        <p className="text-tinta-2">Só o dono do canal pode ver as configurações.</p>
      </div>
    );
  }

  async function salvarDados(evento: React.FormEvent) {
    evento.preventDefault();
    setSalvando(true);
    setErro("");
    const resultado = await atualizarCanalAction(canal!.id, { nome, plataforma });
    setSalvando(false);
    if (!resultado.ok) setErro(resultado.erro);
  }

  async function adicionarTipo(evento: React.FormEvent) {
    evento.preventDefault();
    if (!novoTipo.trim()) return;
    setErro("");
    const proximaOrdem = canal!.tipos.length === 0 ? 0 : Math.max(...canal!.tipos.map((t) => t.ordem)) + 1;
    const resultado = await criarTipoAction(canal!.id, novoTipo.trim(), proximaOrdem);
    if (resultado.ok) {
      setNovoTipo("");
    } else {
      setErro(resultado.erro);
    }
  }

  async function moverTipo(indice: number, direcao: -1 | 1) {
    const tipos = [...canal!.tipos].sort((a, b) => a.ordem - b.ordem);
    const vizinho = tipos[indice + direcao];
    if (!vizinho) return;
    const atual = tipos[indice];
    setErro("");
    const [r1, r2] = await Promise.all([
      atualizarTipoAction(atual.id, { ordem: vizinho.ordem }),
      atualizarTipoAction(vizinho.id, { ordem: atual.ordem }),
    ]);
    if (!r1.ok) setErro(r1.erro);
    else if (!r2.ok) setErro(r2.erro);
  }

  async function removerTipo(id: string) {
    setErro("");
    const resultado = await excluirTipoAction(id);
    if (!resultado.ok) setErro(resultado.erro);
  }

  async function excluirCanal() {
    if (confirmacaoExclusao !== canal!.nome) return;
    const resultado = await excluirCanalAction(canal!.id);
    if (resultado.ok) {
      router.push("/");
    } else {
      setErro(resultado.erro);
    }
  }

  async function aoGerarConvite() {
    if (!canal) return;
    setCarregandoConvite(true);
    const resultado = await gerarConviteAction(canal.id);
    if (resultado.ok) {
      const supabase = criarClienteNavegador();
      const novo = await buscarConviteAtivo(supabase, canal.id);
      setConvite(novo);
    } else {
      setErro(resultado.erro);
    }
    setCarregandoConvite(false);
  }

  async function aoRevogarConvite() {
    if (!canal) return;
    const resultado = await revogarConviteAction(canal.id);
    if (resultado.ok) {
      const supabase = criarClienteNavegador();
      const atual = await buscarConviteAtivo(supabase, canal.id);
      setConvite(atual);
    } else {
      setErro(resultado.erro);
    }
  }

  async function aoRemoverMembro(userId: string) {
    if (!canal) return;
    const resultado = await removerMembroAction(canal.id, userId);
    if (resultado.ok) {
      setMembros((atual) => atual.filter((m) => m.userId !== userId));
    } else {
      setErro(resultado.erro);
    }
  }

  function linkDoConvite(token: string) {
    return `${window.location.origin}/convite/${token}`;
  }

  async function aoCopiarLink() {
    if (!convite) return;
    await navigator.clipboard.writeText(linkDoConvite(convite.token));
    setCopiado(true);
    setTimeout(() => setCopiado(false), 2000);
  }

  const tiposOrdenados = [...canal.tipos].sort((a, b) => a.ordem - b.ordem);

  return (
    <div className="mx-auto max-w-2xl px-5 py-8 md:px-8">
      <Link
        href={`/canal/${canal.id}`}
        className="mb-5 flex items-center gap-1.5 text-sm text-tinta-2 transition-colors hover:text-tinta"
      >
        <ArrowLeft size={15} /> Voltar para o quadro
      </Link>

      <h1 className="font-display text-2xl font-extrabold tracking-tight">Configurações do canal</h1>

      {erro && <p className="mt-3 text-sm text-alerta">{erro}</p>}

      <section className="mt-6 rounded-xl border border-linha bg-superficie p-5">
        <h2 className="mono-etiqueta mb-3">Dados do canal</h2>
        <form onSubmit={salvarDados} className="flex flex-col gap-3">
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="mono-etiqueta">Nome</span>
            <input
              required
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              className="rounded-lg border border-linha bg-papel px-3 py-2 text-sm outline-none focus-visible:border-acao"
            />
          </label>
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="mono-etiqueta">Plataforma</span>
            <select
              value={plataforma}
              onChange={(e) => setPlataforma(e.target.value)}
              className="w-fit rounded-lg border border-linha bg-papel px-3 py-2 text-sm outline-none focus-visible:border-acao"
            >
              {PLATAFORMAS.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
          <button
            type="submit"
            disabled={salvando}
            className="mt-1 w-fit rounded-lg bg-acao px-3 py-2 text-sm font-medium text-sobre-acao transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            {salvando ? "Salvando..." : "Salvar"}
          </button>
        </form>
      </section>

      <section className="mt-5 rounded-xl border border-linha bg-superficie p-5">
        <h2 className="mono-etiqueta mb-3">Tipos de conteúdo</h2>
        <div className="flex flex-col gap-1.5">
          {tiposOrdenados.map((tipo, indice) => (
            <div key={tipo.id} className="flex items-center gap-2 rounded-lg border border-linha px-3 py-2 text-sm">
              <span className="flex-1">{tipo.nome}</span>
              <button
                onClick={() => moverTipo(indice, -1)}
                disabled={indice === 0}
                aria-label={`Mover ${tipo.nome} para cima`}
                className="grid h-6 w-6 place-items-center rounded text-tinta-3 transition-colors hover:bg-papel hover:text-tinta disabled:opacity-30"
              >
                <ArrowUp size={13} />
              </button>
              <button
                onClick={() => moverTipo(indice, 1)}
                disabled={indice === tiposOrdenados.length - 1}
                aria-label={`Mover ${tipo.nome} para baixo`}
                className="grid h-6 w-6 place-items-center rounded text-tinta-3 transition-colors hover:bg-papel hover:text-tinta disabled:opacity-30"
              >
                <ArrowDown size={13} />
              </button>
              <button
                onClick={() => removerTipo(tipo.id)}
                aria-label={`Excluir ${tipo.nome}`}
                className="grid h-6 w-6 place-items-center rounded text-tinta-3 transition-colors hover:bg-papel hover:text-alerta"
              >
                <Trash2 size={13} />
              </button>
            </div>
          ))}
        </div>
        <form onSubmit={adicionarTipo} className="mt-3 flex gap-2">
          <input
            value={novoTipo}
            onChange={(e) => setNovoTipo(e.target.value)}
            placeholder="Novo tipo de conteúdo"
            className="flex-1 rounded-lg border border-linha bg-papel px-3 py-2 text-sm outline-none focus-visible:border-acao"
          />
          <button className="flex items-center gap-1.5 rounded-lg border border-linha px-3 py-2 text-sm text-tinta-2 transition-colors hover:text-tinta">
            <Plus size={15} /> Adicionar
          </button>
        </form>
      </section>

      <section className="mt-5 rounded-xl border border-linha bg-superficie p-5">
        <h2 className="mono-etiqueta mb-3">Membros</h2>
        <div className="flex flex-col gap-1.5">
          {membros.map((m) => (
            <div key={m.userId} className="flex items-center gap-2.5 rounded-lg border border-linha px-3 py-2 text-sm">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-papel font-mono text-[9px] font-bold text-tinta-2">
                {m.nome.slice(0, 2).toUpperCase()}
              </span>
              <span className="flex-1 truncate">{m.nome}</span>
              <span className="mono-etiqueta">{m.papel === "owner" ? "dono" : "membro"}</span>
              {m.papel !== "owner" && (
                <button
                  onClick={() => aoRemoverMembro(m.userId)}
                  aria-label={`Remover ${m.nome}`}
                  className="grid h-6 w-6 place-items-center rounded text-tinta-3 transition-colors hover:bg-papel hover:text-alerta"
                >
                  <UserMinus size={13} />
                </button>
              )}
            </div>
          ))}
        </div>
      </section>

      <section className="mt-5 rounded-xl border border-linha bg-superficie p-5">
        <h2 className="mono-etiqueta mb-3">Convite</h2>
        {convite ? (
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <input
                readOnly
                value={linkDoConvite(convite.token)}
                className="flex-1 rounded-lg border border-linha bg-papel px-3 py-2 font-mono text-[12px] outline-none"
              />
              <button
                onClick={aoCopiarLink}
                className="flex items-center gap-1.5 rounded-lg border border-linha px-3 py-2 text-sm text-tinta-2 transition-colors hover:text-tinta"
              >
                <Copy size={14} /> {copiado ? "Copiado" : "Copiar"}
              </button>
            </div>
            <p className="text-sm text-tinta-2">
              Válido por 7 dias a partir da criação. Qualquer pessoa com este link entra no canal como membro.
            </p>
            <button
              onClick={aoRevogarConvite}
              className="w-fit rounded-lg border border-linha px-3 py-2 text-sm text-alerta transition-colors hover:bg-papel"
            >
              Revogar link
            </button>
          </div>
        ) : (
          <button
            onClick={aoGerarConvite}
            disabled={carregandoConvite}
            className="flex w-fit items-center gap-1.5 rounded-lg bg-acao px-3 py-2 text-sm font-medium text-sobre-acao transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            <LinkIcon size={14} /> {carregandoConvite ? "Gerando..." : "Gerar link de convite"}
          </button>
        )}
      </section>

      <section className="mt-5 rounded-xl border border-linha bg-superficie p-5">
        <h2 className="mono-etiqueta mb-3 text-alerta">Excluir canal</h2>
        <p className="text-sm text-tinta-2">
          Esta ação não pode ser desfeita. Todos os conteúdos do canal serão perdidos. Digite{" "}
          <strong className="text-tinta">{canal.nome}</strong> para confirmar.
        </p>
        <div className="mt-3 flex gap-2">
          <input
            value={confirmacaoExclusao}
            onChange={(e) => setConfirmacaoExclusao(e.target.value)}
            className="flex-1 rounded-lg border border-linha bg-papel px-3 py-2 text-sm outline-none focus-visible:border-acao"
          />
          <button
            onClick={excluirCanal}
            disabled={confirmacaoExclusao !== canal.nome}
            className="rounded-lg bg-alerta px-3 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-40"
          >
            Excluir canal
          </button>
        </div>
      </section>
    </div>
  );
}
