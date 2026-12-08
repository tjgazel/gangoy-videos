# Tasks

> Uma tarefa por vez, teste primeiro. Os testes nunca tocam o workspace real nem
> `D:\GangoyVideosWorkspace`: usam pastas temporárias. "Modelo" é o subagente sugerido.

## 1. Ponteiro e instalador

- [x] 1.1 `dir_dados` no Config e o módulo do ponteiro
  - Modelo: sonnet
  - Cobre: config-central, Pasta de dados do app; shell-workspace, Ponteiro do workspace na instalação (leitura e gravação)
  - Ler antes: `backend/config.ts`, `testes/config.test.ts`, design D1
  - Arquivos: `backend/config.ts`, `backend/modulos/ponteiro_workspace.ts` (novo), `testes/config.test.ts`, `testes/ponteiro_workspace.test.ts` (novo)
  - Contexto: `ler_ponteiro(dir_dados)` devolve `{ caminho, apagar_origem? } | null`; JSON inválido ou ausente devolve `null`. `gravar_ponteiro(dir_dados, dados)` cria a pasta e grava num `.tmp` antes do `rename`.
  - Teste primeiro: ida e volta; arquivo ausente ou inválido dá `null`; padrão de `dir_dados` e a variável de ambiente.
  - Feito quando: os testes novos e `testes/config*.test.ts` verdes

- [x] 1.2 Instalador preserva `dados\`
  - Modelo: haiku
  - Cobre: instalador-windows, Pasta dados preservada na atualização
  - Ler antes: `build/installer.nsh`, `testes/instalador_config.test.ts`
  - Arquivos: `build/installer.nsh`, `testes/instalador_config.test.ts`
  - Teste primeiro: o cenário "Script do instalador".
  - Feito quando: o teste verde

## 2. Boot pelo ponteiro

- [x] 2.1 Banco resolvido pelo ponteiro e origem apagada no boot
  - Modelo: sonnet
  - Cobre: shell-workspace, Ponteiro do workspace na instalação; Origem apagada no boot seguinte
  - Ler antes: `backend/servidor.ts:640-700` (`iniciar_servidor`), `backend/caminhos.ts`, `backend/banco.ts` (`abrir_banco`), design D2
  - Arquivos: `backend/modulos/boot_workspace.ts` (novo), `backend/servidor.ts`, `testes/boot_workspace.test.ts` (novo)
  - Contexto: `resolver_banco_boot(config)` devolve `{ caminho_banco, workspace | null }`. O `iniciar_servidor` usa esse resultado quando `opcoes.caminho_banco` não vem, e depois de abrir o banco roda `concluir_boot(banco, config)`, que grava `workspace_caminho` e cuida do `apagar_origem`. Os testes passam `dir_dados` e `workspace_padrao` temporários pelo Config.
  - Teste primeiro: "Boot pelo ponteiro", "Ponteiro para pasta inexistente" e "Origem apagada depois de abrir o destino".
  - Feito quando: os testes novos e `testes/workspace*.test.ts` verdes

- [x] 2.2 Unificação do legado
  - Modelo: opus
  - Cobre: shell-workspace, Unificação do banco legado
  - Ler antes: o que a 2.1 deixou em `boot_workspace.ts`, design D3
  - Arquivos: `backend/modulos/boot_workspace.ts`, `testes/boot_unificar.test.ts` (novo)
  - Contexto: roda dentro de `resolver_banco_boot` quando não há ponteiro. Abre o banco padrão só para ler `workspace_caminho` e fazer o backup e o `VACUUM INTO`, e o fecha antes de devolver o caminho.
  - Teste primeiro: "Dados divididos unificados", mais o caso de `workspace_caminho` igual ao padrão (não faz nada).
  - Feito quando: o teste novo verde

## 3. Troca de workspace na API

- [x] 3.1 Primeiro uso leva o banco ao workspace
  - Modelo: sonnet
  - Cobre: shell-workspace, Banco levado ao workspace no primeiro uso
  - Ler antes: `backend/modulos/workspace.ts`, `backend/servidor.ts:220-250`, `testes/workspace.test.ts`
  - Arquivos: `backend/modulos/workspace.ts`, `backend/servidor.ts`, `testes/workspace.test.ts`, `testes/workspace_primeiro_uso.test.ts` (novo)
  - Contexto: o pedido de reinício é uma dependência injetável `reiniciar()`, que nos testes é um espião. A real faz `setImmediate(() => process.exit(75))` depois do `res.json`.
  - Teste primeiro: "Primeiro uso grava o ponteiro" e a recusa 409 com destino que já tem banco.
  - Feito quando: os testes verdes

- [x] 3.2 `mover_workspace` e `abrir_workspace`
  - Modelo: opus
  - Cobre: shell-workspace, Mover workspace; Recusas ao trocar o workspace (destino ocupado); Abrir workspace existente
  - Ler antes: design D5 e D6
  - Arquivos: `backend/modulos/trocar_workspace.ts` (novo), `testes/trocar_workspace.test.ts` (novo)
  - Contexto: são funções puras sobre o banco e as pastas, sem HTTP. Devolvem o ponteiro novo ou lançam `ErroOperacional`. A conferência compara a contagem e o tamanho dos arquivos em `projetos/`.
  - Teste primeiro: "Mover sem perda" (até o ponteiro), "Falha na conferência" (com o conferidor injetado falhando), destino ocupado, "Abrir workspace de outra máquina" e o 422 de pasta sem banco.
  - Feito quando: o teste novo verde

- [x] 3.3 Rotas `mover` e `abrir`
  - Modelo: sonnet
  - Cobre: shell-workspace, Recusas ao trocar o workspace (jobs ativos); Mover workspace; Abrir workspace existente
  - Ler antes: `backend/modulos/trocar_workspace.ts`, `backend/rotas/episodios.ts` (padrão de rota)
  - Arquivos: `backend/rotas/workspace.ts` (novo), `backend/servidor.ts`, `testes/rotas_workspace_troca.test.ts` (novo)
  - Contexto: com job pendente ou executando, responde 409. No sucesso, responde `200 { reiniciando: true, caminho }` e chama `reiniciar()`.
  - Teste primeiro: os cenários via HTTP, com `reiniciar` espiado.
  - Feito quando: o teste novo e `testes/seguranca*.test.ts` verdes

## 4. Reinício

- [x] 4.1 Supervisores reiniciam a API com o código 75
  - Modelo: sonnet
  - Cobre: shell-workspace, Reinício da API depois da troca
  - Ler antes: `app/main/processo_api.ts`, `testes/processo_api.test.ts`, `scripts/dev.cjs`
  - Arquivos: `app/main/processo_api.ts`, `scripts/dev.cjs`, `testes/processo_api.test.ts`
  - Contexto: no `processo_api`, o evento `exit` com 75 chama o fork de novo (o mesmo env e o mesmo token). No `dev.cjs`, o filho `[api]` que sai com 75 é subido de novo.
  - Teste primeiro: "Supervisor reinicia com 75", com o fork fake.
  - Feito quando: o teste verde

## 5. Tela

- [x] 5.1 Seção Workspace na tela Sistema
  - Modelo: sonnet
  - Cobre: shell-workspace, Seção Workspace na tela Sistema
  - Ler antes: `frontend/src/telas/sistema.vue`, `frontend/src/telas/primeiro_uso.vue` (IPC `workspace:escolher-pasta`), `frontend/src/api.ts` (funções de workspace)
  - Arquivos: `frontend/src/componentes/sistema/secao_workspace.vue` (novo), `frontend/src/telas/sistema.vue`, `frontend/src/api.ts`, `testes/ui/secao_workspace.test.ts` (novo), `testes/ui/sistema.test.ts`
  - Contexto: `mover_workspace(caminho)` e `abrir_workspace(caminho)` no `api.ts`. Depois de `reiniciando`, a tela consulta `obter_status` até a API voltar e faz `location.reload()`. Sem IPC (navegador puro), mostra um campo de texto para o caminho. O primeiro uso também passa a esperar o reinício.
  - Teste primeiro: "Botões e erro" e o fluxo de sucesso, com a API mockada.
  - Feito quando: os testes novos e `testes/ui/sistema*.test.ts` verdes

## 6. Verificação

- [x] 6.1 Suíte, typecheck e specs
  - Modelo: haiku
  - Feito quando: `npm test` e `npm run typecheck` verdes e `openspec validate migrar-workspace --strict` válido

- [x] 6.2 [MANUAL] Verificação no app com os dados reais
  - Cobre: os cenários de verificação na tela
  - Roteiro:
    1. fazer o backup do banco real, como na change anterior;
    2. `npm run dev`: a unificação leva o banco para `D:\GangoyVideosWorkspace`, e os projetos continuam na lista;
    3. em Sistema, mover o workspace para `D:\GangoyTeste\GangoyVideosWorkspace`: a API reinicia, os projetos, imagens e vídeos abrem e a pasta antiga some;
    4. mover de volta;
    5. copiar o workspace para outra pasta e usar "Abrir workspace existente";
    6. anotar aqui o tempo de cópia.
  - Resultado (2026-11-21, `npm run dev`, Chrome, dados reais: 4 projetos, 94 cenas, 157 MB e 194 arquivos em `projetos\`):
    1. **Backup:** `GangoyVideosWorkspace/backups/gangoy-antes-migrar-workspace.sqlite`.
    2. **Unificação no boot:** o log mostra "Banco legado unificado no workspace D:\GangoyVideosWorkspace". O banco foi copiado para lá, o órfão de 12 KB virou `gangoy.sqlite.orfao-<data>.bak` e o backup `gangoy-antes-unificar-<data>.sqlite` foi criado. O ponteiro `dados\workspace.json` foi gravado, e os 4 projetos aparecem na lista.
    3. **Mover para `D:\GangoyTeste\GangoyVideosWorkspace`:**
       - levou menos de 20 s, com a API reiniciando sozinha pelo código 75;
       - o destino tem os 157 MB e os 194 arquivos, e as imagens, os vídeos e os players abrem;
       - no boot seguinte, a origem foi apagada ("Workspace de origem apagado"), e com ela o `.bak` do órfão, que não tinha dados;
       - o aviso de "desatualizado" na Montagem do projeto em episódios vem das cenas 1 e 2 regeradas pelo app entre 00:21 e 00:23, não da cópia (o teste novo confirma que as datas são preservadas).
    4. **Mover de volta para `D:\GangoyVideosWorkspace`:** OK, a origem foi apagada e os 194 arquivos estão lá.
    5. **Abrir existente:** fiz uma cópia (`VACUUM INTO` mais `projetos\`) em `D:\GangoyTeste\copia` e a abri pela tela. O ponteiro foi para a cópia, os 4 projetos aparecem e o original ficou intacto. Depois abri o original de novo.
    6. **Pendente com o usuário:** a pasta de teste `D:\GangoyTeste` (158 MB). A remoção pelo agente foi bloqueada pela verificação de segurança.
