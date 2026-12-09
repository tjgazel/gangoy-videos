# Proposal

## Why

O `backend/` está organizado por tipo de arquivo (`modulos/` com 85 arquivos soltos, `rotas/`, `contratos/`), e o código do Electron está espalhado entre `app/`, `scripts/`, `build/` e `backend/entrada_electron.ts`. Para dar manutenção numa funcionalidade (voz, roteiro, render…), um humano precisa procurar em três pastas e adivinhar nomes. Agrupar por funcionalidade torna a busca direta e permite verificar a estrutura com teste.

## What Changes

- `backend/` passa a ter uma pasta por funcionalidade (`canais/`, `projetos/`, `roteiro/`, `documento/`, `traducao/`, `personagens/`, `voz/`, `midia/`, `montagem/`, `referencias/`, `modelos/`, `comfyui/`, `ollama/`, `fila/`, `sistema/`, `ferramentas/`, `provedores/`) e uma pasta `nucleo/` com a infraestrutura compartilhada (servidor, banco, config, segurança, erros…). Somem `backend/modulos/`, `backend/rotas/` e `backend/contratos/`. Rotas viram `<pasta>/rotas_<nome>.ts`; os demais arquivos mantêm o nome.
- Todo o código do Electron vai para `electron/` (`main/`, `preload/`, `api/`, `scripts/`, `instalador/`); somem `app/`, `scripts/` e `build/`. Ajustes em `electron.vite.config.ts` (só seções `main` e `preload`), `electron-builder.yml`, `package.json` (scripts) e `tsconfig.node.json`.
- Testes: `testes/backend/<pasta>/` espelha as pastas do backend; testes do Electron em `testes/electron/`; e2e em `testes/e2e/`; testes que leem o frontend em `testes/frontend/`.
- Remoção de lixo: `backend/contratos/esquema_entrada_imagem.ts` (só tinha o próprio teste), a dependência `@swc/core` (peer opcional do electron-vite, sem uso) e, com confirmação do usuário, as pastas locais não versionadas `ferramentas/voz_local_poc/` e `ferramentas/kokoro/`.
- Teste novo de estrutura que falha se aparecer arquivo fora das pastas combinadas.
- Nenhum comportamento da API, do app ou das telas muda.

## Capabilities

### New Capabilities
- `estrutura-codigo`: regras verificáveis de onde fica cada parte do código do servidor, do Electron e dos testes.

### Modified Capabilities
- `config-central`: o cenário da varredura passa a citar `backend/nucleo/config.ts`.
- `instalador-windows`: o cenário do script do instalador passa a citar `electron/instalador/installer.nsh`.
- `shell-workspace`: o requisito de reinício da API passa a citar `electron/scripts/dev.cjs`.

## Impact

- Código: todos os 122 arquivos de `backend/`, os 7 de `app/`, os 5 de `scripts/`, `build/installer.nsh` e os imports de `testes/` (inclusive `testes/apoio/`).
- Configuração: `package.json`, `package-lock.json`, `electron.vite.config.ts`, `electron-builder.yml`, `tsconfig.node.json`, `README.md`.
- Fora do escopo: o frontend (`frontend/`), a seção `renderer` do `electron.vite.config.ts`, o `vitest.config.ts` e as dependências do frontend (são da change `frontend-react`); `banco/migrations/` (continua na raiz); dividir o `servidor.ts` ou mudar código além de caminhos de import; worktrees antigos em `.claude/worktrees/`.
