## Why

Permitir criar um projeto de vídeo (título, personagens, modelo Ollama, parâmetros) e gerar um enredo narrativo com cenas ordenadas e seed determinístico via Ollama local. O resultado alimenta a F2 (imagens/vídeo) com entradas já validadas em contrato. Registro retroativo da F1, migrada do TDD antigo (`docs/002-historia/`); concluída em 2026-11-03 (97/97 testes).

## What Changes

- Migrações SQL 003–005: tabelas `projetos`, `personagens`, `cenas` (`node:sqlite`).
- CRUD de projeto e personagem via API REST local; seed determinístico (SHA-256 hex de 64 chars) por personagem e por cena.
- `GET /api/modelos`: lista os modelos Ollama instalados.
- Geração de enredo: prompt pt-BR, chamada Ollama injetável, validação zod strict, criação das cenas e gravação do texto no projeto.
- Job de geração na fila (F0) com prioridade `interativo` e SSE `job_atualizado`.
- Telas Vue: lista de projetos, novo projeto e detalhe do projeto; métodos novos no `api.ts` do frontend.

## Capabilities

### New Capabilities
- `projetos`: CRUD de projetos de vídeo.
- `personagens`: fichas visuais com seed determinístico.
- `enredo-cenas`: geração de enredo e cenas via Ollama.
- `telas-projeto`: telas de lista, novo projeto e detalhe.

### Modified Capabilities
- `fila-jobs`: job de gerar enredo na fila.
- `ferramentas-ollama`: endpoint de modelos instalados.
- `contratos-json`: contratos zod de projeto, personagem, cena e enredo.

## Impact

Código em `backend/contratos/`, `backend/modulos/` (projetos, personagens, enredo, job_enredo, servico_ollama), `backend/servidor.ts`, `banco/migrations/003–005`, `frontend/` e `testes/`. Fora do escopo (F2+): render de imagens/vídeos, voz TTS, montagem, upload, download de LoRAs/ComfyUI e histórico de múltiplos enredos por projeto.
