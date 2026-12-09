# Design

## Context

Motivação em `proposal.md`. Estado conferido em 2026-12-09 (`git ls-files`, imports lidos por `grep`):
- `backend/`: 6 arquivos na raiz, `contratos/` (10), `modulos/` (85), `rotas/` (21) = 122. Imports todos relativos e sem extensão (`'./enredo'`, `'../modulos/erros'`); há `import()` dinâmico, `vi.mock('…')`, `typeof import('…')` e `createRequire(...)('…')` nos testes.
- Ciclos de import já existem (`enredo` ↔ `plano_fatos`, `ingles` ↔ `enredo`; `manipuladores_jobs` importa todos os jobs). A mudança só troca caminhos; não cria nem quebra ciclo.
- Único uso de caminho relativo ao arquivo: `scripts/electron-clean.cjs` (`path.join(__dirname, '..')`) e o `__dirname` de `app/main/index.ts`, que aponta para `out/main` (saída do build, não muda). O `servidor.ts` detecta o CLI por `argv[1].endsWith('servidor.ts')`, que continua valendo.
- Suíte `node` hoje: 245 arquivos, 1787 testes. O projeto `node` do Vitest inclui `testes/**/*.test.ts` (menos `testes/ui/`), então pastas novas em `testes/` entram sem mexer no `vitest.config.ts`.

## Goals / Non-Goals

**Goals:** cada funcionalidade numa pasta; nomes de arquivo únicos no `backend/`; Electron numa pasta só; testes espelhando o backend; estrutura protegida por teste.

**Non-Goals:** mudar comportamento, dividir `servidor.ts` (950 linhas) ou `enredo.ts` (1821), renomear funções, mexer em `banco/migrations/`.

## Decisions

### D1. Pastas por funcionalidade, com nomes das telas
18 pastas: `nucleo`, `fila`, `sistema`, `ferramentas`, `provedores`, `ollama`, `comfyui`, `modelos`, `canais`, `referencias`, `projetos`, `roteiro`, `documento`, `traducao`, `personagens`, `voz`, `midia`, `montagem`. `roteiro/` (aba Roteiro e Plano) guarda o `enredo.ts`, o plano de episódios e a edição de cenas; `midia/` é o render de imagem e vídeo por cena; `montagem/` é montagem, legenda e exportação.
- Descartado: manter camadas (`modulos/`, `rotas/`), que é o problema; uma pasta por rota de tela (`episodios/`, `cenas/`, `render/`), que espalharia o `enredo` e os jobs em pastas de 1 ou 2 arquivos.

### D2. Convenção de nomes
- `rotas/<x>.ts` → `<pasta>/rotas_<x>.ts` (casa com os testes `rotas_<x>.test.ts` que já existem).
- Contratos mantêm o nome (`esquema_<x>.ts`) e vão para a pasta da funcionalidade dona; `contratos/validar.ts` → `nucleo/validar.ts`.
- Todos os outros arquivos mantêm o nome. Resultado: nenhum nome repetido no `backend/` (busca por nome leva a um arquivo só).
- Descartado: `<pasta>/rotas.ts` sem sufixo (pastas com duas rotas precisariam de exceção, e vários `rotas.ts` atrapalham a busca por nome); tirar prefixos como `servico_`/`job_` (mudaria nomes que os testes e os specs já usam).

### D3. Núcleo e regra de dependência
`nucleo/` tem servidor, banco, config, caminhos, segurança, erros, relógio, barramento de eventos (e a rota SSE `rotas_evento.ts`), gravação atômica, permissões de gravação, `executar_ffmpeg` (usado por 4 funcionalidades) e `validar`. Fora o `servidor.ts`, o núcleo só importa o núcleo e `compartilhado/` (já é assim hoje; o teste de estrutura passa a garantir).
- `manipuladores_jobs.ts` fica em `fila/`: é o registro "qual job roda o quê" e importa as funcionalidades, como o servidor. Descartado no núcleo, que passaria a depender das funcionalidades.
- `esquema_saida_job.ts` (em `fila/`) e `esquema_cena.ts` (em `roteiro/`) só são usados por testes, mas são os contratos do spec `contratos-json`: ficam.

### D4. Atribuições que poderiam ir para mais de uma pasta
- `rotas/episodios.ts` e `rotas/cenas.ts` → `roteiro/` (plano, replanejar, gerar enredo por episódio, edição e reescrita de cena), com `esquema_plano_edicao` e `esquema_cena_edicao`.
- `transcritor` e `fala` → `voz/`; `analise_midia`, `descrever_quadros` e `youtube_download` → `referencias/` (só o estudo de referências os usa como função principal).
- `instalar_voz_local` → `ferramentas/` (todos os instaladores juntos); `agendador_gpu` → `fila/`; `perfil_recursos`, `matriz_sugestoes`, `temas` e workspace → `sistema/` (tela Sistema).
- `catalogo_modelos`, `visuais`, `pacotes_movimento` e as rotas de modelos e de pacotes de movimento → `modelos/` (tela Modelos); `servico_comfyui`, `processo_comfyui` e os workflows → `comfyui/`.

### D5. `entrada_electron.ts` vai para `electron/api/entrada_api.ts`
Ele só existe por causa do `utilityProcess` (`process.parentPort`), é a entrada `api` do build `main` e conversa com `electron/main/processo_api.ts`. Em `electron/`, quem mantém o Electron acha tudo num lugar, e o backend continua rodando sozinho por `tsx backend/nucleo/servidor.ts`. O `import('./servidor')` vira `import('../../backend/nucleo/servidor')`. Descartado: deixar em `backend/nucleo/`, misturando código do Electron no servidor.

### D6. Electron
- `app/main/*` → `electron/main/`; `app/preload/index.ts` → `electron/preload/index.ts`; `build/installer.nsh` → `electron/instalador/installer.nsh`.
- `scripts/*` (os 5 arquivos) → `electron/scripts/`: todos só servem para subir o app desktop em dev/preview. Ajustes: `electron-clean.cjs` usa `path.join(__dirname, '..', '..')`; `dev.cjs` chama `node electron/scripts/...`; `electron.vite.config.ts` importa `./electron/scripts/token_dev.cjs`.
- `electron.vite.config.ts`: só as entradas de `main` (`electron/main/index.ts`, `electron/api/entrada_api.ts`), `preload` e o comentário da linha 1. As saídas (`out/main/index.js`, `out/main/api.js`) não mudam, então `main` do `package.json` e o `__dirname` do main ficam iguais.
- `electron-builder.yml`: `directories.buildResources: electron/instalador` e `nsis.include: electron/instalador/installer.nsh` (`build/` só tinha o `.nsh`; não há ícones).
- `package.json`: `dev`, `dev:api` (`tsx backend/nucleo/servidor.ts`), `dev:ui`, `preview`. `tsconfig.node.json`: `app/**/*.ts` → `electron/**/*.ts`.

### D7. `banco/migrations/` fica na raiz
O empacotado a copia para `resources/banco/migrations` e o `ambiente_api` aponta para lá. Mover mexeria em config, empacotamento e em 5 testes de migração por pouco ganho. Descartado nesta change.

### D8. Testes
Regra: o teste vai para a pasta do arquivo principal que ele testa (`rotas_<x>` → pasta de `rotas_<x>.ts`; teste de servidor inteiro → `nucleo/`). Exceções fora de `testes/backend/`: `testes/e2e/` (atravessa tudo), `testes/electron/` (main, scripts, instalador, entrada da API) e `testes/frontend/` (3 testes do projeto `node` que leem `frontend/src`). `testes/apoio/` não muda de lugar, só de imports. A profundidade de `testes/backend/<pasta>/` não muda; nas pastas de 2 níveis os caminhos montados com `__dirname` (`classes_vuetify`, `frontend_sem_fetch_cru`) perdem um `'..'`.

### D9. Script de mudança de lugar, guardado na change
`openspec/changes/organizar-backend-electron/mover.mjs` com `mapa.json` (origem → destino de todas as linhas das tabelas abaixo). `node mover.mjs <pasta>` faz `git mv` dos arquivos daquela pasta e reescreve todo literal de string que começa com `./` ou `../` e resolve para um arquivo existente (tenta `''`, `.ts`, `.tsx`, `.cjs`, `.d.cts`), em `backend/`, `electron/`, `app/`, `scripts/`, `testes/`, `compartilhado/` e `electron.vite.config.ts`: resolve a partir do lugar antigo do arquivo que importa, troca o alvo pelo destino se ele estiver no mapa e recalcula o caminho a partir do lugar novo. Mantém o estilo (sem extensão quando não tinha). Fica arquivado junto com a change; não entra no app. Descartado: codemod com `ts-morph` (dependência nova) e reescrita à mão (122 + 245 arquivos).

### D10. Lixo
- Remover `backend/contratos/esquema_entrada_imagem.ts` ("exemplo de entrada do F2", só usado pelo próprio caso em `contratos.test.ts`) e esse caso: 1787 → 1786 testes.
- Remover `@swc/core` do `package.json` e da `allowScripts`: é peer opcional do electron-vite e o projeto não usa `swcPlugin`.
- `ferramentas/voz_local_poc/` (POC com `poc.py`, candidatas e `saida/`) e `ferramentas/kokoro/` (pesos do Kokoro, que saiu em vozes-padrao) não estão no git nem são citadas pelo código: apagar só depois de o usuário confirmar, porque não têm volta.
- Não é lixo: os outros 121 arquivos do backend têm quem os importe; `express`, `zod`, `unpdf`, `concurrently`, `tsx`, `@types/express` estão em uso.

### D11. Teste de estrutura primeiro
`testes/estrutura/estrutura_codigo.test.ts` cobre o spec `estrutura-codigo`. Ele nasce vermelho (tarefa 1.2) e só fica verde no fim do grupo 3. Exceção combinada à regra "nunca concluir com teste falhando": nas tarefas de mover, o critério é a suíte `node` com `--exclude "testes/estrutura/**"` verde e com a mesma contagem do início.

### D12. Coordenação com a change `frontend-react`
Ela remove Vue/Vuetify e mexe nas dependências do frontend, na seção `renderer` do `electron.vite.config.ts`, no `vitest.config.ts`, no `typecheck` e na `description` do `package.json`; esta change não toca nisso. Pontos de contato: o import de `token_dev.cjs` no topo do `electron.vite.config.ts` e o `package.json` (quem entrar por último resolve o conflito). Os 3 testes de `testes/frontend/` podem ser apagados pela tarefa 7.4 dela (`classes_vuetify` some com o Vuetify). A change `resumo-fiel-documento` só tem a verificação final pendente: arquivar antes ou ler os caminhos novos pelas tabelas abaixo.

## Risks / Trade-offs

- [Import reescrito errado num caminho pouco usado] → typecheck e suíte a cada pasta; `git grep` final por `modulos/`, `rotas/`, `contratos/`, `app/main`, `scripts/`, `build/installer`.
- [`vi.mock` com caminho velho deixa de interceptar sem erro de compilação] → o script reescreve os literais de `vi.mock`; a contagem e o resultado da suíte iguais ao início denunciam mock perdido.
- [Comentários com caminhos velhos] (`compartilhado/contratos/*.ts`, `frontend/src/api.ts`, `frontend/src/ponte_gangoy.d.ts`, `ferramentas/tts/voxcpm_motor.py`, `README.md`) → tarefa própria de varredura.
- [Instalador gerado com caminho errado] → teste `instalador_config` lê o yml e o `.nsh`; `npm run dist` opcional na verificação final.
- [Histórico do git] → `git mv` arquivo a arquivo preserva o `git log --follow`.

## Migration Plan

Sem migração de dados. Um commit por grupo de tarefas; rollback é `git revert`. Antes de começar, a árvore de trabalho deve estar limpa (há mudanças da `frontend-react` não commitadas).

## Tabela: backend (origem relativa a `backend/` → destino em `backend/<pasta>/`)

| Pasta (nº) | Origem → destino |
|---|---|
| `nucleo/` (13) | `servidor.ts` → `servidor.ts` · `banco.ts` → `banco.ts` · `config.ts` → `config.ts` · `caminhos.ts` → `caminhos.ts` · `seguranca.ts` → `seguranca.ts` · `modulos/erros.ts` → `erros.ts` · `modulos/relogio.ts` → `relogio.ts` · `modulos/barramento_eventos.ts` → `barramento_eventos.ts` · `modulos/gravacao_atomica.ts` → `gravacao_atomica.ts` · `modulos/permissoes.ts` → `permissoes.ts` · `modulos/executar_ffmpeg.ts` → `executar_ffmpeg.ts` · `contratos/validar.ts` → `validar.ts` · `rotas/evento.ts` → `rotas_evento.ts` |
| `fila/` (7) | `modulos/fila_jobs.ts` → `fila_jobs.ts` · `modulos/executor_jobs.ts` → `executor_jobs.ts` · `modulos/ciclo_job.ts` → `ciclo_job.ts` · `modulos/agendador_gpu.ts` → `agendador_gpu.ts` · `modulos/manipuladores_jobs.ts` → `manipuladores_jobs.ts` · `contratos/esquema_saida_job.ts` → `esquema_saida_job.ts` · `rotas/jobs.ts` → `rotas_jobs.ts` |
| `sistema/` (9) | `modulos/boot_workspace.ts` → `boot_workspace.ts` · `modulos/ponteiro_workspace.ts` → `ponteiro_workspace.ts` · `modulos/trocar_workspace.ts` → `trocar_workspace.ts` · `modulos/workspace.ts` → `workspace.ts` · `modulos/perfil_recursos.ts` → `perfil_recursos.ts` · `modulos/matriz_sugestoes.ts` → `matriz_sugestoes.ts` · `modulos/temas.ts` → `temas.ts` · `rotas/workspace.ts` → `rotas_workspace.ts` · `rotas/recursos.ts` → `rotas_recursos.ts` |
| `ferramentas/` (5) | `modulos/ferramentas.ts` → `ferramentas.ts` · `modulos/instalar_ferramentas.ts` → `instalar_ferramentas.ts` · `modulos/instalar_download.ts` → `instalar_download.ts` · `modulos/instalar_voz_local.ts` → `instalar_voz_local.ts` · `modulos/versoes_ferramentas.ts` → `versoes_ferramentas.ts` |
| `provedores/` (3) | `modulos/provedores.ts` → `provedores.ts` · `modulos/segredos.ts` → `segredos.ts` · `rotas/provedores.ts` → `rotas_provedores.ts` |
| `ollama/` (2) | `modulos/servico_ollama.ts` → `servico_ollama.ts` · `rotas/ollama.ts` → `rotas_ollama.ts` |
| `comfyui/` (4) | `modulos/servico_comfyui.ts` → `servico_comfyui.ts` · `modulos/processo_comfyui.ts` → `processo_comfyui.ts` · `modulos/workflow_comfyui.ts` → `workflow_comfyui.ts` · `modulos/workflow_movimento.ts` → `workflow_movimento.ts` |
| `modelos/` (5) | `modulos/catalogo_modelos.ts` → `catalogo_modelos.ts` · `modulos/pacotes_movimento.ts` → `pacotes_movimento.ts` · `modulos/visuais.ts` → `visuais.ts` · `rotas/modelos.ts` → `rotas_modelos.ts` · `rotas/movimento.ts` → `rotas_movimento.ts` |
| `canais/` (3) | `modulos/canais.ts` → `canais.ts` · `contratos/esquema_canal.ts` → `esquema_canal.ts` · `rotas/canais.ts` → `rotas_canais.ts` |
| `referencias/` (7) | `modulos/referencias.ts` → `referencias.ts` · `modulos/job_estudar_video.ts` → `job_estudar_video.ts` · `modulos/job_resumir_canal.ts` → `job_resumir_canal.ts` · `modulos/analise_midia.ts` → `analise_midia.ts` · `modulos/descrever_quadros.ts` → `descrever_quadros.ts` · `modulos/youtube_download.ts` → `youtube_download.ts` · `rotas/referencias.ts` → `rotas_referencias.ts` |
| `projetos/` (4) | `modulos/projetos.ts` → `projetos.ts` · `modulos/servico_estado_projeto.ts` → `servico_estado_projeto.ts` · `contratos/esquema_projeto.ts` → `esquema_projeto.ts` · `rotas/projetos.ts` → `rotas_projetos.ts` |
| `roteiro/` (11) | `modulos/enredo.ts` → `enredo.ts` · `modulos/job_enredo.ts` → `job_enredo.ts` · `modulos/memoria_episodio.ts` → `memoria_episodio.ts` · `modulos/replanejar_plano.ts` → `replanejar_plano.ts` · `modulos/reescrever_cena.ts` → `reescrever_cena.ts` · `contratos/esquema_enredo.ts` → `esquema_enredo.ts` · `contratos/esquema_cena.ts` → `esquema_cena.ts` · `contratos/esquema_cena_edicao.ts` → `esquema_cena_edicao.ts` · `contratos/esquema_plano_edicao.ts` → `esquema_plano_edicao.ts` · `rotas/cenas.ts` → `rotas_cenas.ts` · `rotas/episodios.ts` → `rotas_episodios.ts` |
| `documento/` (8) | `modulos/documento.ts` → `documento.ts` · `modulos/fatos_documento.ts` → `fatos_documento.ts` · `modulos/extracao_fatos.ts` → `extracao_fatos.ts` · `modulos/plano_fatos.ts` → `plano_fatos.ts` · `modulos/conferencia_invertida.ts` → `conferencia_invertida.ts` · `modulos/job_extrair_fatos.ts` → `job_extrair_fatos.ts` · `rotas/documento.ts` → `rotas_documento.ts` · `rotas/fatos.ts` → `rotas_fatos.ts` |
| `traducao/` (4) | `modulos/ingles.ts` → `ingles.ts` · `modulos/pares_traducao.ts` → `pares_traducao.ts` · `modulos/traduzir_campo.ts` → `traduzir_campo.ts` · `modulos/traduzir_prompts.ts` → `traduzir_prompts.ts` |
| `personagens/` (3) | `modulos/personagens.ts` → `personagens.ts` · `contratos/esquema_personagem.ts` → `esquema_personagem.ts` · `rotas/personagens.ts` → `rotas_personagens.ts` |
| `voz/` (15) | `modulos/voz.ts` → `voz.ts` · `modulos/vozes_locais.ts` → `vozes_locais.ts` · `modulos/servico_tts.ts` → `servico_tts.ts` · `modulos/motor_voxcpm.ts` → `motor_voxcpm.ts` · `modulos/provedor_voxcpm.ts` → `provedor_voxcpm.ts` · `modulos/provedores_voz.ts` → `provedores_voz.ts` · `modulos/job_sintetizar_voz.ts` → `job_sintetizar_voz.ts` · `modulos/comparar_pronuncia.ts` → `comparar_pronuncia.ts` · `modulos/pendencias_voz.ts` → `pendencias_voz.ts` · `modulos/migrar_vozes_antigas.ts` → `migrar_vozes_antigas.ts` · `modulos/ajustar_vozes_exclusivas.ts` → `ajustar_vozes_exclusivas.ts` · `modulos/transcritor.ts` → `transcritor.ts` · `modulos/fala.ts` → `fala.ts` · `rotas/voz.ts` → `rotas_voz.ts` · `rotas/vozes_locais.ts` → `rotas_vozes_locais.ts` |
| `midia/` (13) | `modulos/assinatura_cena.ts` → `assinatura_cena.ts` · `modulos/duracao_clipe.ts` → `duracao_clipe.ts` · `modulos/prompt_cena.ts` → `prompt_cena.ts` · `modulos/plano_midia_cena.ts` → `plano_midia_cena.ts` · `modulos/enfileirar_midia.ts` → `enfileirar_midia.ts` · `modulos/enfileirar_video.ts` → `enfileirar_video.ts` · `modulos/job_render_imagem.ts` → `job_render_imagem.ts` · `modulos/job_video_ken_burns.ts` → `job_video_ken_burns.ts` · `modulos/job_movimento.ts` → `job_movimento.ts` · `modulos/ken_burns.ts` → `ken_burns.ts` · `modulos/conversao_movimento.ts` → `conversao_movimento.ts` · `rotas/render.ts` → `rotas_render.ts` · `rotas/midia.ts` → `rotas_midia.ts` |
| `montagem/` (4) | `modulos/montagem.ts` → `montagem.ts` · `modulos/legenda.ts` → `legenda.ts` · `modulos/job_exportar.ts` → `job_exportar.ts` · `rotas/exportar.ts` → `rotas_exportar.ts` |

Saem do `backend/`: `entrada_electron.ts` → `electron/api/entrada_api.ts` (D5); `contratos/esquema_entrada_imagem.ts` é apagado (D10). Total: 120 + 1 + 1 = 122.

## Tabela: Electron e configuração

| Origem | Destino |
|---|---|
| `app/main/index.ts` | `electron/main/index.ts` |
| `app/main/abrir_pasta.ts` | `electron/main/abrir_pasta.ts` |
| `app/main/ambiente_api.ts` | `electron/main/ambiente_api.ts` |
| `app/main/processo_api.ts` | `electron/main/processo_api.ts` |
| `app/main/protocolo_app.ts` | `electron/main/protocolo_app.ts` |
| `app/main/sessao.ts` | `electron/main/sessao.ts` |
| `app/preload/index.ts` | `electron/preload/index.ts` |
| `backend/entrada_electron.ts` | `electron/api/entrada_api.ts` |
| `scripts/dev.cjs` | `electron/scripts/dev.cjs` |
| `scripts/electron-clean.cjs` | `electron/scripts/electron-clean.cjs` |
| `scripts/reinicio_api.cjs` | `electron/scripts/reinicio_api.cjs` |
| `scripts/token_dev.cjs` | `electron/scripts/token_dev.cjs` |
| `scripts/token_dev.d.cts` | `electron/scripts/token_dev.d.cts` |
| `build/installer.nsh` | `electron/instalador/installer.nsh` |

## Tabela: testes (origem relativa a `testes/backend/`, nome do arquivo mantido salvo indicação)

| Destino (nº) | Origem |
|---|---|
| `testes/backend/nucleo/` (40) | todos os 23 de `banco/`, `contratos/config_literais`, `contratos/contratos_resposta`, `contratos/erros`, `fila/barramento_eventos`, `fila/evento_heartbeat`, `fila/evento_sse`, `midia/executar_ffmpeg`, `sistema/caminhos`, `sistema/config`, `sistema/deps_servidor`, `sistema/permissoes`, `sistema/permissoes_rotas`, `sistema/seguranca`, `sistema/seguranca_servidor`, `sistema/servidor`, `sistema/servidor_porta`, `sistema/servidor_shutdown` |
| `testes/backend/fila/` (11) | `contratos/contratos`, `fila/agendador`, `fila/agendador_gpu_comfyui`, `fila/ciclo_job`, `fila/executor_boot`, `fila/executor_cancelamento`, `fila/executor_jobs`, `fila/limpeza_jobs`, `fila/rotas_jobs`, `fila/rotas_jobs_historico`, `sistema/escolher_gpu` |
| `testes/backend/sistema/` (13) | `sistema/boot_unificar`, `sistema/boot_workspace`, `sistema/gpu_comfyui_config`, `sistema/gpu_voz_config`, `sistema/matriz_sugestoes`, `sistema/perfil_recursos`, `sistema/ponteiro_workspace`, `sistema/recursos`, `sistema/rotas_resolucao_ltx`, `sistema/rotas_workspace_troca`, `sistema/trocar_workspace`, `sistema/workspace`, `sistema/workspace_primeiro_uso` |
| `testes/backend/ferramentas/` (10) | `sistema/binario_tar`, `sistema/build_torch`, `sistema/reparo_pip_requisitos`, `sistema/instalar_ferramentas`, `sistema/ferramentas`, `sistema/ferramentas_atualizar`, `sistema/instalar_download`, `sistema/versoes_ferramentas`, `voz/ferramentas_voz_local`, `voz/instalar_voz_local` |
| `testes/backend/provedores/` (3) | `sistema/provedores`, `sistema/rotas_provedores`, `sistema/segredos` |
| `testes/backend/ollama/` (2) | `sistema/rotas_ollama`, `sistema/servico_ollama` |
| `testes/backend/comfyui/` (8) | `midia/servico_comfyui`, `midia/servico_comfyui_aguardar`, `midia/servico_comfyui_movimento`, `midia/workflow_comfyui`, `midia/workflow_movimento`, `sistema/auto_ligar_comfyui`, `sistema/processo_comfyui`, `sistema/servidor_auto_comfyui` |
| `testes/backend/modelos/` (8) | `midia/catalogo_tipos`, `midia/pacotes_movimento`, `midia/projeto_visual`, `midia/rotas_movimento`, `midia/visuais`, `sistema/catalogo_modelos`, `sistema/catalogo_modelos_instalar`, `sistema/rotas_modelos` |
| `testes/backend/canais/` (3) | `projetos/canais`, `projetos/rotas_canais`, `projetos/rotas_canais_logo` |
| `testes/backend/referencias/` (7) | `midia/analise_midia`, `midia/descrever_quadros`, `projetos/job_estudar_video`, `projetos/job_resumir_canal`, `projetos/referencias`, `projetos/rotas_referencias`, `projetos/youtube_download` |
| `testes/backend/projetos/` (14) | `contratos/contrato_pipeline`, `midia/estado_midia_cena_nova`, `projetos/estado_desatualizado`, `projetos/projetos`, `projetos/projetos_alias`, `projetos/projetos_canal`, `projetos/projetos_checkpoint`, `projetos/projetos_documento`, `projetos/projetos_episodio`, `projetos/projetos_movimento`, `projetos/projetos_voz`, `projetos/rotas_excluir_projeto`, `projetos/rotas_projetos_pipeline`, `projetos/servico_estado_projeto` |
| `testes/backend/roteiro/` (40) | `contratos/contratos_enredo_cast`, `contratos/contratos_enredo_fases`, `contratos/contratos_f1`, `contratos/contratos_f3`, `enredo/enredo`, `enredo/enredo_bilingue`, `enredo/enredo_bloco_contexto`, `enredo/enredo_bloco_objetos`, `enredo/enredo_cadeia`, `enredo/enredo_cast`, `enredo/enredo_documento`, `enredo/enredo_elenco`, `enredo/enredo_episodio`, `enredo/enredo_estrutura`, `enredo/enredo_f3`, `enredo/enredo_faixa_duracao`, `enredo/enredo_faixa_etaria`, `enredo/enredo_leitura_lotes`, `enredo/enredo_memoria`, `enredo/enredo_narracao`, `enredo/enredo_normalizacao`, `enredo/enredo_plano`, `enredo/enredo_plano_objetos`, `enredo/enredo_prompt`, `enredo/enredo_resumo_fase2`, `enredo/enredo_resumo_fiel`, `enredo/job_enredo`, `enredo/memoria_episodio`, `enredo/replanejar_plano`, `enredo/rotas_enredo_job`, `enredo/rotas_plano_aprovar`, `enredo/rotas_plano_editar`, `enredo/teto_bloco`, `midia/reescrever_cena`, `midia/rotas_cena_editar`, `midia/rotas_cena_midia`, `midia/rotas_previa_episodio`, `projetos/rotas_episodio_concluir`, `projetos/rotas_episodio_midia`, `projetos/rotas_episodios` |
| `testes/backend/documento/` (8) | `enredo/conferencia_invertida`, `enredo/documento`, `enredo/extracao_fatos`, `enredo/fatos_documento`, `enredo/job_extrair_fatos`, `enredo/rotas_documento`, `enredo/rotas_documento_analisar`, `enredo/rotas_fatos` |
| `testes/backend/traducao/` (4) | `enredo/ingles`, `enredo/pares_traducao`, `enredo/traduzir_campo`, `enredo/traduzir_prompts` |
| `testes/backend/personagens/` (5) | `projetos/fichas_tipo`, `projetos/personagem_faixa`, `projetos/personagens`, `projetos/personagens_cast`, `projetos/personagens_editar` |
| `testes/backend/voz/` (27) | `projetos/transcritor`, `voz/ajustar_vozes_exclusivas`, `voz/comparar_pronuncia`, `voz/fala`, `voz/job_sintetizar_voz`, `voz/job_sintetizar_voz_pronuncia`, `voz/migrar_vozes_antigas`, `voz/motor_voxcpm`, `voz/rotas_voz`, `voz/rotas_voz_catalogo`, `voz/rotas_voz_cenas`, `voz/rotas_voz_previa`, `voz/rotas_voz_previa_texto`, `voz/rotas_vozes_locais`, `voz/rotas_vozes_padrao`, `voz/rotas_vozes_uso`, `voz/servico_tts`, `voz/voz_assinatura_provedor`, `voz/voz_catalogo_provedores`, `voz/voz_migracoes`, `voz/voz_provedor_id`, `voz/voz_resolver`, `voz/voz_round_robin`, `voz/voz_voxcpm_sintese`, `voz/vozes_locais`, `voz/vozes_padrao`, `voz/vozes_padrao_lista` |
| `testes/backend/midia/` (20) | `midia/assinatura_cena`, `midia/conversao_movimento`, `midia/duracao_clipe`, `midia/enfileirar_movimento`, `midia/job_movimento`, `midia/job_movimento_vram`, `midia/job_render_imagem`, `midia/job_render_imagem_com_video`, `midia/job_video_ken_burns`, `midia/ken_burns`, `midia/prompt_cena`, `midia/prompt_cena_presentes`, `midia/render_duracao_cena`, `midia/render_prompt_integrado`, `midia/render_sem_ingles`, `midia/rota_midia`, `midia/rotas_movimento_video`, `midia/rotas_video`, `midia/servidor_f2`, `midia/video_ken_burns_real` |
| `testes/backend/montagem/` (9) | `midia/export_ffmpeg_real`, `midia/job_exportar`, `midia/job_exportar_episodio`, `midia/job_exportar_legenda`, `midia/legenda`, `midia/montagem`, `midia/rotas_exportar`, `midia/rotas_exportar_episodio`, `midia/rotas_montagem` |
| `testes/e2e/` (2) | `e2e/e2e_f1`, `e2e/e2e_smoke` |
| `testes/electron/` (8) | `sistema/abrir_pasta`, `sistema/ambiente_api`, `sistema/processo_api`, `sistema/protocolo_app`, `sistema/sessao`, `sistema/token_dev`, `sistema/instalador_config`, `sistema/entrada_electron` → `entrada_api.test.ts` |
| `testes/frontend/` (3) | `contratos/classes_vuetify`, `contratos/cliente_api`, `contratos/frontend_sem_fetch_cru` |

Total: 245 arquivos (232 em `testes/backend/`, 2 em `testes/e2e/`, 8 em `testes/electron/`, 3 em `testes/frontend/`), mais o novo `testes/estrutura/estrutura_codigo.test.ts`.

## Contagens da verificação final (2026-12-09)

Suíte `node`: 245 arquivos e 1788 testes (1780 do que existia + 8 do teste de estrutura). Linha de base: 245 arquivos e 1787 testes; a diferença vem de -1 (caso `entrada_imagem_valida_e_invalida`, 2.14), -6 (`classes_vuetify`, apagado pela change `frontend-react`) e +8 (estrutura). `npm run typecheck` e `npm run build` passam.
