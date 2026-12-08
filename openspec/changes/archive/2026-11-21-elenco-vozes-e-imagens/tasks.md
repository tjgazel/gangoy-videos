# Tasks

> Uma tarefa por vez, teste primeiro. Os testes nunca chamam o Ollama real, o ComfyUI real nem o
> workspace real. "Modelo" é o subagente sugerido.

## 1. Fala sem rubrica

- [x] 1.1 `limpar_rubrica` e uso na síntese
  - Modelo: sonnet
  - Cobre: voz-tts, Fala sem rubrica na síntese
  - Ler antes: design D2, `backend/modulos/job_sintetizar_voz.ts:60-95`
  - Arquivos: `backend/modulos/fala.ts` (novo), `backend/modulos/job_sintetizar_voz.ts`, `testes/fala.test.ts` (novo), `testes/job_sintetizar_voz*.test.ts` (o que existir)
  - Teste primeiro: os dois cenários da spec e mais estes casos: ", perguntou Davi.", "– Olá! – gritou Zé.", fala só com travessão, aspas mais travessão, e fala vazia.
  - Feito quando: os testes de fala e de voz verdes

- [x] 1.2 Fala limpa ao gravar
  - Modelo: haiku
  - Cobre: enredo-cenas, Fala limpa ao gravar
  - Ler antes: `limpar_fala` e `normalizar_cena_episodio` em `backend/modulos/enredo.ts`
  - Arquivos: `backend/modulos/enredo.ts`, `testes/enredo_normalizacao.test.ts`
  - Teste primeiro: "Cena gravada sem rubrica".
  - Feito quando: os testes de enredo verdes

## 2. Elenco e presentes

- [x] 2.1 Migration 018: `cenas.presentes` e `cenas.variacao`
  - Modelo: haiku
  - Cobre: enredo-cenas, Personagens novos e presentes na fase 2 (coluna); render-comfyui, Variação nas partes de uma fala dividida (coluna)
  - Arquivos: `banco/migrations/018_cena_presentes_variacao.sql` (novo), `testes/migration_018.test.ts` (novo), `docs/003-reanalise/roadmap.md` (§3: "`018` change 12")
  - Teste primeiro: cenas antigas ficam com `presentes` NULL e `variacao` 0.
  - Feito quando: o teste e os `testes/migration_*.test.ts` verdes

- [x] 2.2 Elenco completo na fase 1, e personagens e presentes na fase 2
  - Modelo: opus
  - Cobre: enredo-cenas, Elenco completo no plano; Personagens novos e presentes na fase 2
  - Ler antes: design D3, `montar_prompt_plano*`, `planejar_cast` e `gerar_cenas_bloco` em `backend/modulos/enredo.ts`, `backend/contratos/esquema_enredo.ts`
  - Arquivos: `backend/contratos/esquema_enredo.ts`, `backend/modulos/enredo.ts`, `compartilhado/contratos/cena.ts`, `testes/enredo_elenco.test.ts` (novo)
  - Contexto: `esquema_cena` aceita `presentes?` (até 4 strings) e `esquema_episodio` aceita `personagens?`. `normalizar_cena_episodio` mantém `presentes` na lista de campos. `listar_cenas` passa a devolver `presentes` (array ou null) e `variacao`.
  - Teste primeiro: os dois cenários da spec.
  - Feito quando: os testes novos e os `testes/enredo*.test.ts` verdes

## 3. Imagem

- [x] 3.1 Presentes gravados e variação no prompt e no seed
  - Modelo: sonnet
  - Cobre: render-comfyui, Presentes gravados na imagem; Variação nas partes de uma fala dividida
  - Ler antes: `backend/modulos/prompt_cena.ts`, `testes/prompt_cena*.test.ts`, design D4
  - Arquivos: `backend/modulos/prompt_cena.ts`, `backend/modulos/enredo.ts` (só `dividir_cena_episodio`, que grava a `variacao`), `testes/prompt_cena_presentes.test.ts` (novo)
  - Teste primeiro: "Personagem sem o nome no texto", "Partes com imagens diferentes" e o caso de `variacao` 0 igual ao de hoje.
  - Feito quando: os testes novos e os `testes/prompt_cena*.test.ts` verdes

## 4. Telas

- [x] 4.1 Modo de voz no wizard
  - Modelo: sonnet
  - Cobre: telas-projeto, Modo de voz no wizard
  - Ler antes: `frontend/src/telas/novo_projeto.vue`, `frontend/src/componentes/projeto/passo_tecnica.vue`, `testes/ui/novo_projeto.test.ts`
  - Arquivos: `frontend/src/telas/novo_projeto.vue`, `frontend/src/componentes/projeto/passo_tecnica.vue`, `testes/ui/novo_projeto.test.ts`
  - Teste primeiro: os dois cenários da spec.
  - Feito quando: o teste e `testes/ui/passo*.test.ts` verdes

- [x] 4.2 Linha do tempo da Montagem por episódio
  - Modelo: sonnet
  - Cobre: telas-projeto, Linha do tempo da Montagem por episódio
  - Ler antes: `frontend/src/componentes/montagem/montagem_timeline.vue`, `frontend/src/componentes/projeto/grupo_episodio.vue`, `frontend/src/telas/projeto/etapa_montagem.vue:180-200`
  - Arquivos: `frontend/src/componentes/montagem/montagem_timeline.vue`, `frontend/src/telas/projeto/etapa_montagem.vue`, `testes/ui/montagem_timeline.test.ts`
  - Teste primeiro: "Grupos na linha do tempo".
  - Feito quando: os testes de Montagem verdes

## 5. Verificação

- [x] 5.1 Suíte, typecheck e specs
  - Modelo: haiku
  - Feito quando: `npm test` e `npm run typecheck` verdes e `openspec validate elenco-vozes-e-imagens --strict` válido

- [x] 5.2 [MANUAL] Verificação no app com o Ollama real
  - Roteiro:
    1. criar no wizard um projeto com o `.md` de teste: o seletor "Vozes" vem em "Uma voz por personagem";
    2. gerar o enredo: os personagens nascem com visual e gênero, e as cenas têm `presentes`;
    3. gerar as vozes: Bia e Lurdes falam com vozes diferentes da do narrador, e nenhuma lê "disse ela";
    4. renderizar: as partes de uma fala dividida têm imagens diferentes;
    5. na Montagem, a linha do tempo aparece agrupada por episódio.
  - Resultado (2026-11-21, gemma4:26b-a4b-it-qat, projeto "A chave do moinho (vozes)"):
    1. o seletor "Vozes" veio em "Uma voz por personagem" com o documento, e o projeto nasceu em `personagens`;
    2. Bia, Lurdes, Tonico e Davi nasceram com visual e gênero, e as 44 cenas têm `presentes`;
       **achado:** com o elenco no prompt, o modelo deixava a narração vazia (34 de 45 cenas mudas).
       Corrigido com a regra "nenhuma frase do trecho fica de fora" no prompt do bloco com documento
       (teste em `testes/enredo_documento.test.ts`): depois, 0 cenas mudas e a narração inteira;
    3. as falas gravadas e sintetizadas saem sem rubrica ("Conheço, sim."); `limpar_rubrica` ganhou a
       regra da rubrica que continua da cena anterior e deixou de mexer na pontuação da narração sem
       rubrica. **Limite:** o Kokoro só tem uma voz feminina em pt-BR (`pf_dora`), igual à do narrador,
       então Bia e Lurdes soam como o narrador; Davi (`pm_santa`) e Tonico (`pm_alex`) diferem;
    4. as cenas 2 e 3 (variação 0 e 1) saíram com seeds diferentes e "close-up shot" na segunda, e as
       imagens ficaram diferentes;
    5. a Montagem de "A chave do moinho (episódios)" mostra "Episódio 1 · A Chave do Passado" (27) e
       "Episódio 2 · O Despertar do Moinho" (15).
