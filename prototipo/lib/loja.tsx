"use client";

import { createContext, useContext, useMemo, useState } from "react";

export type Status = "ideia" | "roteiro" | "edicao" | "pronto" | "publicado";

export const COLUNAS: { id: Status; nome: string }[] = [
  { id: "ideia", nome: "Ideia" },
  { id: "roteiro", nome: "Roteiro" },
  { id: "edicao", nome: "Em edição" },
  { id: "pronto", nome: "Pronto para postar" },
  { id: "publicado", nome: "Publicado" },
];

export type Canal = {
  id: string;
  nome: string;
  plataforma: string;
  cor: string;
  inicial: string;
  tipos: string[];
  membros: { nome: string; inicial: string }[];
};

export type Anexo = { id: string; tipo: "imagem" | "link"; nome: string; url: string };
export type Comentario = { id: string; autor: string; inicial: string; texto: string; quando: string };

export type Conteudo = {
  id: string;
  canalId: string;
  titulo: string;
  tipo: string | null;
  notas: string;
  roteiro: string;
  status: Status;
  publicarEm: string | null;
  anexos: Anexo[];
  comentarios: Comentario[];
};

export const CANAIS: Canal[] = [
  {
    id: "responde",
    nome: "Cristofer Responde",
    plataforma: "YouTube",
    cor: "#3b2fe0",
    inicial: "CR",
    tipos: ["Vídeo longo", "Shorts"],
    membros: [
      { nome: "Você", inicial: "VC" },
      { nome: "Marina (edição)", inicial: "MA" },
    ],
  },
  {
    id: "cortes",
    nome: "Cortes do Cristofer",
    plataforma: "TikTok",
    cor: "#0f9b8e",
    inicial: "CC",
    tipos: ["Corte", "Original"],
    membros: [{ nome: "Você", inicial: "VC" }],
  },
  {
    id: "sinal",
    nome: "Sinal Aberto",
    plataforma: "Podcast",
    cor: "#c2410c",
    inicial: "SA",
    tipos: ["Episódio", "Trecho"],
    membros: [
      { nome: "Você", inicial: "VC" },
      { nome: "Rafa (roteiro)", inicial: "RA" },
      { nome: "Marina (edição)", inicial: "MA" },
    ],
  },
];

function dia(offset: number) {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + offset);
  return d.toISOString().slice(0, 10);
}

const ROTEIRO_EXEMPLO =
  "<h2>Abertura</h2><p>Entrar sem vinheta. Primeira frase já com a promessa: em oito minutos você entende por que seu roteiro trava sempre no mesmo ponto.</p><h2>Bloco 1 — o problema</h2><p>Mostrar a tela do Notion com dezessete páginas soltas. Deixar o silêncio pesar dois segundos antes de cortar.</p><ul><li>Ideia sem canal vira ideia sem dono</li><li>Roteiro em outro app vira roteiro esquecido</li></ul><blockquote>Ninguém perde ideia por falta de criatividade. Perde por falta de lugar.</blockquote><h2>Encerramento</h2><p>Chamada para o próximo episódio, sem pedir inscrição.</p>";

const INICIAL: Conteudo[] = [
  {
    id: "c1",
    canalId: "responde",
    titulo: "Por que seu roteiro trava sempre no mesmo ponto",
    tipo: "Vídeo longo",
    notas: "Nasceu de um comentário do episódio 12. Ângulo: o problema é organizacional, não criativo.",
    roteiro: ROTEIRO_EXEMPLO,
    status: "roteiro",
    publicarEm: dia(2),
    anexos: [
      { id: "a1", tipo: "link", nome: "Comentário que gerou a ideia", url: "https://youtube.com/watch?v=exemplo" },
      { id: "a2", tipo: "imagem", nome: "referencia-thumb.png", url: "" },
    ],
    comentarios: [
      { id: "k1", autor: "Rafa", inicial: "RA", texto: "O bloco 1 está longo. Corta a parte do Notion pela metade.", quando: "há 2 h" },
    ],
  },
  {
    id: "c2",
    canalId: "responde",
    titulo: "Montei um estúdio inteiro com R$ 800",
    tipo: "Vídeo longo",
    notas: "Listar cada item com preço na tela. Não comprar nada novo — usar o que já tenho.",
    roteiro: "",
    status: "ideia",
    publicarEm: null,
    anexos: [],
    comentarios: [],
  },
  {
    id: "c3",
    canalId: "responde",
    titulo: "3 erros de áudio que ninguém te conta",
    tipo: "Shorts",
    notas: "",
    roteiro: "<p>Erro 1: gravar de costas para a janela.</p>",
    status: "edicao",
    publicarEm: dia(-1),
    anexos: [],
    comentarios: [
      { id: "k2", autor: "Marina", inicial: "MA", texto: "Faltou o arquivo bruto na pasta compartilhada.", quando: "ontem" },
    ],
  },
  {
    id: "c4",
    canalId: "responde",
    titulo: "Respondendo os comentários mais ácidos",
    tipo: "Vídeo longo",
    notas: "",
    roteiro: "",
    status: "pronto",
    publicarEm: dia(5),
    anexos: [],
    comentarios: [],
  },
  {
    id: "c5",
    canalId: "responde",
    titulo: "A câmera não importa (prova em 4 minutos)",
    tipo: "Vídeo longo",
    notas: "",
    roteiro: "",
    status: "publicado",
    publicarEm: dia(-6),
    anexos: [],
    comentarios: [],
  },
  {
    id: "c6",
    canalId: "cortes",
    titulo: "Corte: o silêncio de dois segundos",
    tipo: "Corte",
    notas: "Trecho 14:20 do episódio 12.",
    roteiro: "",
    status: "pronto",
    publicarEm: dia(1),
    anexos: [],
    comentarios: [],
  },
  {
    id: "c7",
    canalId: "cortes",
    titulo: "Corte: pergunta da Marina sobre microfone",
    tipo: "Corte",
    notas: "",
    roteiro: "",
    status: "ideia",
    publicarEm: null,
    anexos: [],
    comentarios: [],
  },
  {
    id: "c8",
    canalId: "cortes",
    titulo: "Original: rotina de gravação em 30 s",
    tipo: "Original",
    notas: "",
    roteiro: "",
    status: "edicao",
    publicarEm: dia(3),
    anexos: [],
    comentarios: [],
  },
  {
    id: "c9",
    canalId: "sinal",
    titulo: "Ep. 13 — Quem edita decide",
    tipo: "Episódio",
    notas: "Convidada: Marina. Pauta em três blocos, sem roteiro fechado.",
    roteiro: "<h2>Blocos</h2><p>1. Como ela entrou na edição. 2. A briga do corte. 3. O que ela mudaria no meu canal.</p>",
    status: "roteiro",
    publicarEm: dia(6),
    anexos: [{ id: "a3", tipo: "link", nome: "Pauta compartilhada", url: "https://exemplo.com/pauta" }],
    comentarios: [],
  },
  {
    id: "c10",
    canalId: "sinal",
    titulo: "Ep. 14 — O algoritmo não é seu chefe",
    tipo: "Episódio",
    notas: "",
    roteiro: "",
    status: "ideia",
    publicarEm: null,
    anexos: [],
    comentarios: [],
  },
  {
    id: "c11",
    canalId: "sinal",
    titulo: "Trecho: a parte sobre desistir",
    tipo: "Trecho",
    notas: "",
    roteiro: "",
    status: "publicado",
    publicarEm: dia(-3),
    anexos: [],
    comentarios: [],
  },
  {
    id: "c12",
    canalId: "sinal",
    titulo: "Ep. 12 — Ninguém perde ideia por falta de criatividade",
    tipo: "Episódio",
    notas: "",
    roteiro: "",
    status: "publicado",
    publicarEm: dia(-10),
    anexos: [],
    comentarios: [],
  },
];

type Ctx = {
  conteudos: Conteudo[];
  mover: (id: string, status: Status, indice: number) => void;
  atualizar: (id: string, campos: Partial<Conteudo>) => void;
  criar: (canalId: string, status: Status) => string;
  remover: (id: string) => void;
  comentar: (id: string, texto: string) => void;
  aberto: string | null;
  abrir: (id: string | null) => void;
};

const Contexto = createContext<Ctx | null>(null);

export function Loja({ children }: { children: React.ReactNode }) {
  const [conteudos, setConteudos] = useState<Conteudo[]>(INICIAL);
  const [aberto, abrir] = useState<string | null>(null);

  const valor = useMemo<Ctx>(
    () => ({
      conteudos,
      aberto,
      abrir,
      mover: (id, status, indice) =>
        setConteudos((atual) => {
          const alvo = atual.find((c) => c.id === id);
          if (!alvo) return atual;
          const resto = atual.filter((c) => c.id !== id);
          const naColuna = resto.filter((c) => c.canalId === alvo.canalId && c.status === status);
          const vizinho = naColuna[indice];
          const posicao = vizinho ? resto.indexOf(vizinho) : resto.length;
          resto.splice(posicao, 0, { ...alvo, status });
          return resto;
        }),
      atualizar: (id, campos) =>
        setConteudos((atual) => atual.map((c) => (c.id === id ? { ...c, ...campos } : c))),
      criar: (canalId, status) => {
        const id = `n${Date.now()}`;
        setConteudos((atual) => [
          ...atual,
          {
            id,
            canalId,
            titulo: "",
            tipo: null,
            notas: "",
            roteiro: "",
            status,
            publicarEm: null,
            anexos: [],
            comentarios: [],
          },
        ]);
        return id;
      },
      remover: (id) => setConteudos((atual) => atual.filter((c) => c.id !== id)),
      comentar: (id, texto) =>
        setConteudos((atual) =>
          atual.map((c) =>
            c.id === id
              ? {
                  ...c,
                  comentarios: [
                    ...c.comentarios,
                    { id: `k${Date.now()}`, autor: "Você", inicial: "VC", texto, quando: "agora" },
                  ],
                }
              : c,
          ),
        ),
    }),
    [conteudos, aberto],
  );

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useLoja() {
  const ctx = useContext(Contexto);
  if (!ctx) throw new Error("useLoja fora da Loja");
  return ctx;
}

export const canalPorId = (id: string) => CANAIS.find((c) => c.id === id)!;

export function diasAte(iso: string | null) {
  if (!iso) return null;
  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);
  const alvo = new Date(`${iso}T12:00:00`);
  alvo.setHours(0, 0, 0, 0);
  return Math.round((alvo.getTime() - hoje.getTime()) / 86400000);
}
