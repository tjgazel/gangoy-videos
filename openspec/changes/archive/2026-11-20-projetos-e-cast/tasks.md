# Tasks

Pré-requisito: changes 1 a 3 aplicadas. Onde um arquivo vem delas, o "Ler antes" diz como
localizá-lo. Decisões: `design.md` (D-1 a D-9).

> **Execução com modelo local.** O campo `Modelo` indica a dificuldade: `haiku` = simples,
> `sonnet` = média, `opus` = complexa. Com um único modelo local, execute na ordem, uma tarefa
> por vez. Tarefas marcadas **[MANUAL]** param o agente: ele avisa o usuário, mostra o roteiro
> e só segue quando o usuário confirmar o resultado. Nunca rode `ollama stop`.

## 1. Base de dados e contratos do cast

- [x] 1.1 Criar as migrations 012 (duração da cena) e 013 (gênero e origem do personagem)
  - Modelo: haiku
  - Cobre: enredo-cenas — Duração por cena; personagens — Personagens com seed determinístico
  - Ler antes: banco/migrations/007_voz.sql, banco/migrations/008_job_referencia.sql, backend/banco.ts:20-55, testes/migration_008.test.ts:1-71
  - Arquivos: banco/migrations/012_cena_duracao.sql (novo), banco/migrations/013_personagem_genero_origem.sql (novo), testes/migration_012_013.test.ts (novo)
  - Teste primeiro: `migration_012_013` afirma:
    - uma cena inserida sem `duracao_s` fica com 5, e `duracao_s = 7` falha no CHECK (3–6);
    - um personagem inserido sem as colunas novas fica com `origem = 'usuario'` e `genero IS NULL`;
    - `genero = 'x'` e `origem = 'x'` falham no CHECK;
    - reaplicar as migrations não dá erro.
  - Feito quando: `npx vitest run testes/migration_012_013.test.ts` passa.
  - Nota: a 012 já inclui `cenas.prompt_visual TEXT` (pedido pela 3.2b; o resto da 3.2b segue pendente).

- [x] 1.2 Estender os contratos e o mapeamento de personagem e cena
  - Modelo: sonnet
  - Cobre: personagens — Semente só com o nome; enredo-cenas — Duração gravada (leitura)
  - Ler antes: backend/modulos/personagens.ts:1-95, backend/modulos/enredo.ts:53-112 (interface `Cena` e `listar_cenas`), o contrato de personagem e o de cena em `compartilhado/contratos/` (change 1; localize com `grep -rln "descricao_visual" compartilhado backend/contratos`), testes/personagens.test.ts:1-60
  - Arquivos: contrato de personagem (compartilhado), contrato de cena (compartilhado), backend/modulos/personagens.ts, backend/modulos/enredo.ts, testes/personagens_cast.test.ts (novo)
  - Teste primeiro: `personagens_cast` afirma que:
    - `POST /api/projetos/:id/personagens` com `{ nome: "Ana" }` devolve 201 com `descricao_visual: ""`, `genero: null` e `origem: "usuario"`;
    - `genero: "outro"` dá 400 citando `genero`;
    - `GET /api/projetos/:id/cenas` traz `duracao_s`.
  - Feito quando: o teste novo e `testes/personagens.test.ts` passam, e `npm run typecheck` fica limpo.

- [x] 1.3 Implementar o gênero da voz e o round-robin por gênero em `voz.ts`
  - Modelo: sonnet
  - Cobre: voz-tts — Gênero da voz; Voz por gênero em round-robin
  - Ler antes: backend/modulos/voz.ts:1-48, backend/modulos/servico_tts.ts:1-20 e 95-115, trecho de `GET /api/vozes` (`grep -n "api/vozes" backend -r`), testes/voz_resolver.test.ts:1-40
  - Arquivos: backend/modulos/voz.ts, backend/modulos/servico_tts.ts, testes/voz_round_robin.test.ts (novo), testes/rotas_voz.test.ts
  - Teste primeiro: `voz_round_robin` afirma:
    - `genero_da_voz` dá `pf_dora` → `feminino`, `pm_alex` → `masculino` e `xx` → `null`;
    - `escolher_voz([pf_dora, pf_ana, pm_alex], 'feminino', [])` → `pf_dora`; com `[pf_dora]` em uso → `pf_ana`; com `[pf_dora, pf_ana]` → `pf_dora`;
    - masculino num banco só feminino usa o banco inteiro;
    - banco vazio → `null`.
    
    Em `rotas_voz`, `GET /api/vozes` traz `genero` em cada voz.
  - Feito quando: os dois arquivos de teste passam.

## 2. Grade de projetos

- [x] 2.1 Criar o componente `barra_etapas` com 6 pontos
  - Modelo: haiku
  - Cobre: telas-projeto — Tela de lista e criação de projetos (barra de etapas)
  - Ler antes: `frontend/src/componentes/base/chip_status.vue` (change 2), o tipo `Etapa` em `compartilhado/contratos/` (`grep -rn "bloqueada" compartilhado`), docs/003-reanalise/roadmap.md:62-75
  - Arquivos: frontend/src/componentes/base/barra_etapas.vue (novo), testes/ui/barra_etapas.test.ts (novo)
  - Teste primeiro: `barra_etapas` monta com 6 etapas em estados variados e afirma:
    - são 6 pontos, na ordem roteiro → montagem;
    - cada ponto tem `aria-label` "<Etapa>: <estado>" (ex.: "Roteiro: pronta");
    - sem `etapas` (undefined), mostra 6 pontos neutros.
  - Feito quando: `npx vitest run testes/ui/barra_etapas.test.ts` passa.

- [x] 2.2 Transformar a tela Projetos numa grade de cards com busca e estado vazio
  - Modelo: sonnet
  - Cobre: telas-projeto — Grade com etapas e busca; Estado vazio
  - Ler antes: frontend/src/telas/projetos.vue (inteiro, até uns 120 linhas), frontend/src/api.ts:100-160 (`request`, `listar_projetos` e a função de pipeline da change 2: `grep -n "pipeline" frontend/src/api.ts`), `componentes/base/estado_tela.vue` e `cabecalho_pagina.vue` (change 2), design.md D-9
  - Arquivos: frontend/src/telas/projetos.vue, frontend/src/componentes/projeto/card_projeto.vue (novo), testes/ui/projetos.test.ts (novo)
  - Teste primeiro: `projetos` usa um mock de `api` e afirma que:
    - com 3 projetos, renderiza 3 cards com `barra_etapas`;
    - digitar "acao" na busca deixa visível só "Ação na praia";
    - uma lista vazia mostra "Criar primeiro projeto", que leva a `/projetos/novo`;
    - uma falha no pipeline de um projeto não derruba a grade.
  - Feito quando: o teste passa.

- [x] 2.2-b [MANUAL] Conferir a grade de projetos na tela
  - Modelo: usuário
  - Cobre: telas-projeto — Grade com etapas e busca; Estado vazio (verificação na tela)
  - Roteiro: 1) rode `npm run dev` no `powershell` e abra o app; 2) na tela Projetos, com ao menos 3 projetos, confira os cards com 6 pontos de etapa e digite parte de um título na busca: só os que combinam ficam; salve o print `evidencias/2.2-grade.png`; 3) com a lista vazia (banco novo), confira o botão "Criar primeiro projeto" e salve `evidencias/2.2-vazio.png`; 4) diga ao agente "ok" ou o que falhou.
  - O agente: roda `npm test` e `npm run typecheck`, confirma os dois limpos, avisa o usuário, mostra o roteiro e para até a confirmação.

## 3. O modelo decide a estrutura

- [x] 3.1 Atualizar o esquema zod do enredo (`duracao_s` e `personagens`)
  - Modelo: haiku
  - Cobre: enredo-cenas — Geração de enredo via Ollama (contrato); design D-4
  - Ler antes: o esquema do enredo (`backend/contratos/esquema_enredo.ts` ou o equivalente em `compartilhado/contratos/`), testes/contratos_f3.test.ts:1-60
  - Arquivos: esquema do enredo, testes/contratos_enredo_cast.test.ts (novo)
  - Teste primeiro: `contratos_enredo_cast` afirma que:
    - um enredo com `duracao_s: 4` e `personagens: [{ nome, descricao_visual, genero: "feminino" }]` é aceito;
    - sem `personagens`, o valor vira `[]`;
    - `duracao_s: 7`, a falta de `duracao_s` e `genero: "x"` são rejeitados citando o caminho do campo.
  - Feito quando: o teste novo passa. Os testes antigos de enredo que quebrarem por falta de `duracao_s` nos fakes são corrigidos na 3.3.

- [x] 3.2 Reescrever o prompt para o modelo decidir as cenas, a duração e o cast, com teto configurável
  - Modelo: sonnet
  - Cobre: enredo-cenas — Número de cenas decidido pelo modelo; design D-2
  - Ler antes: backend/modulos/enredo.ts:1-51, backend/banco.ts:44-60 (`obter_config`), testes/enredo.test.ts:1-60
  - Arquivos: backend/modulos/enredo.ts, testes/enredo_prompt.test.ts (novo)
  - Teste primeiro: `enredo_prompt` afirma que `montar_prompt`:
    - não contém "exatamente";
    - contém "no máximo 30 cenas" com o padrão e "no máximo 4" com `enredo_max_cenas = "4"` em `config`;
    - pede `duracao_s` de 3 a 6;
    - lista as sementes sem visual pedindo "descreva";
    - permite personagens novos.
    
    `ler_teto_cenas` com valor inválido ("abc", "0", "500") volta a 30 ou fica limitado a 1–120.
  - Feito quando: o teste passa.

- [x] 3.2b Pedir ao modelo um `prompt_visual` em inglês por cena e usá-lo no render
  - Modelo: sonnet
  - Cobre: enredo-cenas — Geração de enredo via Ollama; render-comfyui — Renderização de imagem por cena (achado na verificação real da change `imagem-real-por-cena`, 2026-11-20)
  - Contexto: com o prompt em pt-BR, o SDXL ignora boa parte da cena (ex.: "Câmeras mostram pedestres atravessando cruzamentos" gerou um deserto com figuras de manto; ver `openspec/changes/archive/*-imagem-real-por-cena/evidencias/6.1_storyboard_real.jpg`). O CLIP do SDXL entende inglês muito melhor.
  - Ler antes: backend/modulos/prompt_cena.ts, o prompt do enredo em backend/modulos/enredo.ts (grep `SYSTEM\|prompt`), backend/contratos/esquema_enredo.ts
  - Arquivos: banco/migrations/012_*.sql (acrescentar `cenas.prompt_visual TEXT` na mesma migration da 3.3), backend/contratos/esquema_enredo.ts, backend/modulos/enredo.ts, backend/modulos/prompt_cena.ts, testes/prompt_cena.test.ts
  - Teste primeiro: `prompt_cena` usa `cena.prompt_visual` (inglês) como base do positivo quando existe e cai na descrição quando é nulo; o esquema do enredo aceita `prompt_visual` opcional (string até 400 caracteres)
  - Feito quando: testes verdes; o prompt do enredo pede, para cada cena, uma descrição visual curta em inglês (sujeito, ação, cenário, luz, enquadramento), sem nomes próprios fora da ficha dos personagens

- [x] 3.3 Gravar as cenas com a duração, o teto e `num_cenas` derivado, numa transação
  - Modelo: sonnet
  - Cobre: enredo-cenas — Número de cenas variável; Teto de segurança; Duração gravada; Regeneração; Resposta inválida
  - Ler antes: backend/modulos/enredo.ts:112-215, testes/enredo_f3.test.ts:1-80 (fake de chat), design.md D-1, D-2 e D-3
  - Arquivos: backend/modulos/enredo.ts, testes/enredo_estrutura.test.ts (novo), testes/enredo.test.ts, testes/enredo_f3.test.ts
  - Teste primeiro: `enredo_estrutura` afirma que:
    - um fake com 7 cenas, num projeto com `num_cenas` 5, grava 7 cenas com ordem 1..7, as `duracao_s` do fake e `num_cenas = 7`;
    - com o teto 4 e 5 cenas, dá `ErroEnredo` citando "4", e as cenas antigas continuam;
    - um erro forçado no meio da gravação faz ROLLBACK.
    
    Ajuste os fakes antigos para incluir `duracao_s`.
  - Feito quando: os 3 arquivos de teste de enredo passam.

- [x] 3.4 Sincronizar o cast só por adição, com voz por gênero
  - Modelo: sonnet
  - Cobre: personagens — Cast semeado e completado pelo modelo; enredo-cenas — Falante inexistente (novo comportamento)
  - Ler antes: backend/modulos/enredo.ts (`gerar_enredo`, como ficou após a 3.3), backend/modulos/personagens.ts:1-95, backend/modulos/voz.ts (funções da 1.3), backend/modulos/job_enredo.ts:1-52, design.md D-5 e D-6
  - Arquivos: backend/modulos/enredo.ts, backend/modulos/personagens.ts, backend/modulos/job_enredo.ts, testes/enredo_cast.test.ts (novo), testes/enredo_f3.test.ts
  - Teste primeiro: `enredo_cast` usa um fake de chat e um `listar_vozes` fake (`pf_dora`, `pf_ana`, `pm_alex`) e afirma que:
    - a semente "Ana", sem visual, recebe o visual, `feminino` e `pf_dora`, e mantém `origem: "usuario"` e o seed;
    - um personagem novo "Rui" (masculino) é criado com `origem: "modelo"` e `pm_alex`;
    - na re-geração com visual diferente para "Ana" (já descrita), o visual não muda;
    - um `falante` "Zé", fora da lista, vira personagem sem visual;
    - com o banco de vozes vazio, os personagens novos ficam sem voz.
    
    Adapte o caso "Falante inexistente" de `enredo_f3`, que passa a esperar a criação do personagem em vez do `erro`.
  - Feito quando: os testes de enredo passam.

- [x] 3.5a Enfileirar o enredo no executor com a referência `enredo:<id>:final`
  - Modelo: sonnet
  - Cobre: enredo-cenas — Geração do enredo enfileirada (Enfileirar o enredo), parte do módulo de job
  - Ler antes: backend/modulos/job_enredo.ts (inteiro, uns 50 linhas), o módulo do executor da change 3 (`grep -rln "referencia" backend/modulos`) e a assinatura de `criar_job` em `backend/modulos/fila_jobs.ts` (`grep -n "export function criar_job" -A12 backend/modulos/fila_jobs.ts`), design.md D-7
  - Arquivos: backend/modulos/job_enredo.ts, testes/job_enredo.test.ts
  - Teste primeiro: em `job_enredo`, o caso novo "enfileirar" chama `enfileirar_enredo(banco, projeto_id, chat_fake)` e afirma que:
    - devolve um job `pendente` com `referencia === "enredo:<id>:final"`, sem chamar o chat fake ainda;
    - depois de o executor drenar, o job fica `concluido` e há cenas gravadas no banco;
    - com um chat fake que devolve JSON inválido, o job fica `erro` com `motivo` preenchido.

    Os casos antigos de `executar_gerar_enredo` continuam passando.
  - Feito quando: `npx vitest run testes/job_enredo.test.ts` passa.

- [x] 3.5b Trocar a rota `POST gerar-enredo` por resposta 202 com o job
  - Modelo: sonnet
  - Cobre: enredo-cenas — Geração do enredo enfileirada (Enfileirar o enredo), parte da rota
  - Ler antes: backend/servidor.ts:340-380 (a rota `gerar-enredo`), uma rota que já devolve 202 (`grep -rn "status(202)" backend | head -3`), backend/modulos/job_enredo.ts (`enfileirar_enredo`, da 3.5a)
  - Arquivos: a rota de enredo (backend/servidor.ts ou `backend/rotas/`), testes/rotas_enredo_job.test.ts (novo)
  - Teste primeiro: `rotas_enredo_job` (Ollama fake) afirma que:
    - o `POST /api/projetos/:id/gerar-enredo` responde 202 com `jobs[0].referencia === "enredo:<id>:final"`;
    - depois que o executor drena, `GET /api/projetos/:id/cenas` tem cenas;
    - um projeto inexistente dá 404 em pt-BR.
  - Feito quando: `npx vitest run testes/rotas_enredo_job.test.ts` passa e `npm run typecheck` fica limpo.

- [x] 3.5c Refletir o job do enredo na etapa `roteiro` do pipeline
  - Modelo: opus
  - Cobre: enredo-cenas — Geração do enredo enfileirada (Pipeline acompanha o enredo)
  - Ler antes: backend/modulos/servico_estado_projeto.ts (change 2; `grep -n "roteiro" backend/modulos/servico_estado_projeto.ts`), backend/modulos/fila_jobs.ts (`grep -n "export function" backend/modulos/fila_jobs.ts`), design.md D-7
  - Arquivos: backend/modulos/servico_estado_projeto.ts, testes/rotas_enredo_job.test.ts
  - Dica: para a etapa `roteiro`, buscar o job mais recente com `referencia = "enredo:<id>:final"`.
  - Dica: `pendente` ou `executando` → `andamento`; `erro` → `erro` com `motivo` = mensagem do job.
  - Dica: `concluido` → decidir pelas cenas (`pronta` se existirem, senão `pendente`).
  - Dica: sem job algum → manter a regra antiga (cenas existem → `pronta`).
  - Dica: o job mais recente vence: uma re-geração em andamento sobrepõe cenas antigas. Só ler o banco, sem consultar o Ollama.
  - Teste primeiro: acrescentar a `rotas_enredo_job`:
    - com um chat fake que fica pendurado (promessa que não resolve), `GET /api/projetos/:id/pipeline` mostra `roteiro` em `andamento`;
    - com um chat fake inválido, mostra `roteiro` em `erro` com `motivo` não vazio;
    - com um chat fake válido e o executor drenado, mostra `roteiro` em `pronta`;
    - uma re-geração pendurada sobre cenas já existentes volta `roteiro` para `andamento`.
  - Feito quando: os testes passam e `npm test` não regride.

- [x] 3.5d [MANUAL] Conferir o enredo real com o Ollama
  - Modelo: usuário
  - Cobre: enredo-cenas — Geração do enredo enfileirada (verificação com modelo real)
  - Roteiro: 1) com o agente parado, rode `ollama ps` no `powershell` e confirme `100% GPU`; 2) rode `npm run dev` e abra o endereço mostrado; 3) crie um projeto com lore e sementes e clique em gerar o enredo; 4) a etapa Roteiro deve mostrar o progresso e depois as cenas, cada uma com duração entre 3 e 6 s; 5) confira se há personagens novos criados pelo modelo; 6) responda ao agente "ok" ou descreva o que falhou.
  - O agente: roda `npm test` e `npm run typecheck`, confirma os dois limpos, avisa o usuário, mostra o roteiro acima e para. Só segue quando o usuário confirmar. Não roda `ollama stop` nem inicia o enredo real, porque disputaria o modelo com ele mesmo.

- [x] 3.6 Fazer o render usar `cena.duracao_s`
  - Modelo: sonnet
  - Cobre: enredo-cenas — Render usa a duração da cena
  - Ler antes: `grep -rn "duracao_cena_s" backend` (os pontos onde o render escolhe a duração), o teste de render que já injeta um fake de ComfyUI ou ffmpeg (`grep -ln "duracao" testes/*.test.ts`)
  - Arquivos: o módulo ou rota de render que escolhe a duração (até 2 arquivos), testes/render_duracao_cena.test.ts (novo)
  - Teste primeiro: `render_duracao_cena` afirma que:
    - num projeto com `duracao_cena_s: 5` e uma cena com `duracao_s: 3`, o fake recebe 3 s;
    - com `duracao_s` explícito no pedido, o pedido vence.
  - Feito quando: o teste novo e os testes de render existentes passam.

- [x] 3.7 Mostrar a geração ao vivo na etapa Roteiro
  - Modelo: sonnet
  - Cobre: telas-projeto — Roteiro acompanha a geração do enredo (Geração ao vivo no roteiro); cliente-api — Enfileirar enredo
  - Ler antes: frontend/src/api.ts (`gerar_enredo` e os tipos de job), `frontend/src/stores/projeto_atual.ts` e `stores/fila.ts` (changes 2 e 3), `frontend/src/telas/projeto/etapa_roteiro.vue`, `componentes/base/progresso_job.vue`
  - Arquivos: frontend/src/api.ts, frontend/src/stores/projeto_atual.ts, frontend/src/telas/projeto/etapa_roteiro.vue, testes/ui/etapa_roteiro.test.ts (novo), testes/cliente_api.test.ts
  - Teste primeiro: `etapa_roteiro` afirma que:
    - com o job `enredo:<id>:final` em `executando` na store `fila`, renderiza `progresso_job`;
    - quando o job passa a `concluido`, chama o recarregamento e mostra o texto do enredo;
    - com `erro`, mostra a `sugestao` e o botão "Gerar de novo".
    
    Em `cliente_api`, `gerar_enredo` devolve `jobs`.
  - Feito quando: os testes passam.

- [x] 3.7-b [MANUAL] Conferir a geração ao vivo na etapa Roteiro
  - Modelo: usuário
  - Cobre: telas-projeto — Geração ao vivo no roteiro (verificação na tela)
  - Roteiro: 1) rode `npm run dev` no `powershell` e abra o app; 2) abra um projeto e gere o enredo; 3) enquanto gera, a etapa Roteiro deve mostrar a barra de progresso: salve `evidencias/3.7-roteiro-gerando.png`; 4) ao concluir, o texto do enredo aparece; 5) diga ao agente "ok" ou o que falhou.
  - O agente: roda `npm test` e `npm run typecheck`, confirma os dois limpos, avisa o usuário, mostra o roteiro e para até a confirmação.

- [x] 3.8 Mostrar a duração de cada cena na etapa Cenas
  - Modelo: haiku
  - Cobre: enredo-cenas — Duração visível na etapa Cenas
  - Ler antes: `frontend/src/telas/projeto/etapa_cenas.vue` e o card de cena que ela usa (`grep -rn "ordem" frontend/src/telas/projeto/etapa_cenas.vue`)
  - Arquivos: o card de cena (1 arquivo .vue), testes/ui/card_cena_duracao.test.ts (novo)
  - Teste primeiro: `card_cena_duracao` monta uma cena com `duracao_s: 4` e afirma o texto "4 s".
  - Feito quando: o teste passa.

- [x] 3.8-b [MANUAL] Conferir a duração nos cards de cena
  - Modelo: usuário
  - Cobre: enredo-cenas — Duração visível na etapa Cenas (verificação na tela)
  - Roteiro: 1) rode `npm run dev` no `powershell` e abra um projeto com cenas; 2) na etapa Cenas, cada card deve mostrar a duração (ex.: "4 s"); 3) salve `evidencias/3.8-cenas-duracao.png`; 4) diga ao agente "ok" ou o que falhou.
  - O agente: roda `npm test` e `npm run typecheck`, confirma os dois limpos, avisa o usuário, mostra o roteiro e para até a confirmação.

## 4. Wizard de novo projeto

- [x] 4.1 Criar a rota `GET /api/ollama/modelos` e a função `listar_modelos_ollama` no cliente
  - Modelo: sonnet
  - Cobre: ferramentas-ollama — Modelos Ollama para o seletor; cliente-api — Ollama desligado no cliente
  - Ler antes: backend/modulos/servico_ollama.ts:1-66, testes/servico_ollama.test.ts:1-90 (fake HTTP), `ErroOperacional` (`grep -rn "class ErroOperacional" backend`), o registro de rotas em `backend/servidor.ts` (`grep -n "registrar_rotas" backend/servidor.ts`), design.md D-8
  - Arquivos: backend/rotas/ollama.ts (novo), backend/servidor.ts, frontend/src/api.ts, testes/rotas_ollama.test.ts (novo), testes/cliente_api.test.ts
  - Teste primeiro: `rotas_ollama` usa um Ollama fake e afirma:
    - `/api/tags` com `zeta` e `alfa` → 200 com `["alfa", "zeta"]`;
    - sem servidor (porta fechada) → 503 com `erro` e `sugestao`;
    - Ollama ligado sem modelos → 200 `[]`.
    
    Em `cliente_api`, o 503 vira `ErroApi` com `sugestao`.
  - Feito quando: os testes passam.

- [x] 4.2 Criar o passo Ideia do wizard
  - Modelo: sonnet
  - Cobre: telas-projeto — Tela de lista e criação de projetos (passo Ideia)
  - Ler antes: frontend/src/telas/novo_projeto.vue:1-60 e 160-220 (campos e envio atuais), design.md D-9
  - Arquivos: frontend/src/componentes/projeto/passo_ideia.vue (novo), testes/ui/passo_ideia.test.ts (novo)
  - Teste primeiro: `passo_ideia` (v-model `{ titulo, lore, sementes }`) afirma que:
    - o evento `valido` é `false` com título de 1 caractere e `true` com 2;
    - a lore é um `textarea` com contador;
    - adicionar "Ana" duas vezes deixa uma só semente.
  - Feito quando: o teste passa.

- [x] 4.3 Criar o passo Técnica do wizard
  - Modelo: sonnet
  - Cobre: telas-projeto — Seletor de modelos e Ollama desligado
  - Ler antes: frontend/src/api.ts (`listar_modelos_ollama`, `listar_loras`), `componentes/base/estado_tela.vue`, design.md D-9
  - Arquivos: frontend/src/componentes/projeto/passo_tecnica.vue (novo), testes/ui/passo_tecnica.test.ts (novo)
  - Teste primeiro: `passo_tecnica` usa um mock de `api` e afirma:
    - com 2 modelos, o `v-select` lista os 2 e `valido` só fica `true` depois de escolher um;
    - com `ErroApi` 503, mostra a `sugestao` e "Tentar de novo", que chama a API outra vez;
    - a resolução padrão é `720p`;
    - o estilo tem "Sem estilo" (`null`).
  - Feito quando: o teste passa.

- [x] 4.4 Montar o wizard em `novo_projeto.vue` e o fluxo de criação até o roteiro
  - Modelo: sonnet
  - Cobre: telas-projeto — Wizard cria e abre o roteiro; Do wizard ao enredo
  - Ler antes: frontend/src/telas/novo_projeto.vue (inteiro, 220 linhas), frontend/src/api.ts (`criar_projeto`, `criar_personagem`, `gerar_enredo`), frontend/src/router.ts, design.md D-9
  - Arquivos: frontend/src/telas/novo_projeto.vue, testes/ui/novo_projeto.test.ts (novo)
  - Teste primeiro: `novo_projeto` usa mocks de `api` e do `router` e afirma:
    - "Criar" chama `criar_projeto` sem `num_cenas` nem `duracao_cena_s`;
    - depois chama `criar_personagem` 2×, só com `{ nome }`;
    - depois chama `gerar_enredo(id)` e `router.push("/projetos/<id>/roteiro")`;
    - uma falha em `gerar_enredo` ainda navega.
  - Feito quando: o teste passa.

- [x] 4.4-b [MANUAL] Conferir o wizard na tela, com e sem Ollama
  - Modelo: usuário
  - Cobre: telas-projeto — Wizard cria e abre o roteiro; Seletor de modelos e Ollama desligado (verificação na tela)
  - Roteiro: 1) rode `npm run dev` no `powershell` e abra "Novo projeto"; 2) no passo Ideia, preencha título, lore e duas sementes: salve `evidencias/4.4-ideia.png`; 3) no passo Técnica, com o Ollama ligado e ao menos um modelo, escolha o modelo: salve `evidencias/4.4-tecnica.png`; 4) clique em "Criar": o app abre o Roteiro já gerando o enredo (Ollama real): salve `evidencias/4.4-roteiro-apos-criar.png`; 5) feche o Ollama (bandeja do Windows, sair), recarregue o passo Técnica e confira a mensagem com a sugestão e "Tentar de novo": salve `evidencias/4.4-ollama-desligado.png`; 6) religue o Ollama e diga ao agente "ok" ou o que falhou.
  - O agente: roda `npm test` e `npm run typecheck`, confirma os dois limpos, avisa o usuário, mostra o roteiro e para até a confirmação. Não roda `ollama stop`.

## 5. Personagens editáveis

- [x] 5.1 Criar a rota `PATCH /api/personagens/:id` (renomear preserva o seed)
  - Modelo: sonnet
  - Cobre: personagens — Edição de personagem (todos os cenários); cliente-api — Editar personagem
  - Ler antes: backend/modulos/personagens.ts (como ficou após a 3.4), as rotas de personagens (`grep -n "personagens" backend/servidor.ts backend/rotas/*.ts`), o contrato de personagem (1.2), design.md D-5
  - Arquivos: backend/modulos/personagens.ts, contrato de personagem (esquema de edição), rota de personagens (servidor ou `backend/rotas/personagens.ts`), frontend/src/api.ts, testes/personagens_editar.test.ts (novo)
  - Teste primeiro: `personagens_editar` afirma que:
    - renomear "Ana" → "Bia" preserva o `seed` e troca `cenas.falante` de "Ana" para "Bia";
    - um `PATCH` só com `descricao_visual` não muda os outros campos;
    - `{}` → 400; um id inexistente → 404; um nome de outro personagem → 409, todos com mensagem em pt-BR.
    
    `atualizar_personagem` no `api.ts` envia o `PATCH` (o caso entra em `cliente_api` ou no próprio teste).
  - Feito quando: o teste passa.

- [x] 5.2 Criar o componente `card_personagem` editável
  - Modelo: sonnet
  - Cobre: telas-projeto — Etapa Personagens editável (Editar e salvar)
  - Ler antes: frontend/src/api.ts (`Personagem`, `atualizar_personagem`, `listar_vozes`), `componentes/base/chip_status.vue`, design.md D-9
  - Arquivos: frontend/src/componentes/projeto/card_personagem.vue (novo), testes/ui/card_personagem.test.ts (novo)
  - Teste primeiro: `card_personagem` afirma:
    - o avatar mostra a inicial "A";
    - o chip mostra "Modelo" para `origem: "modelo"`;
    - mudar só a descrição e clicar em "Salvar" chama `atualizar_personagem(id, { descricao_visual })`;
    - as vozes do gênero do personagem vêm primeiro no seletor;
    - um `ErroApi` 409 aparece no card.
  - Feito quando: o teste passa.

- [x] 5.3 Tornar a etapa Personagens editável, com "Adicionar"
  - Modelo: sonnet
  - Cobre: telas-projeto — Adicionar personagem; Edição sobrevive à re-geração
  - Ler antes: `frontend/src/telas/projeto/etapa_personagens.vue` (change 2), `stores/projeto_atual.ts` (personagens e recarregar), frontend/src/api.ts (`criar_personagem`)
  - Arquivos: frontend/src/telas/projeto/etapa_personagens.vue, frontend/src/stores/projeto_atual.ts, testes/ui/etapa_personagens.test.ts (novo)
  - Teste primeiro: `etapa_personagens` afirma que:
    - renderiza um `card_personagem` por personagem;
    - "Adicionar" → nome "Caio" → "Confirmar" chama `criar_personagem(projeto_id, { nome: "Caio" })` e o card aparece com o chip "Você";
    - a lista vazia mostra o estado vazio com "Adicionar".
  - Feito quando: o teste passa.

- [x] 5.3-b [MANUAL] Conferir a edição de personagens e a re-geração
  - Modelo: usuário
  - Cobre: telas-projeto — Adicionar personagem; Edição sobrevive à re-geração (verificação na tela)
  - Roteiro: 1) rode `npm run dev` no `powershell` e abra a etapa Personagens de um projeto com enredo; 2) confira os cards editáveis e o botão "Adicionar": salve `evidencias/5.3-personagens.png`; 3) edite o visual de um personagem e clique em "Salvar"; 4) volte ao Roteiro e gere o enredo de novo; 5) na etapa Personagens, o visual editado deve continuar igual: salve `evidencias/5.3-apos-regerar.png`; 6) diga ao agente "ok" ou o que falhou.
  - O agente: roda `npm test` e `npm run typecheck`, confirma os dois limpos, avisa o usuário, mostra o roteiro e para até a confirmação.

## 6. Fechamento

- [x] 6.1 Marcar `modelo-decide-estrutura` como SUBSTITUÍDA
  - Modelo: haiku
  - Cobre: proposal — substituição da change antiga
  - Ler antes: openspec/changes/modelo-decide-estrutura/proposal.md, docs/003-reanalise/roadmap.md:22-24
  - Arquivos: openspec/changes/modelo-decide-estrutura/proposal.md (única edição fora desta change)
  - Teste primeiro: não se aplica (documento). A conferência é `grep -n "SUBSTITUÍDA" openspec/changes/modelo-decide-estrutura/proposal.md`, que deve achar a linha 1–3.
  - Feito quando: o topo do arquivo tem um aviso "> **SUBSTITUÍDA** (2026-11-20): C1–C5 → `projetos-e-cast`; C0 e C6 → futura `episodios-e-documento`; tarefa 0.1 → `estabilizar-base`. Não aplicar." e o resto do arquivo está intacto.

- [x] 6.2 Verificação final automática
  - Modelo: sonnet
  - Cobre: todos os cenários das specs desta change (parte automatizável)
  - Ler antes: specs/*/spec.md desta change (só os cenários `verificação na tela`, para conferir que cada um tem uma tarefa [MANUAL])
  - Arquivos: nenhum
  - Teste primeiro: não se aplica. Rodar `npm test` e `npm run typecheck`, os dois sem falhas.
  - Feito quando: as duas suítes passam.

- [x] 6.2-b [MANUAL] Conferir os prints de verificação na tela
  - Modelo: usuário
  - Cobre: cenários `(verificação na tela)` das specs desta change
  - Roteiro: 1) confira que existem em `openspec/changes/projetos-e-cast/evidencias/` os prints das tarefas 2.2-b, 3.7-b, 3.8-b, 4.4-b e 5.3-b (grade e busca; Ollama desligado; do wizard ao enredo; duração nas cenas; edição que sobrevive à re-geração); 2) com Ollama real e ao menos um modelo instalado, repita o que faltar com `npm run dev`; 3) diga ao agente "ok".
  - O agente: roda `npm test` e `npm run typecheck` (6.2), lista os prints que existem na pasta `evidencias/`, avisa o usuário do que falta e para até a confirmação.

## Workflow follow-up

- Arquivar esta change depois da change 2 (as duas modificam "Tela de lista e criação de projetos"; ver design, Riscos).

## Registro da conferência na tela (2026-11-20, Chrome + Ollama real `qwen3.5:9b-q4_K_M`)

Conferido: grade (`evidencias/grade_projetos.jpg`), wizard Ideia/Técnica (`wizard_*.jpg`), geração ao vivo
(`roteiro_ao_vivo.jpg`), erro com "Gerar de novo" (`roteiro_erro.jpg`), roteiro gerado (`roteiro_gerado.jpg`),
duração nos cards (`cenas_duracao.png`), personagens editados e preservados na re-geração
(`personagens_editados.jpg`), voz com cenas "Sem fala" (`voz_sem_fala.jpg`). Enredo real: 27 a 30 cenas em
cerca de 40 s, durações 3–6 s, `prompt_visual` em inglês, sementes completadas com visual e gênero.

Corrigido durante a conferência (cada item com teste):
- `think: false` no chat (o modelo gastava >4.700 tokens raciocinando e estourava o tempo) e tempo limite de
  5 min (job cancelável); modelo sem suporte a `think` é repetido sem o campo.
- `format: 'json'` no pedido do enredo e leitura tolerante a bloco ```json.
- Cena "só visual" (`texto_fala` vazio) aceita, gravada como `''` e em silêncio na voz, na pipeline e na tela.
- Fala no formato `Nome: 'texto' - rubrica` limpa, com o falante tirado do prefixo.
- Rodízio de voz e seletor priorizam as vozes pt-BR do Kokoro (antes Lia recebeu `af`).
- CORS liberando `PATCH` (a edição de personagem falhava com "Failed to fetch") e falha de rede em pt-BR.
- Mensagem de tempo esgotado do Ollama em pt-BR.
- Etapa Personagens recarrega ao abrir (mostrava dados velhos depois de um enredo).
- Erros do wizard só depois de o usuário sair do campo.

Não conferido ao vivo: wizard sem Ollama (exigiria parar o Ollama; coberto pelo teste do passo Técnica com 503).
