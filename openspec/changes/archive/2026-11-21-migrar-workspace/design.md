# Design

## Context

Como o banco e o workspace são resolvidos hoje:
- **Pastas do app:** `config.ts` define `raiz_app` (vem de `GANGOY_RAIZ_APP` ou do cwd),
  `dir_ferramentas` e `workspace_padrao` (vem de `GANGOY_WORKSPACE_PADRAO`, ou é
  `raiz_app/GangoyVideosWorkspace`; no app empacotado, `Documentos\GangoyVideosWorkspace`).
- **Banco no boot:** `iniciar_servidor` abre `caminho_banco_padrao()`, que é
  `workspace_padrao/gangoy.sqlite` (`servidor.ts:657`).
- **Projetos:** as rotas pegam o workspace com `resolver_workspace`, que lê `workspace_caminho`
  da tabela `config` (`servidor.ts:478`).
- **Jobs:** guardam `workspace` absoluto nos parâmetros (`manipuladores_jobs.ts:55-60`).
- **Processo da API:** sobe por `utilityProcess` (`app/main/processo_api.ts:36`). Em dev, o
  `scripts/dev.cjs` sobe a API por fora.
- **Instalador:** na atualização, apaga tudo em `$INSTDIR` menos `ferramentas` (`build/installer.nsh:12-31`).

## Goals / Non-Goals

**Goals:** banco e projetos sempre juntos; mover e abrir workspaces sem perder dados; nada
fora da instalação e do workspace.

**Non-Goals:** ver "Fora do escopo" no proposal.

## Decisions

**D1. Ponteiro em `<raiz_app>/dados/workspace.json`.**
- O `Config` ganha `dir_dados` (vem de `GANGOY_DIR_DADOS`, ou é `raiz_app/dados`).
- O arquivo tem o formato `{ "caminho": "<abs>", "apagar_origem"?: "<abs>" }` e é gravado de
  forma atômica (arquivo temporário seguido de rename).
- O `installer.nsh` preserva `dados` junto com `ferramentas` na atualização. Na desinstalação, a
  pasta é apagada.

Alternativas descartadas:
- `%APPDATA%`: viola a regra do produto.
- Gravar em `ferramentas\`: mistura configuração com ferramentas.
- Tabela `config`: é circular, porque o caminho ficaria no próprio banco que ele precisa achar.

**D2. Boot.** `resolver_banco_boot(config)` decide qual banco abrir:
- com ponteiro válido (a pasta existe), abre `<caminho>/gangoy.sqlite` e grava
  `workspace_caminho = caminho` nesse banco, para manter as rotas atuais;
- sem ponteiro, abre o banco padrão, como hoje (é o primeiro uso).

Se houver `apagar_origem`, o app apaga essa pasta depois que o banco novo abriu e passou no
`integrity_check`, e então limpa o campo do ponteiro. Na mesma operação em que lê o ponteiro,
o boot também faz a unificação da D3.

**D3. Unificação do legado (primeiro boot com a versão nova).**
- **Quando roda:** não há ponteiro e o banco padrão tem `workspace_caminho = X`, com X diferente
  do workspace padrão e existente.
- **O que faz:**
  1. Faz `VACUUM INTO` do banco padrão em `<padrão>/backups/gangoy-antes-unificar-<data>.sqlite`.
  2. Se existe `X/gangoy.sqlite` (o órfão), renomeia para `gangoy.sqlite.orfao-<data>.bak`.
  3. Faz `VACUUM INTO X/gangoy.sqlite` (cópia consistente, sem `-wal`/`-shm` soltos).
  4. Grava o ponteiro para X e abre X.
- **Banco padrão:** fica intacto, só deixa de ser usado. Ele serve de recuperação.

**D4. Primeiro uso.**
- Sem ponteiro, `PUT /api/workspace { caminho }` cria a estrutura e copia o banco padrão para
  o destino com `VACUUM INTO` (ele só tem `config`).
- Em seguida grava o ponteiro, responde `200 { reiniciando: true }` e a API se reinicia (D7).
- Se o destino já tem `gangoy.sqlite`, o pedido é recusado (409). Para esse caso existe o
  "Abrir existente".

**D5. Mover workspace (`POST /api/workspace/mover { caminho }`).**
- **Recusas:**
  - destino inexistente-ou-vazio é exigido; destino com arquivos → 409;
  - com algum job pendente ou executando → 409, com a sugestão de esperar ou cancelar.
- **Cópia:**
  1. `VACUUM INTO <destino>/gangoy.sqlite`;
  2. `cpSync` de `projetos/` com `recursive`;
  3. cria `logs/` vazia.
- **Conferência no destino:** `integrity_check` do banco, número de projetos igual ao da origem,
  e número de arquivos e bytes de `projetos/` iguais aos da origem.
- **Ajustes no banco novo:** em `jobs.parametros`, troca o caminho antigo pelo novo, nos dois
  formatos de barra; e atualiza `workspace_caminho`.
- **Troca:** grava o ponteiro com `apagar_origem = <origem>` e reinicia.
- **Falha:** a cópia no destino é apagada e o ponteiro não muda.

O banco aberto trava os arquivos no Windows, por isso a origem só é apagada no boot seguinte
(D2).

Alternativas descartadas:
- *`renameSync`:* dá `EXDEV` entre drives.
- *Apagar a origem na hora:* o arquivo ainda está aberto.

**D6. Abrir workspace existente (`POST /api/workspace/abrir { caminho }`).**
- O destino precisa ter `gangoy.sqlite` com a tabela `projetos` e passar no `integrity_check`;
  senão, 422.
- O app grava o ponteiro e reinicia. As migrations rodam na abertura, e um banco antigo é
  atualizado.
- Não copia nem apaga nada. O workspace atual fica onde está.

**D7. Reinício da API pelo código de saída 75.**
- Depois de responder, a API encerra com `process.exit(75)`.
- O main do Electron (`processo_api.ts`) e o `scripts/dev.cjs` sobem a API de novo quando o
  processo sai com 75. Outros códigos seguem o comportamento de hoje.
- O frontend espera `GET /api/status` responder e recarrega a página.

Alternativa descartada: *reabrir o banco dentro do mesmo processo.* O executor, os jobs e as
rotas guardam o banco, e trocá-lo em memória é frágil.

## Risks / Trade-offs

- **Workspace grande:** a cópia de `projetos\` pode demorar minutos. Nesta versão não há barra
  de progresso; a tela mostra "Movendo…" e o pedido HTTP espera, sem limite de tempo.
- **Unificação automática:** mexe nos dados reais. O backup e o banco padrão intacto permitem
  voltar atrás.
- **Ponteiro apontando para pasta que sumiu** (por exemplo, um disco removido): o boot cai no
  primeiro uso, e a tela avisa que o workspace anterior não foi encontrado.
