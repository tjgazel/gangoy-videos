# Tasks

> **Execução com modelo local.** O campo `Modelo` indica a dificuldade: `haiku` = simples,
> `sonnet` = média, `opus` = complexa. Com um único modelo local, execute na ordem, uma tarefa
> por vez. Tarefas marcadas **[MANUAL]** param o agente: ele avisa o usuário, mostra o roteiro
> e só segue quando o usuário confirmar o resultado. Nunca rode `ollama stop`.

## 1. Backend

- [x] 1.1 Criar a sonda de gravação e a classificação de falha
  - Modelo: sonnet
  - Cobre: permissoes-ferramentas — Sonda de gravação ("Ferramenta grava no workspace", "Ferramenta ausente")
  - Ler antes: design.md D1, D2, D4; backend/modulos/ferramentas.ts (grep `ffmpeg_binario\|caminho_python\|probes_reais`); backend/modulos/executar_ffmpeg.ts:1-40
  - Arquivos: backend/modulos/permissoes.ts (novo), testes/permissoes.test.ts (novo)
  - Teste primeiro: com executor falso que cria o arquivo → `ok` e arquivo apagado; binário null → `nao_aplicavel` sem chamar o executor; saída "Permission denied" ou código 4294967283 → classificada como permissão
  - Feito quando: `verificar_gravacao(deps, workspace)` devolve um resultado por ferramenta (`ffmpeg`, `python`); `npm test` verde

- [x] 1.2 Ajustar a integridade no Windows e repetir a sonda
  - Modelo: sonnet
  - Cobre: permissoes-ferramentas — Ajuste automático (os três cenários)
  - Ler antes: design.md D3; backend/modulos/permissoes.ts
  - Arquivos: backend/modulos/permissoes.ts, testes/permissoes.test.ts
  - Teste primeiro: 1ª sonda falha por permissão e 2ª passa → `icacls` chamado 1 vez com `["<raiz>\ferramentas", "/setintegritylevel", "(OI)(CI)M", "/T", "/C"]` e estado `ajustada`; continua falhando → `falhou` com o comando na sugestão; `plataforma = 'linux'` → nenhum icacls
  - Feito quando: testes verdes; o ajuste roda no máximo uma vez por chamada, mesmo com as duas ferramentas falhando

- [x] 1.3 Cache curto e ligação com workspace e ferramentas
  - Modelo: sonnet
  - Cobre: permissoes-ferramentas — Verificação nos pontos de configuração ("Troca de workspace"); design D5, D6
  - Ler antes: backend/servidor.ts (grep `/api/workspace\|/api/ferramentas`); backend/modulos/ferramentas.ts:31-60 e as funções `verificar_ferramenta`/`instalar_ferramenta`; backend/modulos/workspace.ts:30-45
  - Arquivos: backend/servidor.ts, backend/modulos/ferramentas.ts, backend/modulos/permissoes.ts, compartilhado/contratos/ferramentas.ts (novo, se ainda não houver contrato), testes/permissoes_rotas.test.ts (novo)
  - Teste primeiro: `PUT /api/workspace` devolve `permissoes`; `POST /api/ferramentas/ffmpeg/verificar` traz `gravacao`; `GET /api/ferramentas` duas vezes em menos de 60 s chama a sonda uma vez só; verificar e instalar ignoram o cache
  - Feito quando: `DepsServidor` aceita `deps_permissoes` injetável (testes nunca rodam icacls real); `npm test` e typecheck verdes

## 2. Frontend

- [x] 2.1 Mostrar "Gravação no workspace" nos cards e no primeiro uso
  - Modelo: sonnet
  - Cobre: permissoes-ferramentas — "Card da ferramenta"
  - Ler antes: frontend/src/componentes/sistema/painel_ferramentas.vue; frontend/src/telas/primeiro_uso.vue; frontend/src/api.ts (grep `StatusFerramenta\|definir_workspace`)
  - Arquivos: frontend/src/api.ts, frontend/src/componentes/sistema/painel_ferramentas.vue, frontend/src/telas/primeiro_uso.vue, testes/ui/painel_ferramentas_gravacao.test.ts (novo)
  - Teste primeiro: status com `gravacao: { estado: 'falhou', mensagem, sugestao }` mostra a linha com mensagem e sugestão (texto copiável em `.mono`); `ok` e `ajustada` mostram chip verde; primeiro uso mostra aviso se algum resultado for `falhou`
  - Feito quando: testes verdes e typecheck limpo

## 4. Contorno por pasta temporária

- [x] 4.1 Criar `com_saida_temporaria` e trocar o ajuste automático pela sonda de contorno
  - Modelo: sonnet
  - Cobre: permissoes-ferramentas — Contorno por pasta temporária (2 cenários); design D7, D8
  - Ler antes: design.md D7, D8; backend/modulos/permissoes.ts
  - Arquivos: backend/modulos/saida_temporaria.ts (novo), backend/modulos/permissoes.ts, testes/saida_temporaria.test.ts (novo), testes/permissoes.test.ts, frontend/src/rotulos.ts
  - Teste primeiro: saída movida e pasta apagada; erro e abort apagam a pasta sem criar o destino; a sonda devolve `contornada` quando a gravação direta falha por permissão e a da pasta de contorno passa; nenhum `icacls` sem elevação
  - Feito quando: testes verdes; `contornada` entra no contrato e no `STATUS_UI` (texto "Gravação via pasta temporária")

- [x] 4.2 Usar o contorno no vídeo Ken Burns e no export
  - Modelo: sonnet
  - Cobre: permissoes-ferramentas — Contorno por pasta temporária
  - Ler antes: backend/modulos/job_video_ken_burns.ts; backend/modulos/job_exportar.ts (grep `completo.mp4`, `video_final`, `cwd`); backend/modulos/saida_temporaria.ts
  - Arquivos: backend/modulos/job_video_ken_burns.ts, backend/modulos/job_exportar.ts, testes/job_video_ken_burns.test.ts, testes/job_exportar.test.ts
  - Teste primeiro: o ffmpeg fake recebe caminho de saída dentro de `ferramentas/.saida_tmp` e o arquivo final aparece no workspace; abort não deixa `.saida_tmp/<uuid>`
  - Feito quando: testes verdes e o teste real `video_ken_burns_real` continua passando

- [x] 4.3 Usar o contorno na voz (Kokoro)
  - Modelo: sonnet
  - Cobre: permissoes-ferramentas — Contorno por pasta temporária
  - Ler antes: backend/modulos/job_sintetizar_voz.ts (grep `saida`); backend/modulos/saida_temporaria.ts
  - Arquivos: backend/modulos/job_sintetizar_voz.ts, testes/job_sintetizar_voz.test.ts
  - Teste primeiro: o pedido de síntese recebe `saida` dentro de `ferramentas/.saida_tmp` e o `audio.wav` aparece na pasta da cena
  - Feito quando: testes verdes

## 5. Ajuste com administrador

- [x] 5.1 Rota de ajuste elevado e botão no card
  - Modelo: sonnet
  - Cobre: permissoes-ferramentas — Ajuste de permissão com administrador (2 cenários); design D9
  - Ler antes: design.md D9; backend/servidor.ts (grep `/api/ferramentas`); frontend/src/componentes/sistema/painel_ferramentas.vue
  - Arquivos: backend/modulos/permissoes.ts, backend/servidor.ts, frontend/src/api.ts, frontend/src/componentes/sistema/painel_ferramentas.vue, testes/permissoes_rotas.test.ts
  - Teste primeiro: elevador falso aprovando → resposta com a sonda refeita; recusando → 409 em pt-BR; o card com `falhou` ou `contornada` mostra "Ajustar permissões (administrador)"
  - Feito quando: testes verdes; a sugestão manual diz "PowerShell como administrador"

## 6. Versões e atualização

- [x] 6.1 Ler a versão instalada e a mais recente de cada ferramenta
  - Modelo: sonnet
  - Cobre: permissoes-ferramentas — Atualização de ferramentas por versão ("Sem rede"); design D10
  - Ler antes: design.md D10; backend/modulos/instalar_ferramentas.ts:56-62; backend/modulos/ferramentas.ts (grep `versao`)
  - Arquivos: backend/modulos/versoes_ferramentas.ts (novo), testes/versoes_ferramentas.test.ts (novo)
  - Teste primeiro: comparação semântica (9.0.2 < 9.1.0; v0.45.0 = 0.45.0); fonte fake com versão nova → `versao_disponivel`; fetch rejeitado → sem o campo; cache de 6 h
  - Feito quando: testes verdes, sem rede real na suíte

- [x] 6.2 Expor `versao_disponivel` e a ação Atualizar
  - Modelo: sonnet
  - Cobre: permissoes-ferramentas — Atualização de ferramentas por versão ("Versão nova disponível")
  - Ler antes: backend/modulos/ferramentas.ts (`instalar_ferramenta`, `verificar_ferramenta`); backend/modulos/instalar_ferramentas.ts (bloco do ComfyUI)
  - Arquivos: backend/modulos/ferramentas.ts, backend/modulos/instalar_ferramentas.ts, backend/servidor.ts, compartilhado/contratos/ferramentas.ts, testes/instalar_ferramentas.test.ts
  - Teste primeiro: `POST /api/ferramentas/:nome/atualizar` chama o instalador com `forcar: true`; atualizar o ComfyUI preserva `models/`, `custom_nodes/`, `input/` e `output/`
  - Feito quando: testes verdes

- [x] 6.3 Card: esconder Instalar quando ok e mostrar Atualizar
  - Modelo: haiku
  - Cobre: permissoes-ferramentas — "Versão nova disponível"
  - Ler antes: frontend/src/componentes/sistema/painel_ferramentas.vue; frontend/src/api.ts (grep `StatusFerramenta`)
  - Arquivos: frontend/src/api.ts, frontend/src/componentes/sistema/painel_ferramentas.vue, testes/ui/painel_ferramentas_versao.test.ts (novo)
  - Teste primeiro: estado ok sem `versao_disponivel` → sem Instalar nem Atualizar; com `versao_disponivel` → "Atualizar para X"; ferramenta ausente → "Instalar"
  - Feito quando: testes verdes e typecheck limpo

## 3. Verificação

- [x] 3.1 Rodar a suíte e o typecheck
  - Modelo: haiku
  - Cobre: todos os cenários automatizados
  - Ler antes: nenhum
  - Arquivos: nenhum
  - Teste primeiro: não se aplica
  - Feito quando: `npm test`, `npm run typecheck` e `openspec validate permissoes-ferramentas --strict` passam

- [x] 3.1b [MANUAL] Conferir no app com o workspace real
  - Modelo: usuário
  - Cobre: permissoes-ferramentas — "Workspace real no app"
  - Roteiro: 1) rode `npm run dev`; 2) abra Sistema › Ferramentas e confira "Gravação no workspace" em ffmpeg e Python; 3) na etapa Render de um projeto com imagens, clique "Gerar vídeos pendentes" e confira que os clipes aparecem; 4) salve `evidencias/ferramentas_gravacao.png`
  - O agente: roda a 3.1, mostra o roteiro e para até o usuário confirmar
  - Feito quando: ffmpeg e Python mostram `ok`, `ajustada` ou `contornada` e o vídeo é gravado em `D:\GangoyVideosWorkspace`

> Verificação real (2026-11-20), por Claude com a API real e o workspace `D:\GangoyVideosWorkspace`:
> - `GET /api/ferramentas`: ffmpeg, Python, ComfyUI e Kokoro com gravação `contornada`; versões novas detectadas: ffmpeg 9.1 (instalado 9.0.2) e ComfyUI 0.46.0 (instalado 0.45.0); Kokoro 0.9.4 sem atualização.
> - "Gerar vídeos pendentes" gravou os 5 `video.mp4` direto no workspace real (1280×720, 120 quadros, 5 s) pela pasta de contorno, que ficou vazia depois.
> - Tela Sistema com "Gravação via pasta temporária", botão "Ajustar permissões (administrador)" e "Atualizar para X" só onde há versão nova; Python e Kokoro sem botão Instalar (`evidencias/ferramentas_gravacao.jpg`).
> - Não executado de verdade (fica com o usuário): o botão de ajuste com UAC e as atualizações reais de ffmpeg e ComfyUI.
