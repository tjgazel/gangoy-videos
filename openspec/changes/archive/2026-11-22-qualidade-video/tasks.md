# Tasks

> Uma tarefa por vez, teste primeiro. Testes com banco temporário, Ollama fake e ComfyUI fake; nunca o workspace real nem downloads. "Modelo" é o subagente sugerido. Antes de editar, confira o final de linha (`python -c "d=open(f,'rb').read();print(d.count(b'\r\n'),d.count(b'\n'))"`) e mantenha; nunca use `sed -i`.

## 1. Prompts bilíngues (backend)

- [x] 1.1 Módulo `ingles.ts`
  - Modelo: sonnet
  - Cobre: prompts-bilingues, Detecção de português e Garantia do inglês na geração (os quatro cenários); design D5
  - Arquivos: `backend/modulos/ingles.ts` (novo), `testes/ingles.test.ts` (novo)
  - Teste primeiro: os cenários, mais "red hair, green coat" como falso e tradução ainda em português nas duas tentativas → `ErroOperacional`.
  - Feito quando: o teste verde

- [x] 1.2 Barreira em `enviar_prompt`
  - Modelo: sonnet
  - Cobre: prompts-bilingues, Barreira no envio ao ComfyUI ("Prompt em português não sai", "Nenhum português nos testes de render")
  - Ler antes: `enviar_prompt` em `backend/modulos/servico_comfyui.ts`; os textos de `workflow_comfyui.ts` e `workflow_movimento.ts`
  - Arquivos: `backend/modulos/servico_comfyui.ts`, `testes/servico_comfyui.test.ts`, `testes/render_prompt_integrado.test.ts`, `testes/job_movimento.test.ts`
  - Teste primeiro: o positivo em português falha sem POST; nos testes de render, todo corpo recebido pelo fake passa por `parece_portugues` com resultado falso (troque as fichas em português dos fixtures).
  - Feito quando: os testes e a suíte de render verdes

- [x] 1.3 Migration 026 e pares nas listagens
  - Modelo: sonnet
  - Cobre: prompts-bilingues, Pares de campos português e inglês (os dois cenários); design D3
  - Arquivos: `banco/migrations/026_prompts_bilingues.sql` (novo), `backend/modulos/pares_traducao.ts` (novo: hash e `traducao_desatualizada`), `backend/modulos/enredo.ts` (`listar_cenas`), `backend/modulos/personagens.ts`, `testes/pares_traducao.test.ts` (novo)
  - Teste primeiro: os cenários e as colunas novas nulas numa cena e num personagem existentes.
  - Feito quando: o teste verde

- [x] 1.4 PATCH da cena e do personagem com os pares
  - Modelo: sonnet
  - Cobre: edicao-cena, Edição de cena (os três cenários); personagens, Edição de personagem (os quatro cenários)
  - Arquivos: `backend/contratos/esquema_cena_edicao.ts`, `backend/rotas/cenas.ts`, a rota e o contrato do `PATCH /api/personagens/:id`, `testes/rotas_cena_edicao.test.ts`
  - Teste primeiro: os cenários novos ("Prompt de movimento editado", "Ficha em inglês editada"), com os atuais continuando verdes.
  - Feito quando: os testes verdes

- [x] 1.5 Prompt da imagem só com o inglês
  - Modelo: haiku
  - Cobre: render-comfyui, Prompt composto por cena (os três cenários)
  - Arquivos: `backend/modulos/prompt_cena.ts`, `testes/prompt_cena.test.ts`, `testes/prompt_cena_presentes.test.ts`
  - Teste primeiro: "Sem fallback para a descrição" e a Ana com `descricao_visual_en`.
  - Feito quando: os testes verdes

- [x] 1.6 Geração dos pares no enredo
  - Modelo: sonnet
  - Cobre: enredo-cenas, Prompts da cena e fichas nos dois idiomas (os três cenários)
  - Ler antes: `regras_cena`, o prompt da fase 1 e a gravação das cenas e do cast em `backend/modulos/enredo.ts`; `backend/contratos/esquema_enredo.ts`
  - Arquivos: `backend/modulos/enredo.ts`, `backend/contratos/esquema_enredo.ts`, `testes/contratos_enredo_fases.test.ts`, `testes/enredo_bilingue.test.ts` (novo)
  - Teste primeiro: os cenários; ajuste os fixtures de enredo sem `prompt_visual`.
  - Feito quando: o teste e a suíte de enredo verdes

- [x] 1.7 Job `traduzir_campo` e rota de sincronizar
  - Modelo: sonnet
  - Cobre: prompts-bilingues, Sincronização sob pedido (os dois cenários automatizados); design D4
  - Ler antes: o padrão de job Ollama de `backend/modulos/memoria_episodio.ts`
  - Arquivos: `backend/modulos/traduzir_campo.ts` (novo), `backend/modulos/manipuladores_jobs.ts`, `backend/rotas/cenas.ts`, `frontend/src/rotulos.ts`, `testes/traduzir_campo.test.ts` (novo)
  - Teste primeiro: os cenários, mais origem vazia → 400 e projeto inexistente → 404.
  - Feito quando: o teste verde

- [x] 1.8 Job `traduzir_prompts` e rota de completar
  - Modelo: sonnet
  - Cobre: prompts-bilingues, Tradução dos projetos existentes ("Projeto antigo completado"); design D6
  - Arquivos: `backend/modulos/traduzir_prompts.ts` (novo), `backend/modulos/manipuladores_jobs.ts`, `backend/rotas/cenas.ts`, `frontend/src/rotulos.ts`, `testes/traduzir_prompts.test.ts` (novo)
  - Teste primeiro: o cenário e a rota `POST /traduzir-prompts` (202 e 404).
  - Feito quando: o teste verde

- [x] 1.9 409 no render sem o inglês
  - Modelo: sonnet
  - Cobre: prompts-bilingues, Barreira no envio ao ComfyUI ("Render bloqueado sem o inglês"); design D6
  - Ler antes: as rotas de render, vídeo e mídia do episódio (`backend/rotas/render.ts`, `backend/rotas/cenas.ts`)
  - Arquivos: `backend/modulos/traduzir_prompts.ts` (função de pendência), `backend/rotas/render.ts`, `backend/rotas/cenas.ts`, `testes/render_sem_ingles.test.ts` (novo)
  - Teste primeiro: o cenário; o Ken Burns (sem ComfyUI) não é bloqueado.
  - Feito quando: o teste e a suíte de render verdes

## 2. Reescrita

- [x] 2.1 Reescrita nos dois idiomas
  - Modelo: sonnet
  - Cobre: edicao-cena, Campos duplos na tela ("Ficha proposta nos dois idiomas")
  - Arquivos: `backend/modulos/reescrever_cena.ts`, `testes/reescrever_cena.test.ts`, `frontend/src/componentes/projeto/dialogo_pedir_ia.vue`, `testes/ui/dialogo_pedir_ia.test.ts`
  - Teste primeiro: o cenário, com o lado inglês passando por `garantir_ingles` e a sugestão aplicada gravando os dois lados.
  - Feito quando: os testes verdes

## 3. Vídeo

- [x] 3.1 Ken Burns 4x
  - Modelo: haiku
  - Cobre: video-por-cena, Movimento Ken Burns determinístico ("Ampliação 4x"); design D1
  - Arquivos: `backend/modulos/ken_burns.ts`, `testes/ken_burns.test.ts`
  - Teste primeiro: o cenário, trocando as expectativas de 2x.
  - Feito quando: o teste e os testes de vídeo Ken Burns verdes

- [x] 3.2 LTX: resolução e negativo de vídeo
  - Modelo: sonnet
  - Cobre: movimento-ia, Parâmetros do LTX (os dois cenários); design D2
  - Arquivos: `backend/modulos/workflow_movimento.ts`, `backend/modulos/enfileirar_video.ts`, `backend/modulos/job_movimento.ts`, `testes/workflow_movimento.test.ts`, `testes/enfileirar_movimento.test.ts`
  - Teste primeiro: os cenários; resolução inválida ou ausente cai em 960x544.
  - Feito quando: os testes e a suíte de movimento verdes

- [x] 3.3 Prompt de movimento por cena e assinatura
  - Modelo: sonnet
  - Cobre: movimento-ia, Prompt de movimento por cena (os dois cenários; só o lado inglês entra); design D2 e D3
  - Arquivos: `backend/modulos/enfileirar_video.ts`, `backend/modulos/assinatura_cena.ts`, `testes/enfileirar_movimento.test.ts`, `testes/assinatura_cena.test.ts`
  - Teste primeiro: os cenários; a assinatura já gravada sem `prompt_movimento` não muda.
  - Feito quando: os testes e a suíte de movimento verdes

- [x] 3.4 Remover o encoder em outra GPU
  - Modelo: sonnet
  - Cobre: design D7 (decisão do usuário de tirar o requisito depois da falha no Windows)
  - Arquivos: `backend/modulos/workflow_movimento.ts`, `backend/modulos/job_movimento.ts`, `backend/modulos/servico_comfyui.ts`, `backend/servidor.ts`, `testes/workflow_movimento_multigpu.test.ts` (removido)
  - Feito quando: o código do MultiGPU removido, o grafo LTX igual ao de antes e a suíte verde

## 4. Frontend

- [x] 4.1 Vozes do episódio no modo narrado
  - Modelo: haiku
  - Cobre: telas-projeto, Vozes do episódio conforme o modo (os dois cenários automatizados); design D8
  - Arquivos: `frontend/src/telas/projeto/editar_episodio.vue`, `testes/ui/editar_episodio.test.ts`
  - Teste primeiro: os dois cenários.
  - Feito quando: o teste verde

- [x] 4.2 Componente `campo_bilingue.vue` e API
  - Modelo: sonnet
  - Cobre: edicao-cena, Campos duplos na tela ("Botões do par")
  - Arquivos: `frontend/src/componentes/projeto/campo_bilingue.vue` (novo), `frontend/src/api.ts`, `testes/ui/campo_bilingue.test.ts` (novo)
  - Teste primeiro: os dois campos editáveis, os botões desabilitados com edição não salva ou origem vazia, o andamento do job, "Tradução desatualizada" e a chamada `traduzir` com a direção certa.
  - Feito quando: o teste verde e o typecheck limpo

- [x] 4.3 Pares nos cards da cena e do personagem
  - Modelo: sonnet
  - Cobre: edicao-cena, Campos duplos na tela e "Movimento no card"
  - Arquivos: `frontend/src/componentes/projeto/card_cena_edicao.vue`, `frontend/src/componentes/projeto/card_personagem.vue`, `testes/ui/card_cena_edicao.test.ts`, `testes/ui/card_personagem.test.ts`
  - Teste primeiro: os pares "Imagem" e "Movimento" no card da cena e "Ficha" no do personagem, salvando os dois lados.
  - Feito quando: os testes verdes

- [x] 4.4 Rota da resolução do LTX
  - Modelo: haiku
  - Cobre: movimento-ia, Parâmetros do LTX (a configuração `movimento_ltx_resolucao`)
  - Arquivos: `backend/rotas/recursos.ts`, `testes/rotas_resolucao_ltx.test.ts` (novo)
  - Teste primeiro: GET devolve o padrão 960x544; PUT com uma das três opções grava; outro valor → 400.
  - Feito quando: o teste verde

- [x] 4.5 Seletor de resolução na tela Sistema
  - Modelo: sonnet
  - Cobre: movimento-ia, a opção de resolução
  - Arquivos: `frontend/src/api.ts`, `frontend/src/componentes/seletor_resolucao_ltx.vue` (novo), `frontend/src/telas/sistema.vue`, `testes/ui/seletor_resolucao_ltx.test.ts` (novo)
  - Teste primeiro: o seletor mostra as três opções com a atual marcada e grava a escolhida.
  - Feito quando: o teste verde e o typecheck limpo

- [x] 4.6 Botão "Completar as traduções" no 409
  - Modelo: sonnet
  - Cobre: prompts-bilingues, "Botão de completar"
  - Arquivos: `frontend/src/api.ts`, as telas que pedem o render (etapa Render e edição do episódio) e os testes de UI delas
  - Teste primeiro: com o 409 `prompt_sem_ingles`, a tela mostra "Completar as traduções", que chama `POST /traduzir-prompts`. Se passar de 5 arquivos, crie um componente compartilhado e divida.
  - Feito quando: os testes de UI verdes e o typecheck limpo

## 5. Verificação

- [x] 5.1 Suíte completa e conferência na tela
  - Modelo: sonnet
  - Cobre: os cenários de verificação na tela
  - Passos: `npx vitest run` e `npm run typecheck`; `graphify update .`; reiniciar o `npm run dev`; no Chrome, no projeto de teste: completar as traduções; editar uma ficha em português e sincronizar com "Traduzir →"; gerar a imagem e o vídeo LTX de uma cena com movimento; gerar um Ken Burns zoom-in de 6 s e assistir; conferir "Vozes deste episódio" no projeto narrado; conferir no log do ComfyUI que os prompts estão em inglês.
  - Feito quando: suíte e typecheck verdes e os cenários conferidos

## Notas da aplicação

- 4.4 foi dividida em 4.4 (rota da resolução, que faltava no plano), 4.5 (seletor) e 4.6 (botão do 409).
- 3.2 foi dividida em 3.2 (resolução e negativo) e 3.3 (prompt de movimento e assinatura), e o encoder passou a 3.4, pelo mesmo limite.
- 1.8 foi dividida em 1.8 (job de completar) e 1.9 (409 no render) para respeitar o limite de 5 arquivos.
- 3.4: o código condicional (grafo com `CLIPLoaderMultiGPU`, `tem_no_multigpu`, `contar_gpus_comfyui`, `--cuda-device <principal>,<extra>` com os probes `multigpu_instalado` e `gpus_extras`) está feito e testado com fakes. Faltam: ligar os probes reais no boot do app e instalar o nó, que depende da autorização do usuário. O ComfyUI instalado aceita `--cuda-device` em lista, então `--default-device` não é necessário.
- `parece_portugues` exige 2 marcadores: frase curta sem acento nem palavra típica ("capa vermelha longa") passa como inglês. Conferir na verificação se isso aparece na prática.

### Verificação na tela (5.1, parcial)

- Conferido no Chrome, no projeto "Teste plano aprovado" (narrado, Ken Burns):
  - render da cena 1 respondeu 409 "Lia: ficha em inglês vazia";
  - "Gerar o pendente" mostrou o aviso com "Completar as traduções";
  - o job completou as 2 fichas e as 54 cenas, sem par desatualizado;
  - "← Traduzir" da cena 1 gravou o português, e o card recarregou;
  - "Vozes deste episódio" mostra só o narrador;
  - a imagem e o Ken Burns da cena 1 foram gerados com o prompt todo em inglês.
- Corrigido na conferência:
  - o job vindo do POST não tinha `status` e a fila não mostrava "Traduzindo…": `fila.aplicar` usa `pendente`;
  - os botões do par encostavam no campo de baixo;
  - a ficha terminada em ponto gerava "..": a pontuação final é removida.
- LTX real (projeto no modo movimento, sem fallback): a cena 1 com `prompt_movimento` gerou o vídeo em 20 s, em 960x544, com o movimento no começo do positivo e o `NEGATIVO_MOVIMENTO`. O projeto voltou ao Ken Burns.
- MultiGPU (download autorizado pelo usuário):
  - o repositório foi clonado e está arquivado, sem manutenção, desde 30/09/2026;
  - no Windows ele carrega `libcudart.so`; foi aplicado um patch local para assumir "sem P2P";
  - mesmo assim o ComfyUI aborta ("Fatal Python error: Aborted" em `t5.py`) ao copiar pela CPU a saída do encoder da `cuda:1` para a `cuda:0`;
  - o nó foi desativado: o conteúdo foi movido para `custom_nodes/ComfyUI-MultiGPU.disabled`, e a pasta vazia antiga ficou presa por outro processo;
  - o probe do boot passou a exigir o `__init__.py`, e com isso o app volta a uma GPU e ao `CLIPLoader`.
- O usuário decidiu tirar o requisito "Encoder de texto em outra GPU" da change; o código do MultiGPU foi removido (3.4).
- O usuário assistiu às amostras e confirmou o zoom 4x sem tremor.

## Workflow follow-up

- Arquivar a change com `/opsx:archive` depois da confirmação do usuário.
