# Progresso da instalação ao vivo — Tarefas

> O requisito novo está em `specs/ferramentas-ollama/spec.md`; as decisões em `design.md` (D-15 a D-18). Baseline: `npm test` 235/235.

## Tarefas
- [x] **T-1 — Download em stream + callback de fases no módulo (teste primeiro)**
  - Critérios: cenários "Download com percentual reportado", "Download indeterminístico sem total", "Fases de extração e pip indeterminísticas"
  - Arquivos: `backend/modulos/instalar_ferramentas.ts`, `testes/instalar_ferramentas.test.ts`
  - Teste primeiro: com `baixar` fake que reporta (50,100), `instalar_ffmpeg` chama o callback de progresso com `baixando` + bytes/total e depois `extraindo` sem percentual; `baixar` sem total → `baixando` indeterminístico; `instalar_comfyui` reporta a fase `pip`.
  - Implementação: `baixar(url, destino, aoBaixar?)`; `baixar_real` itera `resposta.body` por chunks escrevendo em `createWriteStream`, reportando bytes / `Content-Length`; as funções passam o callback adiante e reportam as transições de fase.
  - Depende de: nenhuma
- [x] **T-2 — Evento SSE `ferramenta_progresso` na rota de instalar**
  - Critérios: cenário "Evento de progresso no SSE"
  - Arquivos: `backend/modulos/ferramentas.ts`, `backend/servidor.ts`, `testes/ferramentas.test.ts`
  - Teste primeiro: com emissor fake e `baixar` que reporta progresso, `instalar_ferramenta` emite `ferramenta_progresso` com `{ nome, fase, bytes, total }` em cada transição e só resolve no fim; sem emissor, nada muda (compatível).
  - Implementação: `instalar_ferramenta` recebe `aoProgresso?` e a passa ao instalador; o servidor injeta o callback que chama `emitir_evento('ferramenta_progresso', …)` (C-9).
  - Depende de: T-1
- [x] **T-3 — Barra de progresso ao vivo na tela Ferramentas**
  - Critérios: cenário "Barra na tela real" + `vue-tsc` limpo
  - Arquivos: `frontend/src/telas/ferramentas.vue`
  - Teste primeiro: `vue-tsc --noEmit` limpo; a tela substitui a mensagem estática "Instalando…" por `v-progress-linear` (determinística com total, indeterminística sem) + rótulo da fase em pt-BR + contador "X MB de Y MB".
  - Implementação: `EventSource('/api/eventos')` aberta só durante a instalação (fecha no fim da ação e no `onUnmounted`); evento `ferramenta_progresso` atualiza o estado local do card em curso.
  - Depende de: T-2
- [x] **T-4 — Verificação final (suíte completa + tela)**
  - Critérios: todos os cenários do requisito novo
  - Arquivos: nenhum novo (re-rodar a suíte)
  - Suíte geral 100% verde (baseline 235 + novos testes: 241/241) e `vue-tsc`/`tsc` limpos. Na tela: a barra determinística foi provada com o ffmpeg — como instalar uma ferramenta que já existe é **no-op** (não re-baixa, não exibe barra), o ffmpeg foi tornado ausente antes de "Instalar"; o card então mostrou a barra determinística avançando com o contador de MB real ("Baixando… · 15,4 MB de 109,5 MB") até "ok". A barra indeterminística da fase de pip está coberta pelo teste "Fases de extração e pip indeterminísticas" (ver na tela exigiria um download real do ComfyUI, ~30 min — aceito o teste).
  - Depende de: T-1, T-2, T-3
