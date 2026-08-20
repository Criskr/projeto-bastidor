# Fase 6 — Calendário e Sino de Notificações — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ligar os três widgets que hoje mostram um estado vazio explícito e proposital (Fita e "Próximos prazos" do dashboard, sino de notificações da sidebar, calendário) a dados reais entre canais: conteúdos com `publicar_em` marcado, de todos os canais em que o usuário é membro. O calendário ganha arrastar-para-remarcar. Esta é a última fase do MVP descrito na spec.

**Architecture:** As quatro superfícies (Fita, "Próximos prazos", sino, calendário) precisam da mesma coisa: uma lista enxuta, só-leitura, de conteúdos com prazo, **entre canais** — diferente do `Conteudo` completo e editável que `QuadroCanal` já gerencia por canal desde a Fase 3. Uma única consulta nova (`listarConteudosComPrazo`) resolve isso: como a RLS de `contents` já filtra por `e_membro(channel_id)`, um `select` sem filtro de canal já devolve exatamente os conteúdos dos canais do usuário, sem precisar enumerar canais. Os quatro widgets buscam essa lista pelo cliente (`criarClienteNavegador()`), o mesmo padrão de leitura interativa já usado em outras partes do app — página de configurações, por exemplo — porque três desses quatro widgets vivem fora de qualquer Server Component que faça sentido revalidar (o sino é renderizado uma vez no layout raiz e persiste por toda a navegação; recarregar via Server Component exigiria um novo request de página inteira a cada mudança). Um hook compartilhado (`useConteudosComPrazo`) evita repetir a mesma busca-e-estado quatro vezes.

Clicar num item de prazo (Fita, sino, calendário) navega para o quadro do canal (`/canal/[id]`) em vez de abrir o painel do card diretamente — o painel (`PainelCard`) é montado dentro de `QuadroCanal`, que é escopado a um canal específico dentro de `/canal/[id]`; abri-lo a partir de fora dessa árvore exigiria montar um `QuadroCanal` ad-hoc só para isso. Navegar para o quadro e deixar o usuário abrir o card de lá é a redução de escopo deliberada desta fase — documentada aqui, não uma lacuna silenciosa.

**Tech Stack:** Next.js 16 + TypeScript + React 19, Supabase (RLS já pronta desde a Fase 1), `@dnd-kit/core` (já em uso desde a Fase 3, reaproveitado para o arrastar-para-remarcar do calendário), Vitest.

**Spec:** `docs/superpowers/specs/2026-08-18-gestao-conteudo-design.md`

## Global Constraints

- Interface 100% em pt-BR.
- Sem shadcn/ui — seguir os tokens já estabelecidos.
- Sem novas migrations — a RLS de `contents` já cobre esta fase inteira; nenhuma tabela nova, nenhuma política nova.
- Conteúdos sem `publicar_em` continuam invisíveis nestes widgets (regra já documentada na UI do calendário desde a Fase 3: "Conteúdos sem prazo não aparecem aqui — eles vivem no kanban do canal").
- Arrastar um card no calendário para outro dia é uma escrita interativa pelo cliente (mesmo padrão de `lib/quadro.tsx`), não otimista (aguarda a escrita, depois recarrega a lista) — uma simplificação deliberada frente ao quadro kanban (que É otimista): o calendário é uma superfície de consulta cruzada entre canais, de uso menos frequente que o quadro, e não compartilha o cache local por card que tornaria uma reversão cirúrgica simples de implementar aqui.

---

## Task 1: Camada de dados de prazos entre canais

**Files:**
- Modify: `prototipo/lib/conteudos/tipos.ts`
- Modify: `prototipo/lib/conteudos/consultas.ts`
- Test: `prototipo/tests/integracao/prazos.test.ts`

**Interfaces:**
- Consumes: `tests/rls/helpers.ts`; `lib/canais/operacoes.ts` `criarCanal`; `lib/conteudos/operacoes.ts` `criarConteudo`, `atualizarConteudo`.
- Produces: tipo `ConteudoComPrazo` (`{ id, canalId, titulo, status, publicarEm }`); `listarConteudosComPrazo(supabase)`. Usada pela Task 2.

- [ ] **Step 1: Adicionar o tipo**

Em `prototipo/lib/conteudos/tipos.ts`, adicione (mantendo o `Conteudo` já existente intacto):

```ts
export type ConteudoComPrazo = {
  id: string;
  canalId: string;
  titulo: string;
  status: Status;
  publicarEm: string;
};
```

(`Status` já está importado neste arquivo, de `@/lib/loja` — reaproveite o import existente.)

- [ ] **Step 2: Escrever o teste (vai falhar)**

Crie `prototipo/tests/integracao/prazos.test.ts`:

```ts
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, criarUsuarioDeTeste, limparUsuario, type UsuarioDeTeste } from "../rls/helpers";
import { criarCanal } from "@/lib/canais/operacoes";
import { criarConteudo, atualizarConteudo } from "@/lib/conteudos/operacoes";
import { listarConteudosComPrazo } from "@/lib/conteudos/consultas";

describe("listarConteudosComPrazo", () => {
  let membro: UsuarioDeTeste;
  let estranho: UsuarioDeTeste;
  let canalId: string;
  let comPrazoId: string;
  let semPrazoId: string;

  beforeAll(async () => {
    const sufixo = Date.now();
    membro = await criarUsuarioDeTeste(`membro-${sufixo}@teste.com`);
    estranho = await criarUsuarioDeTeste(`estranho-${sufixo}@teste.com`);
    canalId = await criarCanal(membro.cliente, { nome: "Canal com prazos", plataforma: "Outro" });

    comPrazoId = await criarConteudo(membro.cliente, { canalId, status: "ideia", posicao: 0 });
    await atualizarConteudo(membro.cliente, comPrazoId, { publicarEm: "2026-09-15" });

    semPrazoId = await criarConteudo(membro.cliente, { canalId, status: "ideia", posicao: 1 });
  });

  afterAll(async () => {
    await admin.from("channels").delete().eq("id", canalId);
    await limparUsuario(membro.id);
    await limparUsuario(estranho.id);
  });

  it("devolve só os conteúdos com publicar_em marcado", async () => {
    const conteudos = await listarConteudosComPrazo(membro.cliente);
    const ids = conteudos.map((c) => c.id);
    expect(ids).toContain(comPrazoId);
    expect(ids).not.toContain(semPrazoId);
  });

  it("mapeia os campos corretamente", async () => {
    const conteudos = await listarConteudosComPrazo(membro.cliente);
    const conteudo = conteudos.find((c) => c.id === comPrazoId);
    expect(conteudo?.canalId).toBe(canalId);
    expect(conteudo?.publicarEm.slice(0, 10)).toBe("2026-09-15");
    expect(conteudo?.status).toBe("ideia");
  });

  it("a RLS já restringe aos canais do próprio usuário, sem precisar filtrar por canal_id", async () => {
    const conteudos = await listarConteudosComPrazo(estranho.cliente);
    expect(conteudos.map((c) => c.id)).not.toContain(comPrazoId);
  });
});
```

- [ ] **Step 3: Rodar e confirmar falha**

```bash
cd "/c/Users/Usuario/Documents/Gerenciador de Conteudo/.worktrees/fase6-calendario-sino/prototipo"
npm test -- tests/integracao/prazos.test.ts
```

Expected: FAIL — `listarConteudosComPrazo` não existe.

- [ ] **Step 4: Implementar**

Em `prototipo/lib/conteudos/consultas.ts`, adicione (mantendo `listarConteudos` já existente intacto):

```ts
export async function listarConteudosComPrazo(supabase: SupabaseClient): Promise<ConteudoComPrazo[]> {
  const { data, error } = await supabase
    .from("contents")
    .select("id, channel_id, titulo, status, publicar_em")
    .not("publicar_em", "is", null)
    .order("publicar_em", { ascending: true });
  if (error) throw error;

  return (data ?? []).map((c) => ({
    id: c.id,
    canalId: c.channel_id,
    titulo: c.titulo,
    status: c.status,
    publicarEm: c.publicar_em as string,
  }));
}
```

(adicione `ConteudoComPrazo` ao import de `./tipos` já existente no topo do arquivo)

- [ ] **Step 5: Rodar de novo e confirmar sucesso**

```bash
npm test -- tests/integracao/prazos.test.ts
```

Expected: PASS em todos os casos.

- [ ] **Step 6: Commit**

```bash
git add prototipo/lib/conteudos/tipos.ts prototipo/lib/conteudos/consultas.ts prototipo/tests/integracao/prazos.test.ts
git commit -m "feat: consulta de conteúdos com prazo entre canais"
```

---

## Task 2: Hook compartilhado de prazos

**Files:**
- Create: `prototipo/lib/conteudos/hooks.ts`

**Interfaces:**
- Consumes: `listarConteudosComPrazo` (Task 1); `criarClienteNavegador()` (Fase 1).
- Produces: `useConteudosComPrazo()` → `{ conteudos: ConteudoComPrazo[], recarregar: () => Promise<void> }`. Usado pelas Tasks 3, 4 e 5.

- [ ] **Step 1: Implementar**

Crie `prototipo/lib/conteudos/hooks.ts`:

```ts
"use client";

import { useCallback, useEffect, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { listarConteudosComPrazo } from "./consultas";
import type { ConteudoComPrazo } from "./tipos";

export function useConteudosComPrazo() {
  const [conteudos, setConteudos] = useState<ConteudoComPrazo[]>([]);

  const recarregar = useCallback(async () => {
    const supabase = criarClienteNavegador();
    try {
      const dados = await listarConteudosComPrazo(supabase);
      setConteudos(dados);
    } catch {
      // Silencioso de propósito: estes widgets não têm um lugar natural
      // para mostrar erro (Fita, sino, calendário todos convivem com
      // outros conteúdos na tela); na pior hipótese a lista fica
      // desatualizada até a próxima recarga, sem travar a página.
    }
  }, []);

  useEffect(() => {
    recarregar();
  }, [recarregar]);

  return { conteudos, recarregar };
}
```

- [ ] **Step 2: Verificação de tipos**

```bash
npx tsc --noEmit
```

Expected: sem erros neste arquivo (o hook ainda não é consumido por ninguém neste ponto — isso é esperado, as Tasks 3-5 o consomem).

- [ ] **Step 3: Commit**

```bash
git add prototipo/lib/conteudos/hooks.ts
git commit -m "feat: hook compartilhado de conteúdos com prazo"
```

---

## Task 3: Fita e "Próximos prazos" do dashboard usam dados reais

**Files:**
- Modify: `prototipo/components/Fita.tsx`
- Modify: `prototipo/app/page.tsx`

**Interfaces:**
- Consumes: `useConteudosComPrazo` (Task 2).

- [ ] **Step 1: `Fita.tsx`**

Troque:

```tsx
"use client";

import { useState } from "react";
import { diasAte, useLoja } from "@/lib/loja";
```

por:

```tsx
"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { diasAte, useLoja } from "@/lib/loja";
import { useConteudosComPrazo } from "@/lib/conteudos/hooks";
```

Troque:

```tsx
export default function Fita() {
  const { canalPorId } = useLoja();
  const conteudos: { id: string; canalId: string; titulo: string; status: string; publicarEm: string | null }[] = [];
  const abrir = (_id: string) => {};
  const [periodo, setPeriodo] = useState<(typeof OPCOES_PERIODO)[number]>(14);
```

por:

```tsx
export default function Fita() {
  const { canalPorId } = useLoja();
  const { conteudos } = useConteudosComPrazo();
  const router = useRouter();
  const [periodo, setPeriodo] = useState<(typeof OPCOES_PERIODO)[number]>(14);
```

Troque o `onClick={() => abrir(c.id)}` do botão de cada item de conteúdo por:

```tsx
                      onClick={() => router.push(`/canal/${canal.id}`)}
```

- [ ] **Step 2: `app/page.tsx`**

Troque:

```tsx
"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Plus } from "lucide-react";
import Fita from "@/components/Fita";
import DialogoNovoCanal from "@/components/DialogoNovoCanal";
import { COLUNAS, diasAte, useLoja } from "@/lib/loja";

export default function Painel() {
  const { canais, canalPorId } = useLoja();
  const conteudos: { id: string; canalId: string; titulo: string; status: string; publicarEm: string | null }[] = [];
  const abrir = (_id: string) => {};
  const [dialogoAberto, setDialogoAberto] = useState(false);
```

por:

```tsx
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
```

Troque o `onClick={() => abrir(c.id)}` do botão de cada item de "Próximos prazos" por:

```tsx
                onClick={() => router.push(`/canal/${canal.id}`)}
```

A seção "Canais" (que usa `conteudos.filter((c) => c.canalId === canal.id)` para calcular `doCanal`/`emAberto`) continua funcionando sem alteração — `ConteudoComPrazo` tem `canalId`/`status`, os únicos campos que esse trecho lê.

- [ ] **Step 3: Verificação de tipos e testes**

```bash
npx tsc --noEmit
npm test
```

Expected: `tsc` limpo. Suíte completa em PASS.

- [ ] **Step 4: Verificação manual**

```bash
npm run dev
```

1. No kanban de um canal seu, marque um prazo (`publicar_em`) num card.
2. Volte ao dashboard (`/`) — confirme que o card aparece na Fita e em "Próximos prazos".
3. Clique nele — confirme que navega para o quadro do canal correspondente.

- [ ] **Step 5: Commit**

```bash
git add prototipo/components/Fita.tsx prototipo/app/page.tsx
git commit -m "feat: Fita e Próximos prazos do dashboard com dados reais"
```

---

## Task 4: Sino de notificações usa dados reais

**Files:**
- Modify: `prototipo/components/Estrutura.tsx`

**Interfaces:**
- Consumes: `useConteudosComPrazo` (Task 2).

- [ ] **Step 1: Trocar o estado vazio pelo hook, recarregando a cada navegação**

Troque:

```tsx
import { diasAte, useLoja } from "@/lib/loja";
import { sair } from "@/lib/supabase/acoes";
import DialogoNovoCanal from "@/components/DialogoNovoCanal";
import SeletorTema from "@/components/SeletorTema";
```

por:

```tsx
import { useEffect } from "react";
import { diasAte, useLoja } from "@/lib/loja";
import { useConteudosComPrazo } from "@/lib/conteudos/hooks";
import { sair } from "@/lib/supabase/acoes";
import DialogoNovoCanal from "@/components/DialogoNovoCanal";
import SeletorTema from "@/components/SeletorTema";
```

Troque:

```tsx
  const caminho = usePathname();
  const { canais, canalPorId } = useLoja();
  const conteudos: { id: string; canalId: string; titulo: string; status: string; publicarEm: string | null }[] = [];
  const abrir = (_id: string) => {};
  const [sino, setSino] = useState(false);
  const [dialogoAberto, setDialogoAberto] = useState(false);
```

por:

```tsx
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
```

(`useRouter` precisa ser importado de `next/navigation`, junto com `usePathname` já existente — ajuste o import: `import { usePathname, useRouter } from "next/navigation";`)

Troque o `onClick` do botão de cada aviso no dropdown do sino:

```tsx
                            <button
                              key={c.id}
                              onClick={() => {
                                setSino(false);
                                abrir(c.id);
                              }}
```

por:

```tsx
                            <button
                              key={c.id}
                              onClick={() => {
                                setSino(false);
                                router.push(`/canal/${canal.id}`);
                              }}
```

- [ ] **Step 2: Verificação de tipos e testes**

```bash
npx tsc --noEmit
npm test
```

Expected: `tsc` limpo. Suíte completa em PASS.

- [ ] **Step 3: Verificação manual**

```bash
npm run dev
```

1. Marque um prazo vencido (data no passado) num card.
2. Confirme que o sino mostra a badge vermelha com a contagem, e que abrir o dropdown mostra o item em "Atrasados".
3. Navegue para outra página e volte — confirme que a lista permanece correta (não duplica, não some).
4. Clique no item — confirme que navega para o canal certo.

- [ ] **Step 4: Commit**

```bash
git add prototipo/components/Estrutura.tsx
git commit -m "feat: sino de notificações com dados reais"
```

---

## Task 5: Calendário usa dados reais e ganha arrastar-para-remarcar

**Files:**
- Modify: `prototipo/app/calendario/page.tsx`

**Interfaces:**
- Consumes: `useConteudosComPrazo` (Task 2); `atualizarConteudo` (`lib/conteudos/operacoes.ts`, Fase 3); `criarClienteNavegador()` (Fase 1); `useToasts` (Fase 3).

- [ ] **Step 1: Reescrever a página**

Substitua `prototipo/app/calendario/page.tsx` inteiro por:

```tsx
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
```

**Notas sobre esta reescrita:**
- `useDraggable`/`useDroppable` (sem `useSortable`) são suficientes aqui — não há reordenação dentro do dia, só mudança de dia, então não existe uma "posição" a calcular como no kanban.
- `PointerSensor` com `activationConstraint: { distance: 5 }` é o mesmo mecanismo já usado no `QuadroKanban` para distinguir um clique (navega) de um arrasto (remarca) — sem isso, todo clique seria capturado como o início de um arrasto.
- O clique em um card agora navega para o quadro do canal (`router.push`), em vez de abrir o painel inline — ver a nota de escopo no cabeçalho do plano.
- `visiveis` não filtra mais por `c.publicarEm` truthy (a consulta da Task 1 já garante que só vêm conteúdos com prazo) — só pelo filtro de canal.

- [ ] **Step 2: Verificação de tipos e testes**

```bash
npx tsc --noEmit
npm test
```

Expected: `tsc` limpo. Suíte completa em PASS.

- [ ] **Step 3: Verificação manual**

```bash
npm run dev
```

1. Abra `/calendario` — confirme que os cards com prazo aparecem nos dias certos, com a cor do canal.
2. Arraste um card para outro dia — confirme que a mudança persiste (recarregue a página e confirme que o card ficou no novo dia).
3. Clique (sem arrastar) num card — confirme que navega para o quadro do canal, sem mover o prazo.
4. Alterne o filtro de canal — confirme que os cards do canal desativado somem do calendário.
5. Confirme que um card com status "publicado" aparece tachado e semitransparente, como antes.

- [ ] **Step 4: Rodar a suíte completa uma última vez**

```bash
npm test
```

Expected: todos os testes em PASS.

- [ ] **Step 5: Commit**

```bash
git add prototipo/app/calendario/page.tsx
git commit -m "feat: calendário com dados reais e arrastar-para-remarcar"
```

---

## Self-Review

**Cobertura da spec (Fase 6 = seção 9, item 6 — "Calendário timeline e sino de notificações"):**
- Cada conteúdo aparece com a cor derivada do canal → Task 5 (já era assim desde a Fase 3, agora com dados reais).
- Filtro por canal (multi-seleção) → Task 5 (já existia, agora opera sobre dados reais).
- Arrastar para outro dia altera `publicar_em` → Task 5.
- Conteúdos sem prazo não aparecem → Task 1 (a consulta já filtra), Task 5 (nota na UI mantida).
- Sino: conteúdos com `publicar_em` vencido ou nos próximos 7 dias, entre todos os canais, excluindo `publicado`, agrupados em "Atrasados"/"Esta semana" → Task 4 (a lógica de agrupamento já existia desde a Fase 3, agora alimentada por dados reais).
- "Clicar abre o painel do card" (seção 6, calendário e sino) → reduzido deliberadamente para "navega ao quadro do canal" nas Tasks 3, 4 e 5 — ver a nota de arquitetura no cabeçalho do plano.

**Com esta fase, o MVP completo descrito na spec (seção 9, itens 1-6) está implementado.**
