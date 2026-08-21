"use client";

import { useEffect, useRef, useState } from "react";
import {
  Bold,
  Check,
  ImagePlus,
  Italic,
  Link2,
  List,
  Quote,
  Trash2,
  Type,
  X,
} from "lucide-react";
import { EditorContent, useEditor } from "@tiptap/react";
import { BubbleMenu } from "@tiptap/react/menus";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import { COLUNAS, diasAte } from "@/lib/loja";
import { useQuadro } from "@/lib/quadro";
import { useToasts } from "@/lib/toasts";
import type { Canal } from "@/lib/canais/tipos";

function hostnameSeguro(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
}

function formatarQuando(iso: string): string {
  const minutos = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (minutos < 1) return "agora";
  if (minutos < 60) return `há ${minutos} min`;
  const horas = Math.round(minutos / 60);
  if (horas < 24) return `há ${horas} h`;
  const dias = Math.round(horas / 24);
  return `há ${dias} d`;
}

export default function PainelCard({ canal }: { canal: Canal }) {
  const {
    conteudos,
    aberto,
    abrir,
    atualizar,
    remover,
    comentariosPorConteudo,
    comentar,
    anexosPorConteudo,
    carregarAnexos,
    carregarComentarios,
    enviarImagem,
    adicionarLink,
    removerAnexo,
  } = useQuadro();
  const { mostrar } = useToasts();
  const conteudo = conteudos.find((c) => c.id === aberto) ?? null;
  const [salvo, setSalvo] = useState(false);
  const [novoComentario, setNovoComentario] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [linkNome, setLinkNome] = useState("");
  const [enviandoImagem, setEnviandoImagem] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function salvarComAtraso(campos: Parameters<typeof atualizar>[1]) {
    if (!conteudo) return;
    atualizar(conteudo.id, campos);
    if (timer.current) clearTimeout(timer.current);
    setSalvo(false);
    timer.current = setTimeout(() => setSalvo(true), 800);
  }

  const editor = useEditor({
    extensions: [StarterKit, Placeholder.configure({ placeholder: "Comece a escrever o roteiro…" })],
    content: conteudo?.roteiro ?? "",
    immediatelyRender: false,
    onUpdate: ({ editor }) => {
      if (conteudo) salvarComAtraso({ roteiro: editor.getHTML() });
    },
    editorProps: {
      attributes: { class: "editor-roteiro min-h-40 text-[15px] leading-relaxed outline-none" },
    },
  });

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && abrir(null);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [abrir]);

  useEffect(() => {
    if (!editor || !conteudo) return;
    if (editor.isFocused) return;
    if (editor.getHTML() !== conteudo.roteiro) {
      editor.commands.setContent(conteudo.roteiro, { emitUpdate: false });
    }
  }, [editor, conteudo?.id, conteudo?.roteiro]);

  useEffect(() => {
    if (aberto) carregarAnexos(aberto);
  }, [aberto, carregarAnexos]);

  useEffect(() => {
    if (aberto) carregarComentarios(aberto);
  }, [aberto, carregarComentarios]);

  if (!conteudo) return null;

  const dias = diasAte(conteudo.publicarEm);
  const comentarios = comentariosPorConteudo(conteudo.id);
  const anexos = anexosPorConteudo(conteudo.id);

  async function aoEscolherArquivo(evento: React.ChangeEvent<HTMLInputElement>) {
    const arquivo = evento.target.files?.[0];
    evento.target.value = "";
    if (!arquivo || !conteudo) return;
    setEnviandoImagem(true);
    await enviarImagem(conteudo.id, arquivo);
    setEnviandoImagem(false);
  }

  async function aoAdicionarLink(evento: React.FormEvent) {
    evento.preventDefault();
    if (!linkUrl.trim() || !conteudo) return;

    let urlValida: URL;
    try {
      urlValida = new URL(linkUrl.trim());
    } catch {
      mostrar("Digite uma URL válida (começando com http:// ou https://).");
      return;
    }
    if (urlValida.protocol !== "http:" && urlValida.protocol !== "https:") {
      mostrar("Só são aceitos links http:// ou https://.");
      return;
    }

    await adicionarLink(conteudo.id, { url: urlValida.toString(), nome: linkNome.trim() || urlValida.toString() });
    setLinkUrl("");
    setLinkNome("");
  }

  const botaoFerramenta =
    "grid h-8 w-8 place-items-center rounded-md text-tinta-2 transition-colors hover:bg-papel hover:text-tinta";

  return (
    <>
      <div
        className="fixed inset-0 z-40 bg-tinta/15 backdrop-blur-[1px]"
        onClick={() => abrir(null)}
      />
      <aside className="fixed top-0 right-0 z-50 flex h-full w-full max-w-[540px] flex-col border-l border-linha bg-superficie shadow-[-24px_0_60px_-30px_rgba(20,22,26,0.4)]">
        <header className="flex items-center justify-between border-b border-linha px-5 py-3">
          <div className="flex items-center gap-2">
            <span
              className="grid h-5 w-5 place-items-center rounded font-mono text-[8px] font-bold text-white"
              style={{ background: canal.cor }}
            >
              {canal.inicial}
            </span>
            <span className="mono-etiqueta">{canal.nome}</span>
            <span className="mono-etiqueta">/</span>
            <span className="mono-etiqueta">{COLUNAS.find((c) => c.id === conteudo.status)?.nome}</span>
          </div>
          <div className="flex items-center gap-1">
            <span
              className={`mr-1 flex items-center gap-1 font-mono text-[10px] tracking-wider text-tinta-3 transition-opacity ${
                salvo ? "opacity-100" : "opacity-0"
              }`}
            >
              <Check size={11} /> SALVO
            </span>
            <button
              onClick={() => {
                remover(conteudo.id);
                abrir(null);
              }}
              aria-label="Excluir conteúdo"
              className={botaoFerramenta}
            >
              <Trash2 size={15} />
            </button>
            <button onClick={() => abrir(null)} aria-label="Fechar" className={botaoFerramenta}>
              <X size={16} />
            </button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          <input
            value={conteudo.titulo}
            onChange={(e) => salvarComAtraso({ titulo: e.target.value })}
            placeholder="Título do conteúdo"
            className="w-full bg-transparent font-display text-[26px] leading-tight font-bold tracking-tight outline-none placeholder:text-tinta-3"
          />

          <div className="mt-5 grid grid-cols-[88px_1fr] items-center gap-y-2.5 border-y border-linha py-4 text-sm">
            <span className="mono-etiqueta">Tipo</span>
            <select
              value={conteudo.tipoId ?? ""}
              onChange={(e) => salvarComAtraso({ tipoId: e.target.value || null })}
              className="w-fit rounded-md border border-linha bg-papel px-2 py-1 text-sm text-tinta outline-none focus:border-acao"
            >
              <option value="" className="bg-papel text-tinta">
                Ainda não definido
              </option>
              {canal.tipos.map((t) => (
                <option key={t.id} value={t.id} className="bg-papel text-tinta">
                  {t.nome}
                </option>
              ))}
            </select>

            <span className="mono-etiqueta">Prazo</span>
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={conteudo.publicarEm ?? ""}
                onChange={(e) => salvarComAtraso({ publicarEm: e.target.value || null })}
                className="rounded-md border border-linha px-2 py-1 font-mono text-[13px] outline-none focus:border-acao"
              />
              {dias !== null && conteudo.status !== "publicado" && (
                <span
                  className="rounded px-1.5 py-0.5 font-mono text-[10px] font-bold text-white"
                  style={{
                    background:
                      dias < 0 ? "var(--color-alerta)" : dias <= 3 ? "var(--color-ambar)" : "var(--color-tinta-3)",
                  }}
                >
                  {dias < 0 ? `${-dias} D DE ATRASO` : dias === 0 ? "HOJE" : `EM ${dias} D`}
                </span>
              )}
            </div>
          </div>

          <section className="mt-5">
            <p className="mono-etiqueta mb-2">Notas da ideia</p>
            <textarea
              value={conteudo.notas}
              onChange={(e) => salvarComAtraso({ notas: e.target.value })}
              placeholder="De onde veio, qual o ângulo, o que não pode faltar."
              rows={3}
              className="w-full resize-none rounded-lg bg-papel px-3 py-2.5 text-sm leading-relaxed outline-none placeholder:text-tinta-3 focus:ring-1 focus:ring-acao"
            />
          </section>

          <section className="mt-6">
            <p className="mono-etiqueta mb-2">Roteiro</p>
            {editor && (
              <BubbleMenu editor={editor} className="flex items-center gap-0.5 rounded-lg border border-linha bg-superficie p-1 shadow-[0_8px_24px_-8px_rgba(20,22,26,0.35)]">
                <button
                  onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
                  aria-label="Título"
                  className={`${botaoFerramenta} ${editor.isActive("heading", { level: 2 }) ? "bg-acao-fraca text-acao" : ""}`}
                >
                  <Type size={14} />
                </button>
                <button
                  onClick={() => editor.chain().focus().toggleBold().run()}
                  aria-label="Negrito"
                  className={`${botaoFerramenta} ${editor.isActive("bold") ? "bg-acao-fraca text-acao" : ""}`}
                >
                  <Bold size={14} />
                </button>
                <button
                  onClick={() => editor.chain().focus().toggleItalic().run()}
                  aria-label="Itálico"
                  className={`${botaoFerramenta} ${editor.isActive("italic") ? "bg-acao-fraca text-acao" : ""}`}
                >
                  <Italic size={14} />
                </button>
                <button
                  onClick={() => editor.chain().focus().toggleBulletList().run()}
                  aria-label="Lista"
                  className={`${botaoFerramenta} ${editor.isActive("bulletList") ? "bg-acao-fraca text-acao" : ""}`}
                >
                  <List size={14} />
                </button>
                <button
                  onClick={() => editor.chain().focus().toggleBlockquote().run()}
                  aria-label="Citação"
                  className={`${botaoFerramenta} ${editor.isActive("blockquote") ? "bg-acao-fraca text-acao" : ""}`}
                >
                  <Quote size={14} />
                </button>
              </BubbleMenu>
            )}
            <EditorContent editor={editor} className="rounded-lg border border-transparent focus-within:border-linha focus-within:px-3" />
          </section>

          <section className="mt-6">
            <p className="mono-etiqueta mb-2">Anexos</p>
            <div className="flex flex-col gap-1.5">
              {anexos.map((a) => (
                <div
                  key={a.id}
                  className="flex items-center gap-2.5 rounded-lg border border-linha px-3 py-2 text-sm"
                >
                  {a.tipo === "imagem" ? (
                    <a href={a.urlExibicao} target="_blank" rel="noreferrer" className="shrink-0">
                      <img src={a.urlExibicao} alt={a.nome ?? ""} className="h-8 w-8 rounded object-cover" />
                    </a>
                  ) : (
                    <a href={a.url} target="_blank" rel="noreferrer" className="shrink-0">
                      <img
                        src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(hostnameSeguro(a.url))}&sz=32`}
                        alt=""
                        className="h-4 w-4"
                      />
                    </a>
                  )}
                  <a
                    href={a.tipo === "link" ? a.url : undefined}
                    target={a.tipo === "link" ? "_blank" : undefined}
                    rel="noreferrer"
                    className="truncate"
                  >
                    {a.nome ?? a.url}
                  </a>
                  <span className="mono-etiqueta ml-auto">{a.tipo}</span>
                  <button
                    onClick={() => removerAnexo(conteudo.id, a.id)}
                    aria-label={`Remover ${a.nome ?? "anexo"}`}
                    className="grid h-6 w-6 shrink-0 place-items-center rounded text-tinta-3 transition-colors hover:bg-papel hover:text-alerta"
                  >
                    <X size={13} />
                  </button>
                </div>
              ))}

              <div className="flex gap-2">
                <label className="flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-linha py-2.5 text-sm text-tinta-2 transition-colors hover:border-acao hover:text-acao">
                  <ImagePlus size={15} /> {enviandoImagem ? "Enviando..." : "Enviar imagem"}
                  <input type="file" accept="image/*" className="hidden" disabled={enviandoImagem} onChange={aoEscolherArquivo} />
                </label>
              </div>

              <form onSubmit={aoAdicionarLink} className="flex gap-2">
                <input
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                  placeholder="https://..."
                  className="flex-1 rounded-lg border border-linha bg-papel px-3 py-2 text-sm outline-none placeholder:text-tinta-3 focus-visible:border-acao"
                />
                <input
                  value={linkNome}
                  onChange={(e) => setLinkNome(e.target.value)}
                  placeholder="Nome (opcional)"
                  className="w-32 rounded-lg border border-linha bg-papel px-3 py-2 text-sm outline-none placeholder:text-tinta-3 focus-visible:border-acao"
                />
                <button className="flex items-center gap-1.5 rounded-lg border border-linha px-3 py-2 text-sm text-tinta-2 transition-colors hover:text-tinta">
                  <Link2 size={15} /> Adicionar
                </button>
              </form>
            </div>
          </section>

          <section className="mt-6 pb-4">
            <p className="mono-etiqueta mb-2">Comentários</p>
            <div className="flex flex-col gap-3">
              {comentarios.map((k) => (
                <div key={k.id} className="flex gap-2.5">
                  <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-papel font-mono text-[9px] font-bold text-tinta-2">
                    {k.autorNome.slice(0, 2).toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <p className="text-[13px]">
                      <span className="font-semibold">{k.autorNome}</span>{" "}
                      <span className="font-mono text-[11px] text-tinta-3">{formatarQuando(k.criadoEm)}</span>
                    </p>
                    <p className="text-sm text-tinta-2">{k.texto}</p>
                  </div>
                </div>
              ))}
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!novoComentario.trim() || !conteudo) return;
                  const texto = novoComentario.trim();
                  try {
                    await comentar(conteudo.id, texto);
                    setNovoComentario("");
                  } catch {
                    // Mantém o texto no campo para o usuário tentar de novo — o
                    // toast de erro já foi mostrado pelo contexto (lib/quadro.tsx).
                  }
                }}
                className="flex gap-2"
              >
                <input
                  value={novoComentario}
                  onChange={(e) => setNovoComentario(e.target.value)}
                  placeholder="Escrever um comentário"
                  className="flex-1 rounded-lg bg-papel px-3 py-2 text-sm outline-none placeholder:text-tinta-3 focus:ring-1 focus:ring-acao"
                />
                <button className="rounded-lg bg-acao px-3.5 text-sm font-medium text-sobre-acao transition-opacity hover:opacity-90">
                  Enviar
                </button>
              </form>
            </div>
          </section>
        </div>
      </aside>
    </>
  );
}
