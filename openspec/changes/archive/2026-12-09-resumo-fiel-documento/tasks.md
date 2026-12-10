# Tasks

## 1. Modo do documento

- [x] 1.1 Migration `banco/migrations/040_resumo_fiel.sql`: `projetos.modo_documento`, `projetos.nivel_resumo` (com o preenchimento a partir de `seguir_documento`), a tabela `fatos_documento` e `episodios.termos_sem_fonte` (D1, D2). Teste primeiro em `testes/banco_migracoes.test.ts`. Cobre "Migração do modo" e o cenário "Projetos antigos mantêm o comportamento". Arquivos: migration e teste.
- [x] 1.2 Contratos e projetos: `modo_documento` e `nivel_resumo` em `compartilhado/contratos/projeto.ts`, `backend/contratos/esquema_projeto.ts` e `backend/modulos/projetos.ts`, sem `seguir_documento`. Teste primeiro (no teste de projetos que já existe). Cobre "Modo do documento", com os cenários "Padrões na criação" e "Valor inválido". No máximo 4 arquivos.
- [x] 1.3 `backend/modulos/enredo.ts` passa a usar `modo_documento` no lugar de `seguir_documento`: `integral` mantém a conferência de frases, e `inspiracao` mantém a permissão de adaptar. Ajuste `testes/enredo_documento.test.ts` e `testes/enredo_leitura_lotes.test.ts` para o campo novo. Cobre os requisitos MODIFIED "Prompts fiéis ao documento" e "Narração completa do trecho" (exceto o cenário do modo resumo). No máximo 4 arquivos.
- [x] 1.4 Telas: o seletor de modo (Integral, Resumo fiel e Inspiração) e o de nível (só no Resumo fiel) em `passo_ideia.vue`, `novo_projeto.vue` e `aba_configuracoes.vue`. Teste de UI primeiro. Prepara o cenário "Escolha do modo na tela". No máximo 5 arquivos.

## 2. Fatos

- [x] 2.1 Módulo `backend/modulos/fatos_documento.ts`: leitura e gravação dos fatos, marcação pelo nível, estimativa, junção, reordenação e travamento (D2, D4, D10). Teste primeiro em `testes/fatos_documento.test.ts`. Cobre "Nível de resumo", "Estimativa de episódios" e os cenários "Juntar dois fatos" e "Fato travado" (no módulo). Arquivos: módulo e teste.
- [x] 2.2 Prompt e validação da extração: `montar_prompt_fatos` (com os parágrafos marcados por `[p. N]`) e `validar_lote_fatos` (página dentro do lote), num módulo novo `backend/modulos/extracao_fatos.ts` (D3). Teste primeiro. Cobre o cenário "Página fora do lote" (validação e prompt da nova tentativa). Arquivos: módulo e teste.
- [x] 2.3 Job `extrair_fatos` em `backend/modulos/job_extrair_fatos.ts`, registrado em `manipuladores_jobs.ts` e `rotulos.ts`: lotes, uma nova tentativa, gravação só no fim, substituição dos fatos destravados e marcação pelo nível. Teste primeiro com o Ollama fake. Cobre "Extração dos fatos" e "Validação dos fatos" (cenários "Fatos com página", "Página fora do lote" e "Cancelamento não grava"). No máximo 5 arquivos.
- [x] 2.4 Rotas `GET` e `PUT /api/projetos/:id/fatos`, `POST /fatos/juntar` e `POST /fatos/extrair` num arquivo novo `backend/rotas/fatos.ts`, montado em `servidor.ts`. O PUT do projeto remarca a lista quando o nível muda. Teste primeiro com supertest. Cobre "Revisão da lista de fatos" (409 com fato travado) e "Nível de resumo" pela API. No máximo 5 arquivos.

## 3. Episódios a partir dos fatos

- [x] 3.1 Divisão pelos fatos: `dividir_fatos_em_episodios` (fatos por episódio e blocos de até 4) e `texto_das_paginas` (D5, D7) em `fatos_documento.ts`. Teste primeiro. Cobre o cenário "Divisão pelos fatos". Arquivos: módulo e teste.
- [x] 3.2 Caminho do modo resumo no `gerar_plano`: exige fatos marcados (409), faz a chamada de título e resumo (D6) e grava os episódios com `texto_fonte`, páginas e blocos de fatos, com a redistribuição de D9. Teste primeiro com o Ollama fake em `testes/enredo_resumo_fiel.test.ts`. Cobre "Episódios a partir dos fatos", "Fatos travados depois de gerar" e o cenário MODIFIED "Modo resumo não divide por tamanho". No máximo 4 arquivos (`enredo.ts`, `fatos_documento.ts`, teste e o prompt, se for para outro módulo).
- [x] 3.3 Conferência invertida: `termos_sem_fonte(falas, recorte, extras)` num módulo novo `backend/modulos/conferencia_invertida.ts` (D8). Teste primeiro com frases de diálogo, começo de frase, acento e números. Arquivos: módulo e teste.
- [x] 3.4 Fase 2 no modo resumo: o prompt do bloco com os fatos e o trecho como fonte, a conferência invertida no lugar da de frases, uma nova tentativa e a soma em `episodios.termos_sem_fonte`; a listagem de episódios devolve `termos_sem_fonte`. Teste primeiro. Cobre "Narração dos fatos", "Conferência invertida" e o cenário MODIFIED "Modo resumo não confere frases". No máximo 4 arquivos (`enredo.ts`, `rotas/episodios.ts` e testes).

## 4. Tela dos fatos

- [x] 4.1 Funções de fatos em `frontend/src/api.ts` e o componente `frontend/src/componentes/projeto/lista_fatos.vue`: nível, estimativa, marcação, setas, "Juntar com o próximo" e fatos travados sem controles. Teste de UI primeiro. Cobre "Tela dos fatos" (comportamento do componente). No máximo 4 arquivos.
- [x] 4.2 A aba Plano em modo resumo usa "Extrair fatos" e "Gerar episódios" com a `lista_fatos`, e a lista de episódios mostra o aviso de termos sem fonte. Teste de UI primeiro. Cobre "Tela dos fatos" (fluxo da aba). No máximo 4 arquivos.

## 5. Verificação

- [x] 5.1 Rodar a suíte completa e o typecheck, conferir os cenários automatizados pela spec e fazer a verificação na tela com o usuário: um projeto com a bíblia (páginas 1 a 3) em Resumo fiel, a extração, a troca de nível, um fato tirado e "Gerar episódios". Registrar no design a contagem real de fatos, os episódios e se os 25 s por fato bateram.
