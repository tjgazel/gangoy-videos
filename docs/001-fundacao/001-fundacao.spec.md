# Fundação Gangoy Vídeos (F0) — Especificação

> Status: concluída (verificação final T-15, 2026-10-30)
> Criada em: 2026-10-23

## Objetivo
Primeira versão executável do "Gangoy Vídeos": shell Electron + Vue + Vuetify, API local Node com SQLite, detecção de recursos por GPU, agendador de jobs por GPU, monitor de fila global e painel de ferramentas. Fundamenta as fases F1–F5 (história, imagens, voz, montagem, entrega).

## Escopo
- **Dentro:** scaffold completo (Electron, Vue 3, Vuetify 3, Express, SQLite, testes); workspace `GangoyVideosWorkspace` com seleção no primeiro uso; detecção de recursos por GPU + matriz de sugestões; fila de jobs com agendador por GPU (paralelo em 2 GPUs, serial em 1) e prioridade interativa × batch; monitor de fila global (barra + painel + toasts) via SSE; painel de ferramentas (ffmpeg, Ollama, Python embutido) com status e ações idempotentes; serviço Ollama (listar modelos, probe, política `keep_alive`); contratos zod para os JSON de jobs; dashboard com recursos e recomendações.
- **Fora:** geração de enredo, personagens, imagens, voz, montagem e upload (F1–F5); download pesado de ComfyUI/SDXL/LTX-Video (estrutura de instalador entra aqui, os downloads em F2/F4); empacotamento macOS/Linux (F6).

## Log de decisões globais (aprovadas)
- Vídeo: dois modos por projeto — Ken Burns (SD + ffmpeg) e movimento real (ComfyUI + LTX-Video).
- Estilos: LoRAs públicos via painel + LoRAs/Checkpoints do próprio usuário (detecção em diretório do workspace).
- Voz: Kokoro-TTS pt-BR, motor plugável; por projeto: voz própria por personagem ou modo narrado.
- LLM: Ollama local; o painel lista os instalados; escolha por projeto.
- Frontend: Electron + Vue 3 + Vuetify 3 (claro/escuro, pt-BR); Node↔Python por subprocess + JSON.
- Personagens: fichas visuais + seed determinístico por cena.
- Resolução: 720p padrão, 1080p opcional por projeto. Duração de cena: ~7 s padrão, ajustável.
- SO: Windows primeiro (F0–F5); macOS/Linux na F6. Identificadores sem acento, pt-BR na UI/comments.
- **TypeScript estrito** em backend, frontend e Electron; zod valida os contratos JSON com Python; type hints nas APIs públicas do Python.
- **Agendador por GPU** (recursos listados): 1 job por GPU, GPU com mais VRAM livre que atenda a demanda, interativo > batch, paralelo entre GPUs.
- **Monitor de fila global** visível em todas as telas, com SSE.

## Decisões técnicas
- D-1: TS `strict` em todos os contextos JS (contratos, refatoração, editor) — motivo: sistema de longo ciclo com contratos entre processos.
- D-2: `electron-vite` para main/preload/renderer num pipeline só, hot reload em dev.
- D-3: Node 22 + Express + `node:sqlite` (SQLite nativo do Node, sem compilação de dependência — validado em `DatabaseSync` no Node 22.23.2); migrações SQL simples em `banco/migrations/`.
- D-4: Python embutido (build oficial embeddable) em `ferramentas/python/`, sem instalação global; libs via `pip` nesse prefixo.
- D-5: Detecção por GPU (não agregada): Windows `nvidia-smi`; Linux `nvidia-smi`/`rocm-smi`; macOS `system_profiler`. Sem GPU → modo CPU com aviso claro.
- D-6: Ollama é detectado, nunca instalado pelo app. `keep_alive` usado **por request** (`0` quando job na mesma GPU libera VRAM; senão padrão ~5 min) — nunca variável de ambiente.
- D-7: SSE (`/evento`) para o monitor: uma conexão local, sem polling nem WebSocket.
- D-8: Ferramentas em `ferramentas/` dentro do app, ações idempotentes (detectar → baixar/verificar → reportar), log em `workspace/logs/`.
- D-9: Vitest para lógica de domínio (agendador, matriz, workspace, contratos); pytest para os contratos do lado Python (em diante).

## Critérios de aceite
Cada critério é verificável: por teste automatizado `[T]` ou na tela `[V]`.
- C-1 `[V]` Com `dev`, o app abre com Vue + Vuetify; trocar o tema claro/escuro persiste entre sessões (tela: dashboard).
- C-2 `[T][V]` No primeiro uso, o app pede o local do workspace com pré-seleção da raiz em dev (tela: diálogo na inicialização).
- C-3 `[T]` Dado um inventário (real ou fake), quando `perfil_recursos` executa, então retorna nome, VRAM total e VRAM livre **por GPU**, mais CPU/RAM.
- C-4 `[T]` Dada uma VRAM livre, quando a matriz de sugestões avalia, então retorna a classe recomendada de LLM/imagem/movimento (função pura).
- C-5 `[T][V]` Na tela Ferramentas, cada item (ffmpeg, Ollama, Python embutido) mostra chip de status e botão verificar/instalar idempotente; falha exibe mensagem em pt-BR (testes: `testes/ferramentas.test.ts` — detecção presente/ausente, idempotência, mensagens pt-BR; tela: ferramentas).
- C-6 `[T]` Dados dois jobs com demanda na mesma GPU, o agendador executa em série; dados dois jobs em GPUs distintas, executa em paralelo (testes com job de mock).
- C-7 `[T]` Dado um job interativo enfileirado atrás de um batch, então o interativo executa antes (prioridade).
- C-8 `[T]` Dado um job que falha, então o registro contém `mensagem` + `sugestao` estruturados e a API os devolve.
- C-9 `[T][V]` Em qualquer tela, a barra global mostra o job ativo (rótulo, progresso, GPU); o painel Fila mostra a fila com ações; ao concluir, aparece toast com ação (testes: `testes/evento_sse.test.ts` — stream + `job_atualizado` a cada mudança de status; tela: todas).
- C-10 `[T]` Dado um job ativo quando o app encerra, então ao reabrir ele aparece como `interrompido` com opção de retomar.
- C-11 `[T]` Dado um JSON de saída de job inválido para o esquema, a validação rejeita com caminho do erro claro; válido, aceita.
- C-12 `[T]` Dado um servidor Ollama fake, o serviço lista modelos; dados contexto de conflito na mesma GPU, a request carrega `keep_alive: 0`; sem conflito, não força `0` (testes: `testes/servico_ollama.test.ts`).
- C-13 `[V]` Na tela Dashboard, o usuário vê as GPUs (nome, total, livre) e recomendações por classe (`recomendado` / `usavel` / `indisponivel`) (tela: dashboard).

## Riscos e dúvidas em aberto
- O ambiente de teste pode não ter GPU visível para o CI → os critérios C-3/C-4/C-13 usam inventário fake injetável.
- Comportamento de `keep_alive: 0` no Ollama (unload imediato) deve ser validado na T que implementa o serviço.
- `nvidia-smi` ausente em algumas máquinas → fallback de mensagem, sem crash.
- 1080p no modo movimento real pode ficar fora da VRAM em GPUs 16 GB → matriz já prevê "usável em teste" com aviso.
