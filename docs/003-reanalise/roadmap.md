# Roadmap e contratos entre changes (2026-11-20)

Fonte única das decisões que mais de uma change usa. Cada change do OpenSpec cita este
arquivo em vez de redecidir. Mudou uma decisão aqui? Atualize as changes afetadas.

## 1. Ordem das changes (fatias verticais)

| # | Change | Entrega visível na tela | Depende de |
|---|---|---|---|
| 1 | `estabilizar-base` | Detalhe abre sem erro; Render/Dashboard sem lixo; erros JSON padronizados | — |
| 2 | `estudio-shell-ui` | Novo visual escuro, rail, projeto com stepper de etapas e navegação ponta a ponta | 1 |
| 3 | `executor-jobs` | Jobs em fila real (1 por GPU), progresso % por cena e cancelar no dock de jobs | 2 |
| 4 | `imagem-real-por-cena` | Checkpoint SDXL instalado pela tela; imagem real de cada cena no storyboard | 3 |
| 5 | `video-ken-burns` | Clipe de 3–6 s por cena (ffmpeg) com player no card | 4 |
| 6 | `voz-e-montagem-na-tela` | Player de áudio por cena; etapa Montagem com export, progresso e player do MP4 final | 5 |
| 7 | `projetos-e-cast` | Grade de projetos, wizard de criação, seletor de modelo Ollama, personagens editáveis | 2 (pode correr depois da 3) |

Depois (sem artefatos ainda; proposta quando chegar a vez):
- 8 `endurecer-app`: CORS por origem + token via preload, Electron sobe a API
  (`utilityProcess`), migrations em transação + `PRAGMA foreign_keys=ON`, `Config` central.
  Instalador NSIS **por usuário** (`perMachine: false`, em `%LOCALAPPDATA%\Programs\<app>`): o app
  baixa as ferramentas para `ferramentas/` dentro da própria pasta de instalação, sem administrador.
  Regra do produto (change `permissao-na-origem`): ferramentas ficam na pasta do app; o workspace
  (projetos + banco) é portátil e, em outra máquina, o usuário instala o app, aponta o workspace e
  reinstala as ferramentas, que dependem do sistema operacional. Nunca espalhar pastas do app fora
  da instalação e do workspace.
- 9 `movimento-real-comfyui`: workflow img2vid real (LTX/Wan) testado contra ComfyUI de
  verdade, nós e pesos instalados pela tela, modo por projeto.
- 10 `episodios-e-documento`: fatias C0 e C6 da antiga `modelo-decide-estrutura`.
- 11 `migrar-workspace`: change já existente, mantida como está, executada aqui.

**Pendente para o lançamento da primeira versão** (decisão do usuário, 2026-11-20): o teste manual
do instalador (tarefa 6.3 da `endurecer-app`, arquivada sem ela) só roda quando o usuário der o ok
para a primeira versão. Roteiro: 1) rodar `dist\*Setup*.exe`: sem pedido de administrador, instala em
`%LOCALAPPDATA%\Programs\`; 2) abrir pelo atalho, escolher workspace de teste, criar projeto;
3) instalar o ffmpeg pelo painel e conferir `<instalação>\ferramentas\ffmpeg\`; 4) no Chrome em
`https://example.com`, `fetch('http://127.0.0.1:8787/api/projetos')` no console falha; 5) subir a
versão, `npm run dist`, instalar por cima: `ferramentas\ffmpeg` continua; 6) fechar o app:
`netstat -ano | findstr 8787` vazio; 7) desinstalar: a pasta some e o workspace continua.
Antes disso: ícone próprio, `author` no `package.json` e, se possível, assinatura de código.

A change `modelo-decide-estrutura` fica **substituída**: tarefa 0.1 → change 1;
C1, C4 e C5 → change 7; C2 e C3 (modelo decide nº de cenas e duração) → change 7;
C0 e C6 → change 10.

## 2. Convenções de código (todas as changes)

- Arquivos e identificadores em português, `snake_case` (padrão atual do projeto).
- Componentes base do frontend em `frontend/src/componentes/base/`.
- Telas de etapa do projeto em `frontend/src/telas/projeto/` (`etapa_<id>.vue`).
- Testes de backend em `testes/*.test.ts` (ambiente node). Testes de componente em
  `testes/ui/*.test.ts` (ambiente `happy-dom`, configurado na change 1).
- Toda chamada HTTP do frontend passa por `frontend/src/api.ts`; `API_BASE` mora em
  `frontend/src/config.ts`. Nada de `fetch` cru em telas ou stores.
- Tipos de resposta compartilhados em `compartilhado/contratos/*.ts` (zod + `z.infer`),
  importados pelo backend e pelo frontend (alias `@compartilhado`, criado na change 1).
- Erro de API: sempre `{ erro: string, sugestao?: string, problemas?: [...] }`
  (`ErroOperacional` + middleware `tratar_erro`, change 1).

## 3. Migrations reservadas

`009` change 3 (jobs: `progresso`, `etapa`, `projeto_id`, `cancelado_em`) ·
`010` change 4 (projeto: `checkpoint`) · `011` change 5 (projeto: `modo_video`) ·
`012`–`013` change 7 (cena `duracao_s` livre 3–6; personagem `genero`/`origem`) ·
`014` change 9 (projeto: `modelo_movimento`, `fallback_ken_burns`) ·
`015`–`017` change 10 (projetos recriado: `max_min_episodio`, `documento_*`; `episodios`, `cenas.episodio` e `episodios.blocos`) ·
`018` change 12 (cena: `presentes`, `variacao`).
Nenhuma change usa número fora da sua faixa.

## 4. Contratos de API novos ou alterados

| Rota | Change | Resposta / efeito |
|---|---|---|
| `GET /api/projetos/:id/pipeline` | 2 | `{ etapas: Etapa[] }`, ver §5 |
| `POST /api/render/:id`, `POST /api/voz/:id`, `POST /api/voz/:id/cena/:ordem`, `POST /api/exportar/:id` | 3 | `202 { jobs: [{ id, referencia }] }`; execução pelo executor |
| `POST /api/jobs/:id/cancelar` | 3 | cancela pendente/executando (AbortSignal) |
| `GET /api/modelos/catalogo`, `POST /api/modelos/:id/instalar` | 4 | catálogo de pesos (SDXL) com estado e download com progresso SSE |
| `GET /api/midia/:projeto_id/*caminho` | 4 | serve arquivo do workspace do projeto (bloqueia `..`, só extensões de mídia, `Range` para vídeo) |
| `GET /api/ollama/modelos` | 7 | lista de modelos instalados (reusa `listar_modelos`) |
| `PATCH /api/personagens/:id` | 7 | edição de nome/visual/voz |

Rotas `POST /api/jobs/:id/iniciar|concluir` são **removidas** na change 3.

## 5. Pipeline do projeto

`Etapa = { id, estado, feitas, total, motivo? }`
- `id`: `roteiro` | `personagens` | `cenas` | `voz` | `render` | `montagem`.
- `estado`: `bloqueada` | `pendente` | `andamento` | `pronta` | `erro`.
- Regras de bloqueio: `personagens` e `cenas` exigem `roteiro` pronto; `voz` exige `cenas`;
  `render` exige `cenas` (voz não bloqueia render); `montagem` exige `render` e `voz` prontos.
- Calculado no backend por `backend/modulos/servico_estado_projeto.ts` (change 2), estendido
  nas changes 3–6 sem mudar o formato.

## 6. Jobs e eventos

- `referencia` padronizada: `<tipo>:<projeto_id>:cena_<ordem>` com `tipo` em
  `voz` | `imagem` | `video` | `export` | `enredo` (export e enredo usam
  `<tipo>:<projeto_id>:final`; `enredo` entra pela change 7).
  A change 3 passa a gravar `referencia` em todos os jobs.
- SSE (`GET /api/eventos`): evento `job_atualizado` (existente) ganha `progresso` (0–100) e
  `etapa` (texto curto pt-BR). Heartbeat `: ping` a cada 15 s (change 3).
- Frontend: `stores/fila.ts` é a única conexão SSE; `stores/projeto_atual.ts` (change 2)
  deriva o estado por cena filtrando `referencia` (change 3).

## 7. Design (tokens, change 2)

- Tema padrão `estudio_escuro`; `estudio_claro` opcional.
- Cores: fundo `#0E0F13`, superfícies `#16181E`/`#1E2129`, borda `#2A2E38`, primária âmbar
  `#F5A524`, acento ciano `#22D3EE` (progresso), sucesso `#34D399`, aviso `#FBBF24`,
  erro `#F87171`, texto `#E7E9EE`/`#9AA1AE`.
- Tipografia: Inter (arquivo local, app offline) 12/14/16/20/28; JetBrains Mono para seeds e
  caminhos. Grade de 4/8 px, raio 10, densidade `compact`, botões sem caixa alta.
- Shell: rail 64 px (Projetos, Sistema), topo 48 px com breadcrumb e chip de GPU, dock de
  jobs no rodapé (`v-footer app`), console de debug só com `import.meta.env.DEV`.
- Componentes base: `cabecalho_pagina`, `estado_tela` (carregando/vazio/erro com "tentar de
  novo"), `chip_status` (mapa único status → cor+ícone+texto), `etapa_stepper`
  (change 2); `progresso_job` (change 3); `previa_midia` (change 4).

## 8a. Decisões locais das changes que afetam outras

Registradas no `design.md` de cada change; listadas aqui por terem efeito cruzado.
- **Arquivamento em ordem estrita 1 → 7.** Várias changes alteram o mesmo requisito
  (`telas-projeto`, `pipeline-producao`, `dashboard-controle`, `render-comfyui`); a ordem
  numérica garante que cada MODIFIED/REMOVED encontra o texto deixado pela anterior.
- **Backend importa `compartilhado/` por caminho relativo** (o `tsx` não lê alias);
  o frontend usa `@compartilhado` só com `import type` (change 1).
- **Tema:** a API segue gravando `claro`/`escuro`; o `App.vue` mapeia para `estudio_*` e o
  padrão passa a `escuro` (change 2).
- **Pipeline:** `servico_estado_projeto` também expõe `estado_render_cenas` e
  `estado_voz_cenas`, reusados pelas rotas de estado (change 2); `montagem` pronta exige
  `video_final.mp4` mais novo que vídeos e áudios (change 6).
- **ffmpeg:** `backend/modulos/executar_ffmpeg.ts` (`execFile` + `signal` + `-progress`)
  nasce na change 5 e é reusado no export da change 6; a sonda de duração (ffprobe) da
  change 6 deve morar no mesmo módulo.
- **Render:** na change 4 o render enfileira só `imagem`; o encadeamento imagem → vídeo
  entra na change 5 (Ken Burns), e o workflow de vídeo inválido é removido nela.
- **Download de pesos** fica fora do `ExecutorJobs` (não ocupa GPU) e usa o evento SSE
  `modelo_progresso` (change 4).
- **Enredo pelo executor** com `202` e referência `enredo:<id>:final` (change 7). Até lá,
  a change 3 mantém `gerar-enredo` síncrono (enfileira interativo e espera).
- **Executor (change 3):** migration `009` inclui também `parametros` (JSON) para reexecutar
  job retomado após reinício; cancelado = `interrompido` + `cancelado_em`; render na GPU
  "0" (ComfyUI), voz na outra GPU se houver, enredo/export no worker `compartilhada`.
  Rotas saem de `servidor.ts` para `rotas/jobs.ts`, `render.ts`, `voz.ts`, `exportar.ts`.
- **Voz:** a rota segue `POST /api/voz/:id` (todas) e `POST /api/voz/:id/cena/:ordem`
  (uma); a change 6 acrescenta o corpo opcional `{ cenas?: number[] }` à primeira.

## 8b. Regra para aplicar cada change

Changes vizinhas alteram (MODIFIED) o mesmo requisito em `cliente-api`, `export-video`,
`render-comfyui`, `telas-projeto`, `pipeline-producao` e `dashboard-controle`. Antes de
aplicar a change N, com a N−1 já arquivada: rodar `openspec validate <N> --strict` e, se
algum bloco MODIFIED/REMOVED não bater com a spec principal atual, recopiar o bloco da spec
principal e reaplicar só a alteração da change N (`/opsx:update`). As linhas citadas em
"Ler antes" são do código antes da change 1; cada tarefa traz o texto para `grep`.

## 8. Modelo sugerido por tarefa

- `haiku`: mudança mecânica e localizada (CSS, tipo, rota simples, remoção).
- `sonnet`: lógica nova em 2–5 arquivos com teste (padrão).
- `opus`: integração com processo externo real (ComfyUI, ffmpeg), concorrência, ou decisão
  de design durante a tarefa.

## 9. Execução com modelo local (Ollama)

As tarefas foram adaptadas para um único modelo local (96k de contexto, 8k de saída, um
subagente por vez). O campo `Modelo` indica a dificuldade: `haiku` = simples, `sonnet` =
média, `opus` = complexa (restam 5, todas com `Dica:` de esqueleto). Tarefas **[MANUAL]**
(`Modelo: usuário`) ficam com o usuário: ComfyUI real, GPU livre, download de pesos, abrir o
app, prints e ouvir/assistir mídia. O agente roda a suíte, para e espera confirmação.
Nunca rodar `ollama stop` dentro de uma sessão de agente local.
