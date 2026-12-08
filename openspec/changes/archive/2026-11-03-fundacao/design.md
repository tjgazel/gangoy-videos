## Context

Sistema de longo ciclo, com contratos entre processos (Node ↔ Python por subprocess + JSON). Windows primeiro (F0–F5); macOS/Linux na F6. Identificadores sem acento; pt-BR na UI e nos comentários.

## Goals / Non-Goals

**Goals:** base executável e testável para F1–F5. **Non-Goals:** ver "Fora" no proposal.

## Decisões globais (aprovadas)

- Vídeo: dois modos por projeto — Ken Burns (SD + ffmpeg) e movimento real (ComfyUI + LTX-Video).
- Estilos: LoRAs públicos via painel + LoRAs/Checkpoints do próprio usuário (detecção em diretório do workspace).
- Voz: Kokoro-TTS pt-BR, motor plugável; por projeto: voz própria por personagem ou modo narrado.
- LLM: Ollama local; o painel lista os instalados; escolha por projeto.
- Frontend: Electron + Vue 3 + Vuetify 3 (claro/escuro, pt-BR).
- Personagens: fichas visuais + seed determinístico por cena.
- Resolução: 720p padrão, 1080p opcional por projeto. Duração de cena: ~7 s padrão, ajustável.
- TypeScript estrito em backend, frontend e Electron; zod valida os contratos JSON com Python; type hints nas APIs públicas do Python.
- Agendador por GPU: 1 job por GPU, GPU com mais VRAM livre que atenda a demanda, interativo > batch, paralelo entre GPUs.
- Monitor de fila global visível em todas as telas, com SSE.

## Decisões técnicas

- **D-1:** TS `strict` em todos os contextos JS — sistema de longo ciclo com contratos entre processos.
- **D-2:** `electron-vite` para main/preload/renderer num pipeline só, hot reload em dev.
- **D-3:** Node 22 + Express + `node:sqlite` (SQLite nativo, sem compilar dependência; validado em `DatabaseSync` no Node 22.23.2); migrações SQL simples em `banco/migrations/`.
- **D-4:** Python embutido (build oficial embeddable) em `ferramentas/python/`, sem instalação global; libs via `pip` nesse prefixo.
- **D-5:** Detecção por GPU (não agregada): Windows `nvidia-smi`; Linux `nvidia-smi`/`rocm-smi`; macOS `system_profiler`. Sem GPU → modo CPU com aviso claro.
- **D-6:** Ollama é detectado, nunca instalado pelo app. `keep_alive` é usado **por request** (`0` quando job na mesma GPU libera VRAM; senão padrão ~5 min), nunca por variável de ambiente.
- **D-7:** SSE (`/evento`) para o monitor: uma conexão local, sem polling nem WebSocket.
- **D-8:** Ferramentas em `ferramentas/` dentro do app, ações idempotentes (detectar → baixar/verificar → reportar), log em `workspace/logs/`.
- **D-9:** Vitest para lógica de domínio; pytest para os contratos do lado Python (em diante).

## Decisões tomadas na execução

- **T-6 (Electron no Windows):** o sandbox do Chromium falha na árvore do projeto (ACL restritiva) → `NO_SANDBOX=1` no runner de dev; ícones via `@mdi/js` + `mdi-svg`.
- **T-10 (toast):** o Vuetify 3.13.7 local não traz `useToast` → toast mínimo em `barra_global.vue` (mensagem + ação "Ver fila", 7 s). `@mdi/js` não exporta o ícone de fila puro → `mdiInbox`.
- **T-8 / T-14 (GPUs):** listagem real (nvidia-smi) adiada; `fonte_sistema` devolve lista vazia e a tela mostra orientação. Para verificar telas de recursos sem GPU visível: `GANGOY_FAKE_GPS=1 npm run dev:api` (duas GPUs fake, 12/9 GB e 8/5 GB). A fonte injetável em `criar_servidor` cobre os testes.
- **T-12 (Ollama):** `keep_alive_para` é função pura testável com `url_base` fake.
- **T-13 (zod 4):** `z.infer<S>` é palavra reservada no TypeScript → helpers usam `z.ZodType<T>`; `.strict()` garante objeto exato; a rejeição cita o caminho do campo.
- **T-15 (fechamento):** smoke em `testes/e2e_smoke.test.ts` (o vitest só coleta `testes/**/*.test.ts`); critérios `[V]` C-1, C-2, C-5, C-9, C-13 confirmados pelo usuário; suíte geral 52/52.

## Desvios do plano

T-7, T-9 e T-10 terminaram com 7 arquivos (limite: 5), por unidades de aceite inteiras (seletor de pastas do SO; migrações + rotas C-8/C-10; barra global + painel + toast da C-9).

## Risks / Trade-offs

- Sem GPU visível no CI → C-3/C-4/C-13 usam inventário fake injetável.
- Comportamento de `keep_alive: 0` (unload imediato) validado na tarefa do serviço Ollama.
- `nvidia-smi` ausente em algumas máquinas → fallback de mensagem, sem crash.
- 1080p no modo movimento real pode não caber em GPUs de 16 GB → a matriz prevê "usável em teste" com aviso.

## Open Questions / Pendências

Menu de configurações para migrar o workspace e itens análogos: ver "Melhorias futuras" em `tasks.md`.
