# Tasks

Regras desta change (ver design D9 e D11):
- As tarefas de mover (grupo 2 e 3.1) passam de 5 arquivos por serem mecânicas: o `mover.mjs` faz `git mv` e reescreve imports. Os ajustes manuais seguem o limite de 5.
- Critério de cada tarefa de mover: `npx tsc --noEmit -p tsconfig.node.json` sem erro e `npx vitest run --project node --exclude "testes/estrutura/**"` verde, com a mesma contagem registrada na 1.1 (ajustada só pela 2.14).
- Destinos: sempre as tabelas do `design.md`, à risca.

## 1. Preparação

- [x] 1.1 Linha de base (o usuário autorizou rodar em paralelo com a `frontend-react`, que só mexe em `frontend/`, `testes/web` e `testes/ui`; não espere a árvore limpa): rodar `npx vitest run --project node`, `npm run typecheck` e `npm run build` e registrar aqui as contagens (esperado: 245 arquivos, 1787 testes). Verificação: números gravados nesta tarefa.
  - Registrado: node 245 arquivos, 1787 testes; `tsc -p tsconfig.node.json` ok; `npm run typecheck` falha só em `frontend/web/router.tsx` (frontend-react); `npm run build` ok.
- [x] 1.2 Teste de estrutura primeiro (todos os cenários de `estrutura-codigo`): criar `testes/estrutura/estrutura_codigo.test.ts` com a lista das 18 pastas como constante, cobrindo pastas do backend, nomes únicos, arquivos de rotas, imports do núcleo, pastas do Electron e espelho dos testes. Verificação: `npx vitest run testes/estrutura` falha pelos motivos esperados (pastas antigas existem); registrar o nº de casos.
  - Registrado: 8 casos, 6 vermelhos (esperado).
- [x] 1.3 Ferramenta de mudança de lugar (D9): criar `openspec/changes/organizar-backend-electron/mover.mjs` e `mapa.json` com todas as linhas das tabelas do design, agrupadas pela chave usada na linha de comando (`nucleo`, `fila`, …, `electron`, `e2e`, `frontend`; cada chave de backend leva também os testes de `testes/backend/<pasta>/`). Modos `--conferir` (toda origem existe, nenhum destino repete, 122 + 7 + 5 + 1 + 245 entradas menos o arquivo apagado) e `--simular <chave>` (mostra os imports que mudaria, sem gravar). Verificação: `node mover.mjs --conferir` sem apontamentos e `--simular canais` com saída coerente.

## 2. Backend por funcionalidade (estrutura-codigo: Servidor organizado por funcionalidade; Testes espelham as pastas do servidor)

- [x] 2.1 `nucleo` (13 arquivos e 40 testes): `node mover.mjs nucleo`; à mão, `testes/backend/nucleo/config_literais.test.ts` (`backend/nucleo/config.ts`, `backend/nucleo/servidor.ts`), o `dev:api` do `package.json` e o `tsx backend/nucleo/servidor.ts` de `scripts/dev.cjs`. Cobre config-central "Varredura do backend". Verificação: critério do topo e `npm run dev:api` sobe a API.
- [x] 2.2 `fila` (7 arquivos e 11 testes): `node mover.mjs fila`. Verificação: critério do topo.
- [x] 2.3 `sistema` (9 arquivos e 13 testes): `node mover.mjs sistema`. Verificação: critério do topo.
- [x] 2.4 `ferramentas` (5 arquivos e 10 testes): `node mover.mjs ferramentas`. Verificação: critério do topo.
- [x] 2.5 `provedores` e `ollama` (5 arquivos e 5 testes): `node mover.mjs provedores` e `node mover.mjs ollama`. Verificação: critério do topo.
- [x] 2.6 `comfyui` e `modelos` (9 arquivos e 16 testes): `node mover.mjs comfyui` e `node mover.mjs modelos`. Verificação: critério do topo.
- [x] 2.7 `canais` e `referencias` (10 arquivos e 10 testes): `node mover.mjs canais` e `node mover.mjs referencias`. Verificação: critério do topo.
- [x] 2.8 `projetos` e `personagens` (7 arquivos e 19 testes): `node mover.mjs projetos` e `node mover.mjs personagens`. Verificação: critério do topo.
- [x] 2.9 `roteiro` (11 arquivos e 40 testes): `node mover.mjs roteiro`. Verificação: critério do topo.
- [x] 2.10 `documento` e `traducao` (12 arquivos e 12 testes): `node mover.mjs documento` e `node mover.mjs traducao`. Verificação: critério do topo.
- [x] 2.11 `voz` (15 arquivos e 27 testes): `node mover.mjs voz`. Verificação: critério do topo.
- [x] 2.12 `midia` (13 arquivos e 20 testes): `node mover.mjs midia`. Verificação: critério do topo.
- [x] 2.13 `montagem` (4 arquivos e 9 testes): `node mover.mjs montagem`. Verificação: critério do topo.
- [x] 2.14 Lixo do backend (D10): tirar de `testes/backend/fila/contratos.test.ts` o caso `entrada_imagem_valida_e_invalida` e o import, apagar `backend/contratos/esquema_entrada_imagem.ts` e conferir que `backend/modulos/`, `backend/rotas/` e `backend/contratos/` sumiram. Verificação: critério do topo com 1786 testes; cenário "Varredura das pastas do servidor" do teste de estrutura verde.
- [x] 2.15 Testes fora de `testes/backend/` (D8): `node mover.mjs e2e` e `node mover.mjs frontend`; à mão, um `'..'` a menos no `__dirname` de `classes_vuetify` e `frontend_sem_fetch_cru`. Verificação: critério do topo; cenário "Espelho dos testes" verde.

## 3. Electron (estrutura-codigo: Código do Electron numa pasta só)

- [x] 3.1 Mover o Electron: `node mover.mjs electron` (`app/`, `scripts/`, `build/installer.nsh`, `backend/entrada_electron.ts` → `electron/api/entrada_api.ts` e os 8 testes para `testes/electron/`); apagar as pastas `app/`, `scripts/` e `build/` vazias. Verificação: `npx vitest run testes/electron` com os mesmos casos de antes.
- [x] 3.2 Instalador (instalador-windows "Script do instalador"): primeiro `testes/electron/instalador_config.test.ts` passa a esperar `electron/instalador/installer.nsh` (vermelho); depois `electron-builder.yml` (`buildResources` e `nsis.include`). Verificação: o teste fica verde.
- [x] 3.3 Build do Electron (D6): `electron.vite.config.ts` (entradas `main`, `api` e `preload`, import de `token_dev.cjs`, comentário da linha 1) e `tsconfig.node.json` (`electron/**/*.ts`). Verificação: `npm run typecheck` e `npm run build` geram `out/main/index.js`, `out/main/api.js` e `out/preload/index.js`.
- [x] 3.4 Scripts de dev (shell-workspace "Supervisor reinicia com 75"): `electron/scripts/electron-clean.cjs` (raiz `'..', '..'`), `electron/scripts/dev.cjs` (`node electron/scripts/...`), scripts `dev`, `dev:ui` e `preview` do `package.json` e o texto do `describe` em `testes/electron/processo_api.test.ts`. Verificação: `npx vitest run testes/electron` verde e `npm run dev` abre o app; cenário "Pastas do Electron" do teste de estrutura verde.

## 4. Lixo e referências antigas

- [x] 4.1 `@swc/core` (D10): `npm uninstall @swc/core` e tirar a entrada da `allowScripts` do `package.json`. Verificação: `npm ls` sem erro de peer e `npm run build` passa.
- [x] 4.2 Pastas locais não versionadas (D10): perguntar ao usuário e, com o "sim", apagar `ferramentas/voz_local_poc/` e `ferramentas/kokoro/`. Verificação: `ls ferramentas` sem as duas pastas e `git status` sem mudança (não estavam no git).
- [x] 4.3 Comentários em `compartilhado/contratos/` (`cena.ts`, `erro.ts`, `job.ts`, `personagem.ts`, `projeto.ts`) com os caminhos novos. Verificação: `git grep -n -E "backend/(modulos|rotas|contratos)" -- compartilhado` vazio.
- [x] 4.4 `README.md` (tabela de pastas: `backend/` por funcionalidade, `electron/`, sem `app/` e `scripts/`), `frontend/src/api.ts`, `frontend/src/ponte_gangoy.d.ts` (se ainda existirem) e `ferramentas/tts/voxcpm_motor.py`. Verificação: `git grep` da 4.5 sem apontamentos nesses arquivos.
- [x] 4.5 Comentários dentro de `backend/`, `electron/` e `testes/` que citam caminhos velhos (mecânica, pode passar de 5 arquivos). Verificação: `git grep -n -E "backend/(modulos|rotas|contratos|servidor|config|banco|caminhos|seguranca|entrada_electron)|app/(main|preload)|scripts/(dev|electron-clean|token_dev|reinicio_api)|build/installer" -- . ":!openspec"` vazio.

## 5. Verificação final

- [x] 5.1 Suíte e build: `npx vitest run testes/estrutura` verde (todos os cenários automatizados de `estrutura-codigo`); `npx vitest run` completo; projeto `node` com 246 arquivos e 1786 + casos da 1.2; `npm run typecheck`; `npm run build`; `graphify update .`. Registrar as contagens no `design.md`.
- [x] 5.2 Na tela, com o usuário (cenário "App sobe igual"): `npm run dev` (canais aparecem, um job roda, troca de workspace reinicia a API) e `npm run preview`. Opcional: `npm run dist` gera o instalador. Feito: `npm run dev` sobe o Electron e a API pela entrada nova, e Início, Canais, Sistema (tabela de GPUs) e Personagens carregam os dados reais, sem erro no console. Não exercitados na tela (cobertos pela suíte): rodar um job, trocar de workspace, `preview` e `dist`.

## Workflow follow-up

- Arquivar a change com `/opsx:archive` (cria a spec `estrutura-codigo` e atualiza `config-central`, `instalador-windows` e `shell-workspace`).
