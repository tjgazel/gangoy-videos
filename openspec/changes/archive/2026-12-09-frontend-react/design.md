# Design

## Context

- Renderer em `frontend/` (entrada `frontend/index.html` → `src/main.ts`), servido pelo electron-vite em dev (`localhost:5173`) com o token injetado por meta tag. Hash router com rotas `/inicio`, `/canais/...`, `/descobrir`, `/fila`, `/modelos`, `/sistema`, `/configuracoes`, `/primeiro-uso` e `/projetos/:id/...`.
- 87 arquivos de app (cerca de 12 mil linhas). 60 componentes usam Vuetify; as tags mais usadas são botões, alertas, cards, chips, selects, diálogos, campos de texto, rádios e barras de progresso. Ícones `mdi-*`.
- Os módulos `.ts` sem Vue (`api.ts`, `aguardar_api.ts`, `rotulos.ts`, `modo_video.ts`, `config.ts`, `telas/projeto/kanban.ts` e `estado_episodio.ts`, `componentes/voz/*.ts`, `lib/*`) são reaproveitados como estão.
- Seis stores Pinia; `fila.ts` mantém a única `EventSource` do app.
- 103 arquivos em `testes/ui/` com `@vue/test-utils` e happy-dom; 51 simulam a API com `vi.mock` do `api.ts`, e 18 com `fetch`.

## Goals / Non-Goals

**Goals:** app inteiro em React com o kit do estúdio, mesmas rotas e `data-testid`, app Vue funcionando até a troca, e nenhum teste de UI perdido.

**Non-Goals:** mudar o layout das telas além da troca de componentes, mudar textos ou fluxos, e tocar no backend.

## Decisions

### D1. Porte em paralelo, troca no fim
O React é escrito em `frontend/web/` (alias `~/*`), com uma segunda entrada `frontend/react.html` servida pelo mesmo dev server (`localhost:5173/react.html`). Os testes novos ficam em `testes/web/<área>/*.test.tsx` (D9), num projeto `web` do Vitest. O app Vue segue em `index.html` até a troca. Na troca (grupo 7), `frontend/web/` vira `frontend/src/`, `~/` vira `@/`, `testes/web/` vira `testes/ui/`, o Vue e os testes antigos são apagados e `index.html` aponta para `main.tsx`.
- Os módulos `.ts` reaproveitados (`api.ts`, `config.ts`, `rotulos.ts` e outros) ficam em `frontend/src` e o React os importa por `@/` (por exemplo `@/api`); o código novo usa `~/`. Depois da troca, os dois caminhos apontam para `frontend/src`.
- *Descartado:* big-bang (app quebrado por várias tarefas) e telas React montadas dentro do app Vue (dois roteadores e dois estados ao mesmo tempo).

### D2. Bibliotecas
React 19.3, React Router 8 (`createHashRouter`, modo data), Zustand 5 para os stores (porte 1:1 dos seis stores Pinia, com o mesmo nome e as mesmas ações) e `@vitejs/plugin-react` 6, ao lado do plugin Vue até a troca.
- *Descartado:* TanStack Query. Mudaria o fluxo de dados junto com o porte; pode entrar depois, por tela.

### D3. Kit shadcn/ui
Os componentes são gerados pela CLI do `shadcn` (estilo new-york, pacote `radix-ui`, `lucide-react`) em `frontend/web/components/ui/`, com um `components.json` temporário apontando para `~`. Entram os 16 de hoje mais table, dropdown-menu, progress, checkbox, radio-group, alert, scroll-area, slider, collapsible, toggle-group, popover e sonner. Como na estudio-base, os arquivos gerados contam como um item só no limite de arquivos da tarefa.

### D4. CSS
`frontend/web/estilos/tema.css` importa o Tailwind completo, com preflight. As variáveis do tema (`:root` escuro, `:root.claro`) e o `@custom-variant dark` vêm do `estudio.css`. Saem o escopo `.estudio`, o `important` dos utilitários e o `source(none)`.

### D5. Mapa Vuetify → kit
- `v-btn` → Button; `v-card*` → Card; `v-chip` → Badge.
- `v-alert` → Alert; `v-dialog` → Dialog; `v-snackbar` → sonner.
- `v-select` → Select; `v-text-field` e `v-textarea` → Input ou Textarea com Label; `v-file-input` → `input type=file` com Button.
- `v-radio-group` → RadioGroup; `v-checkbox` → Checkbox; `v-switch` → Switch; `v-btn-toggle` → ToggleGroup.
- `v-progress-*` → Progress e o spinner `Loader2`; `v-expansion-panels` → Collapsible; `v-tabs` → abas por link (como no canal).
- `v-stepper` → `barra_etapas` existente; `v-table` → Table; `v-row`/`v-col`/`v-container`/`v-spacer` → grid e flex do Tailwind.
- Ícones `mdi-*` → `lucide-react`, por uma tabela em `frontend/web/lib/icones.ts`.

### D6. Testes
Testing Library + `user-event` + `@testing-library/jest-dom/vitest`. Um helper `testes/web/montar.tsx` monta a tela com o roteador em memória e os stores zerados. A simulação da API continua igual (`vi.mock` do `api.ts` e `fetch`). Cada teste portado mantém os casos e as afirmações do original. O teste Vue antigo só é apagado na troca.

### D7. Eventos e efeitos
A `EventSource` única continua no store `fila` (Zustand, fora dos componentes); os componentes assinam com hooks. Efeitos de montagem viram `useEffect` com cancelamento por `AbortController` onde hoje há `onUnmounted`.

### D8. Estrutura e boas práticas
Pastas em `frontend/web/` (e em `frontend/src/` depois da troca):
- `components/ui/`: kit shadcn gerado, sem regra de negócio.
- `componentes/comum/`: peças reaproveitáveis sem domínio, como cabeçalho de página, estado vazio/erro/carregando, alerta de erro, diálogo de confirmação, campo de formulário (rótulo, ajuda e erro), campo de arquivo, prévia de mídia, chip de status, barra de etapas e progresso de job.
- `componentes/<área>/` (`canal`, `serie`, `episodio`, `voz`, `fila`, `sistema`, `referencias`): componentes de domínio.
- `telas/`: componentes de rota, finos. Carregam os dados por hooks e compõem os componentes.
- `hooks/`: `use_carregar` (dados, carregando, erro e recarregar, com `AbortController`), `use_jobs_de` (jobs da fila de uma entidade) e `use_confirmar`.
- `stores/`: estado global em Zustand.

Regras:
- Componente com uma responsabilidade e até uns 200 linhas; acima disso, divida.
- Props tipadas, sem `any`; eventos como callbacks `on_*`.
- Chamadas à API só em telas, hooks e stores; componentes de apresentação recebem dados por props.
- Antes de criar um componente, procure em `componentes/comum/`. Padrão repetido em duas telas vai para lá.
- Selecione do store só o necessário (`useStore(s => s.campo)`), para evitar re-render.
- Cores: só tokens do tema (`primary`, `destructive`, `sucesso`, `info`, `aviso`, `progresso`, `muted`…), nunca paleta fixa do Tailwind (`emerald-500`…). Cor nova vira token no `tema.css`, nos dois temas.
- Stores: os getters do Pinia viraram funções ou seletores exportados (por exemplo `ativos(estado)` na fila e `cenas_jobs(estado, jobs)` no projeto atual). Seletor que devolve array ou objeto novo usa `useShallow` ou `useMemo`. Nos testes, zere com `estado_inicial_*` e `reiniciar_*`.
- Acessibilidade: todo campo com rótulo, botão de ícone com `aria-label`, diálogos do kit (foco e Esc).
- Textos e identificadores em português; arquivos em `snake_case`; componentes exportados em `PascalCase`, um por arquivo.

### D9. Testes organizados por área
A pasta `testes/` deixa de ter centenas de arquivos soltos. Cada teste fica numa pasta que diz de que parte do sistema ele é:
- `testes/backend/<área>/`: `banco`, `contratos`, `fila`, `enredo`, `projetos`, `voz`, `midia`, `sistema` e `e2e`. Um teste de rota (`rotas_*`), serviço ou job fica na área do assunto, não numa pasta por camada.
- `testes/web/<área>/` (depois da troca, `testes/ui/<área>/`): `kit`, `comum`, `stores`, `shell`, `canal`, `referencias`, `fila`, `modelos`, `sistema`, `voz`, `serie` e `episodio`. São as mesmas áreas de `frontend/web/componentes/`.
- `testes/apoio/` guarda os auxiliares compartilhados e `testes/fixtures/` os arquivos de exemplo.
- Os testes web importam pelo alias (`~/`, `@/`), nunca por `../../frontend`, para não depender da profundidade da pasta.
- O teste de rotas troca as telas e o shell por marcadores (`vi.mock`), porque testa só o roteamento.

## Risks / Trade-offs

- [Comportamento perdido no porte de telas grandes, como `aba_plano` (509 linhas) e `jobs` (339)] → o teste portado vem primeiro e reproduz os casos do original; telas grandes são divididas em subcomponentes na mesma tarefa.
- [CLI do shadcn exige um `tsconfig.json` e gera imports errados, como na estudio-base] → `tsconfig.json` temporário e conferência dos imports para `~/lib/utils`.
- [Dois plugins (Vue e React) no mesmo Vite durante a migração] → cada plugin com `include` restrito à sua pasta (`frontend/src` para `.vue`, `frontend/web` para `.tsx`).
- [Mudança visual involuntária] → verificação na tela das telas da série antes da troca, em `react.html`.

## Migration Plan

1. Fundação e kit em `frontend/web`, sem mexer no app Vue.
2. Porte por grupo (shell, telas simples, canal, série, episódio), cada tela com teste.
3. Verificação na tela em `localhost:5173/react.html`.
4. Troca: mover pastas, trocar a entrada, remover Vue, Vuetify, Pinia e os testes antigos, depois a suíte completa.

Rollback: até a troca, basta não usar `react.html`. Depois dela, reverter o commit da troca.

### Verificação na tela (6.10)
Feita em `react.html` com o app em dev: Início, Canais, canal (visão geral), série (plano e episódios), episódio e Sistema, sem erro no console. O tema claro persiste ao recarregar e volta ao escuro. A tela do episódio e a migalha do canal ficaram iguais às do Vue (porte fiel); o redesenho do episódio é da change `narracao-primeiro`. Um problema encontrado: o Vite guardou três telas vazias, lidas enquanto os agentes escreviam; resolvido ao reler os arquivos, sem mudança de código.
