## Why

Primeira versão executável do "Gangoy Vídeos": uma base que sustenta as fases F1–F5 (história, imagens, voz, montagem, entrega). Registro retroativo da F0, migrada do formato TDD antigo (`docs/001-fundacao/`); implementada e concluída em 2026-10-30.

## What Changes

- Shell Electron + Vue 3 + Vuetify 3 (tema claro/escuro, pt-BR), API local Node com SQLite e testes.
- Workspace `GangoyVideosWorkspace` com seleção no primeiro uso.
- Detecção de recursos por GPU e matriz de sugestões de modelos.
- Fila de jobs com agendador por GPU (paralelo em 2 GPUs, serial em 1), prioridade interativo × batch, monitor global via SSE.
- Painel de ferramentas (ffmpeg, Ollama, Python embutido) e serviço Ollama (listar modelos, política `keep_alive`).
- Contratos zod para os JSON de jobs; dashboard com recursos e recomendações.

## Capabilities

### New Capabilities
- `shell-workspace`: app Electron, tema e workspace.
- `recursos-gpu`: inventário de GPU/CPU/RAM, matriz de sugestões e dashboard.
- `ferramentas-ollama`: painel de ferramentas e serviço Ollama.
- `fila-jobs`: agendador por GPU, prioridade, falhas, retomada e monitor SSE.
- `contratos-json`: validação zod dos JSON de saída de job.

### Modified Capabilities
(nenhuma)

## Impact

Cria todo o scaffold do projeto (`app/`, `backend/`, `frontend/`, `banco/`, `testes/`). Fora do escopo: enredo, personagens, imagens, voz, montagem e upload (F1–F5); download pesado de ComfyUI/SDXL/LTX-Video (a estrutura do instalador entra aqui, os downloads em F2/F4); empacotamento macOS/Linux (F6).
