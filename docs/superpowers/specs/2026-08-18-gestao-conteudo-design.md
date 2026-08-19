# Gestão de Conteúdo para Criadores — Design do MVP

Data: 2026-08-18

## 1. Objetivo

SaaS web para centralizar a produção de conteúdo de múltiplos canais (YouTube,
TikTok, Instagram, podcast). Substitui Notion/Trello adaptados. Cobre banco de
ideias, roteiro, produção, calendário de publicação e colaboração em equipe.

Interface 100% em pt-BR. Produto gratuito nesta fase. Web responsivo, sem app
nativo.

## 2. Stack

- Next.js (App Router) + TypeScript
- Tailwind CSS + shadcn/ui + ícones Lucide
- Supabase: Postgres, Auth, Storage
- Tiptap (editor de roteiro), dnd-kit (kanban), date-fns (calendário)
- Vitest (unidade e RLS), Playwright (ponta a ponta)

### Acesso a dados

Modelo híbrido, com uma regra única: **a página carrega no servidor, a
interação escreve pelo cliente.**

- Leituras de página (dashboard, kanban inicial, calendário, card) em Server
  Components.
- Escritas interativas (arrastar card, autosave do roteiro, comentar) via SDK
  do Supabase no cliente, com atualização otimista.
- Operações sensíveis (gerar convite, aceitar convite, URLs assinadas de
  anexo) em Server Actions ou funções do banco.
- RLS permanece ativa em todas as tabelas, independentemente do caminho.

### Autenticação

Magic link (OTP por e-mail). Sem senha, sem fluxo de recuperação, sem tela de
cadastro separada — a mesma tela serve cadastro e login, e o convite por link
cai naturalmente no mesmo fluxo.

## 3. Modelo de dados

Todas as tabelas têm `id uuid primary key default gen_random_uuid()` e
`created_at timestamptz default now()`, e todas têm RLS habilitada.

### profiles
Espelha `auth.users`, populada por trigger no cadastro.
- `id uuid` → referencia `auth.users(id)`, é a PK
- `nome text`
- `avatar_url text`

Existe para exibir autor de comentário sem expor a tabela de auth.

### channels
- `owner_id uuid` → `profiles(id)`
- `nome text not null`
- `plataforma text not null` — texto livre, com sugestões na UI (YouTube,
  TikTok, Instagram, Podcast, Outro). Não é enum: a lista precisa ser
  extensível sem migração.
- `icone_url text`

### channel_members
- `channel_id uuid` → `channels(id) on delete cascade`
- `user_id uuid` → `profiles(id) on delete cascade`
- `papel text not null check (papel in ('owner','member'))`
- PK composta `(channel_id, user_id)`

**O dono também tem uma linha aqui, com papel `owner`.** Isso faz com que uma
única checagem de pertencimento cubra acesso a canal, conteúdos, comentários e
anexos. `channels.owner_id` decide apenas quem pode renomear, configurar e
excluir o canal.

### content_types
Tipos de conteúdo configuráveis por canal.
- `channel_id uuid` → `channels(id) on delete cascade`
- `nome text not null`
- `ordem int not null default 0`

Criados com um preset conforme a plataforma escolhida na criação do canal
(YouTube → "Vídeo longo", "Shorts"; Podcast → "Episódio"; Instagram → "Post",
"Reels"; Outro → nenhum), e editáveis depois.

### contents
O card que evolui de ideia a conteúdo publicado. Ideia e roteiro **não** são
entidades separadas.
- `channel_id uuid` → `channels(id) on delete cascade`
- `content_type_id uuid null` → `content_types(id) on delete set null`
- `titulo text not null`
- `notas text` — texto simples da ideia
- `roteiro text` — HTML produzido pelo Tiptap
- `status text not null default 'ideia'` — enum fixo:
  `ideia`, `roteiro`, `edicao`, `pronto`, `publicado`
- `publicar_em timestamptz null` — prazo de publicação, opcional
- `posicao numeric not null` — ordem dentro da coluna
- `criado_por uuid` → `profiles(id)`
- `updated_at timestamptz` — mantido por trigger

`content_type_id` aceita nulo de propósito: uma ideia crua ainda não tem
formato definido.

Índices: `(channel_id, status, posicao)` para o kanban;
`(channel_id, publicar_em)` para calendário e notificações.

### attachments
Imagens e links de referência convivem na mesma tabela.
- `content_id uuid` → `contents(id) on delete cascade`
- `tipo text not null check (tipo in ('imagem','link'))`
- `url text not null` — caminho no Storage quando `imagem`, URL externa quando
  `link`
- `nome text`
- `criado_por uuid` → `profiles(id)`

### comments
- `content_id uuid` → `contents(id) on delete cascade`
- `autor_id uuid` → `profiles(id)`
- `texto text not null`

### invites
- `channel_id uuid` → `channels(id) on delete cascade`
- `token text not null unique`
- `criado_por uuid` → `profiles(id)`
- `expira_em timestamptz not null`
- `revogado_em timestamptz null`

Link reutilizável (um por canal, para o time todo), validade de 7 dias,
revogável.

### Ordenação do kanban

`posicao` é `numeric`. Ao soltar um card entre dois outros, ele recebe a média
das posições vizinhas; no topo, `min - 1`; no fim, `max + 1`; em coluna vazia,
`0`. Um único UPDATE de uma linha, sem reescrever a coluna — é o que torna o
drag-and-drop otimista barato.

## 4. Permissões (RLS)

Uma função `SECURITY DEFINER` centraliza a checagem:

```sql
create function e_membro(canal uuid) returns boolean
language sql security definer stable as $$
  select exists (
    select 1 from channel_members
    where channel_id = canal and user_id = auth.uid()
  );
$$;
```

Sem ela, a política de `channel_members` consultaria a própria tabela e o
Postgres entraria em recursão infinita — o erro clássico deste modelo.

Políticas:

| Tabela | Leitura | Escrita |
|---|---|---|
| `profiles` | próprio + perfis de quem compartilha canal | só o próprio |
| `channels` | `e_membro(id)` | UPDATE por membro; DELETE só `owner_id` |
| `channel_members` | `e_membro(channel_id)` | INSERT/DELETE só o dono do canal |
| `content_types` | `e_membro(channel_id)` | membro |
| `contents` | `e_membro(channel_id)` | membro |
| `attachments` | membro do canal do conteúdo-pai | membro |
| `comments` | membro do canal do conteúdo-pai | INSERT membro; UPDATE/DELETE só o autor |
| `invites` | só o dono do canal | só o dono do canal |

**Resgate de convite** é a única exceção. Quem clica no link ainda não é
membro, então nenhuma política o deixaria entrar. Vira uma função
`SECURITY DEFINER`:

```
aceitar_convite(token text) returns uuid  -- devolve o channel_id
```

Valida token, `expira_em` e `revogado_em`; insere a linha em `channel_members`
com papel `member` (idempotente: se já for membro, apenas devolve o
`channel_id`). É o único ponto do sistema que escreve fora do RLS, de propósito
e isolado.

## 5. Storage

Dois buckets, com políticas espelhando as do banco.

- **`icones`** — público. Logos de canal são pequenos e não sigilosos; deixar
  público evita gerar URL assinada em toda renderização do dashboard.
- **`anexos`** — privado. São imagens de conteúdo ainda não publicado. Acesso
  por URL assinada de curta duração (1 hora), gerada no servidor apenas para
  membros do canal.

Caminho: `<channel_id>/<content_id>/<uuid>.<ext>`. O `channel_id` na frente
permite à política do Storage checar pertencimento direto do caminho, sem
consultar `attachments`.

Regras de upload:
- Ícones redimensionados no browser (canvas, lado máximo 512px) antes do envio.
- Anexos: máximo 5MB, apenas imagens (`image/*`) no MVP.

## 6. Telas

Rotas do App Router. Tudo, exceto `/login`, `/auth/callback` e
`/convite/[token]`, fica sob um layout autenticado com sidebar (lista de
canais, calendário, sino de notificações).

### `/login`
Um campo de e-mail e o botão "Enviar link de acesso". Estado de confirmação
após o envio. Serve cadastro e login.

### `/auth/callback`
Troca o código do magic link por sessão. Se houver token de convite no cookie,
chama `aceitar_convite` e redireciona ao canal; senão, ao dashboard.

### `/` — dashboard geral
- Grid de cards de canal: ícone, nome, plataforma, contagem de conteúdos por
  status.
- Botão de criar canal (nome, plataforma, ícone opcional).
- Seção "Próximos prazos": conteúdos de todos os canais vencendo em breve,
  ordenados por data, com o canal identificado.
- Estado vazio: chamada para criar o primeiro canal.

### `/calendario`
Timeline global (referência: Notion Calendar). Vistas de mês e de semana,
construídas com date-fns sobre um grid próprio — bibliotecas prontas de
calendário trazem CSS que briga com o Tailwind e customização difícil.

- Cada conteúdo aparece com a cor derivada do canal.
- Filtro por canal (multi-seleção).
- Clicar abre o painel do card.
- Arrastar para outro dia altera `publicar_em`.
- Conteúdos sem prazo não aparecem.

### `/canal/[id]` — kanban
Cinco colunas fixas: Ideia, Roteiro, Em edição, Pronto para postar, Publicado.
Carregado no servidor; arrastado no cliente com dnd-kit (acessível, mantido,
funciona em touch — `react-beautiful-dnd` está descontinuada).

- Card mostra título, tipo de conteúdo, prazo (destacado em vermelho se
  atrasado) e ícones de comentário e anexo quando houver.
- Cabeçalho de coluna com contagem e botão de adicionar card.
- Ao soltar: o card se move na hora no estado local, o UPDATE de `status` e
  `posicao` sai em paralelo; falha reverte a posição e mostra toast.
- Status `publicado` é marcado manualmente arrastando para a última coluna.
- No mobile, as colunas rolam horizontalmente.

### Painel do card
Abre como `Sheet` lateral sobre o kanban ou o calendário — preserva o contexto
do quadro e vira tela cheia no mobile. Conteúdo:

- Título editável inline
- Seletor de tipo de conteúdo (do canal) e de prazo
- Notas da ideia (textarea)
- Editor de roteiro: Tiptap salvando HTML, com barra de ferramentas mínima que
  aparece na seleção (negrito, itálico, títulos, lista, citação)
- Anexos: upload de imagem (arrastar ou escolher) e adicionar link de
  referência; miniatura para imagens, favicon e título para links
- Comentários: lista cronológica com autor e horário, campo de novo comentário
- Ação de excluir o conteúdo, com confirmação

**Sem botão de salvar.** Campos salvam com debounce de ~800ms, com indicador
discreto de "salvo". Um card editado dezenas de vezes ao longo do fluxo torna o
botão de salvar atrito puro.

### `/canal/[id]/configuracoes`
Só o dono. Nome, plataforma e ícone do canal; CRUD dos tipos de conteúdo; lista
de membros com remoção; geração, exibição e revogação do link de convite;
exclusão do canal com confirmação por digitação do nome.

### `/convite/[token]`
Aceita o convite. Se não estiver logado, guarda o token em cookie e manda ao
login. Token inválido, expirado ou revogado: a tela informa qual dos três.

### Sino de notificações
No topo do layout autenticado. Consulta ao vivo (sem tabela e sem job
agendado): conteúdos com `publicar_em` vencido ou dentro dos próximos 7 dias,
em todos os canais do usuário, excluindo status `publicado`. Agrupados em
"Atrasados" e "Esta semana", com badge de contagem. Clicar abre o card.

## 7. Tratamento de erros

- **Escritas otimistas** (arrastar, autosave, comentar): reverte o estado local
  e mostra toast com o motivo. Nunca spinner travando a tela.
- **Carregamento de página**: `error.tsx` por rota com botão de tentar de novo;
  `loading.tsx` com skeletons.
- **Acesso negado**: quem abre um canal do qual não é membro vê "Você não tem
  acesso a este canal", não um 404 genérico nem uma tela vazia. Com RLS, o
  sumiço silencioso de dados é o modo de falha mais confuso de depurar.
- **Upload**: erros de tamanho e tipo validados no cliente antes do envio, com
  mensagem específica.

## 8. Testes

- **Políticas RLS** — integração contra Supabase local, rodando como três
  usuários (dono, membro, estranho), verificando leitura e escrita em cada
  tabela e o comportamento de `aceitar_convite` (token válido, expirado,
  revogado, repetido). É o teste mais importante do projeto: um furo aqui vaza
  conteúdo entre times, e nenhum teste de UI pegaria isso.
- **Lógica pura** (Vitest) — cálculo de `posicao` no drop, incluindo bordas e
  coluna vazia; agrupamento de prazos do sino; montagem das semanas do
  calendário.
- **Ponta a ponta** (Playwright) — um fluxo: login, criar canal, criar card,
  arrastar entre colunas, escrever roteiro, recarregar e conferir persistência.
- **Sem** testes de renderização de componentes shadcn: alto custo de
  manutenção, quase nenhum bug pego.

## 9. Ordem de construção

Cada etapa entrega software utilizável.

1. Auth (magic link), schema completo, RLS com testes passando
2. CRUD de canais e tipos de conteúdo, dashboard
3. Kanban com drag-and-drop e painel do card
4. Editor de roteiro e anexos (imagem e link)
5. Comentários e convite de equipe por link
6. Calendário timeline e sino de notificações

## 10. Fora de escopo neste MVP

Busca e filtros avançados; histórico/log de atividades; integração com APIs de
redes sociais; cobrança e planos pagos; app mobile nativo; internacionalização;
papéis granulares (editor vs roteirista); notificações por e-mail.

## 11. Decisões tomadas e seus motivos

| Decisão | Motivo |
|---|---|
| Usuários iguais, canais compartilhados | Modelo mais simples no banco e o mais familiar (Notion/Trello); ninguém fica preso a um canal só |
| Colunas do kanban fixas | Enum simples, dashboard agrega todos os canais na mesma linguagem, uma tela a menos |
| Calendário global com filtro | Um componente resolve os dois casos; quem tem vários canais precisa da agenda unificada |
| Notificações por consulta ao vivo | Zero infra agendada; sempre refletem os prazos atuais |
| Magic link | Sem senha, sem recuperação, sem tela de cadastro; integra com o convite |
| Dono também é membro | Uma única checagem de pertencimento em todo o RLS |
| Acesso híbrido servidor/cliente | Carregamento rápido sem sacrificar a fluidez do kanban e do editor |
