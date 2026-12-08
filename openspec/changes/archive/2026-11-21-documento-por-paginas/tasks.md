# Tasks

> Uma tarefa por vez, teste primeiro. Os testes usam banco temporário, PDFs montados no próprio teste e Ollama fake; nunca o workspace real. "Modelo" é o subagente sugerido. `backend/servidor.ts` e `frontend/src/api.ts` usam CRLF: preserve.

## 1. Backend

- [x] 1.1 Migration 020 e exclusão completa do projeto
  - Modelo: haiku
  - Cobre: design D3
  - Ler antes: `banco/migrations/019_jobs_finalizado_em.sql`, `testes/migration_019.test.ts`, `backend/modulos/projetos.ts:168-172`
  - Arquivos: `banco/migrations/020_documento_paginas.sql` (novo), `testes/migration_020.test.ts` (novo), `backend/modulos/projetos.ts`, `testes/rotas_excluir_projeto.test.ts`
  - Teste primeiro: a migration cria a tabela e as colunas, e um projeto antigo com documento fica com 1 página, intervalo 1 a 1 e `seguir_documento` 1; excluir o projeto apaga as páginas e os episódios dele.
  - Feito quando: os dois testes verdes

- [x] 1.2 Extração por página, rótulos, intervalo e limites
  - Modelo: sonnet
  - Cobre: documento-historia, Numeração das páginas (os dois cenários), Recorte por páginas, Documento recusado (regras de limite); design D2 e D5
  - Ler antes: `backend/modulos/documento.ts:1-50`, `testes/documento.test.ts` (helper `montar_pdf`)
  - Arquivos: `backend/modulos/documento.ts`, `testes/documento.test.ts`
  - Teste primeiro: estender `montar_pdf` para N páginas e para rótulos (`/PageLabels`); `extrair_paginas` devolve `{ numero, rotulo, texto }[]`; o intervalo é resolvido por rótulo (com a regra da primeira ocorrência a partir do início) ou por posição; intervalo inválido, documento acima de 6.000.000 e recorte acima do limite do recorte dão erro com o total de páginas e a numeração.
  - Feito quando: `documento.test.ts` verde

- [x] 1.3 Divisão do recorte com as páginas de cada parte
  - Modelo: sonnet
  - Cobre: documento-historia, Divisão do documento em episódios (os três cenários); design D6
  - Ler antes: `backend/modulos/documento.ts:50-100`, `backend/modulos/enredo.ts:640-700` (chamada de `dividir_em_partes`), `testes/documento.test.ts`
  - Arquivos: `backend/modulos/documento.ts`, `backend/modulos/enredo.ts`, `testes/documento.test.ts`, `testes/enredo_documento.test.ts`
  - Teste primeiro: os três cenários; o enredo grava `pagina_inicio` e `pagina_fim` em cada episódio (lendo as páginas do intervalo em `documento_paginas`).
  - Feito quando: os dois testes verdes

- [x] 1.4 Rotas do documento: upload com intervalo e análise prévia
  - Modelo: sonnet
  - Cobre: documento-historia, Upload do documento (os três cenários), Documento recusado (os dois cenários), Recorte por páginas ("Intervalo inválido"), Análise prévia do documento; design D4 e D5
  - Ler antes: `backend/rotas/documento.ts`, `testes/rotas_documento.test.ts`, onde as rotas do documento são registradas em `backend/servidor.ts`
  - Arquivos: `backend/rotas/documento.ts`, `backend/servidor.ts` (só se a rota de análise precisar de registro próprio), `testes/rotas_documento.test.ts`, `testes/rotas_documento_analisar.test.ts` (novo)
  - Teste primeiro: os cenários pela rota, a gravação em transação (documento anterior intacto em cada 422), o `DELETE` limpando páginas e intervalo e a análise que não grava nada.
  - Feito quando: os dois testes verdes

- [x] 1.5 `seguir_documento` e páginas na leitura do projeto
  - Modelo: haiku
  - Cobre: projetos, Seguir o documento (os dois cenários) e Documento fora do PUT (os dois cenários)
  - Ler antes: `backend/contratos/esquema_projeto.ts`, `compartilhado/contratos/projeto.ts`, `backend/modulos/projetos.ts:40-130`, `testes/projetos_episodio.test.ts`
  - Arquivos: `backend/contratos/esquema_projeto.ts`, `compartilhado/contratos/projeto.ts`, `backend/modulos/projetos.ts`, `testes/projetos_documento.test.ts` (novo)
  - Teste primeiro: os cenários da spec; `seguir_documento` volta como booleano.
  - Feito quando: o teste novo e `testes/contratos_resposta.test.ts` verdes

- [x] 1.6 Leitura do documento aos poucos na fase 1
  - Modelo: sonnet
  - Cobre: documento-historia, Leitura do documento aos poucos (os três cenários); episodios, Plano de episódios ("Documento com mais de 20 episódios"); design D7 e D8
  - Ler antes: `backend/modulos/enredo.ts:488-760` (teto, prompt do plano com documento, `gerar_plano` e gravação), `backend/contratos/esquema_enredo.ts`, `testes/enredo_documento.test.ts`
  - Arquivos: `backend/modulos/enredo.ts`, `backend/contratos/esquema_enredo.ts`, `testes/enredo_leitura_lotes.test.ts` (novo), `testes/enredo_documento.test.ts`
  - Teste primeiro: os três cenários (lotes, resumo levado adiante, etapas do job, falha no 2º lote sem mexer no projeto), o teto de 300 com 422 e o resumo cortado em 3.000.
  - Feito quando: os dois testes e os demais testes de enredo verdes

- [x] 1.7 Prompts conforme `seguir_documento`
  - Modelo: haiku
  - Cobre: documento-historia, Prompts fiéis ao documento ("Prompt fiel ao documento", "Documento como inspiração"); design D9
  - Ler antes: o prompt de lote criado na 1.6 e `montar_prompt_bloco` em `backend/modulos/enredo.ts`, `testes/enredo_documento.test.ts`
  - Arquivos: `backend/modulos/enredo.ts`, `testes/enredo_documento.test.ts`
  - Teste primeiro: ligado, os textos da fase 2 iguais aos de hoje; desligado, lote e fase 2 com a permissão de adaptar e sem "não invente".
  - Feito quando: `enredo_documento.test.ts` verde

- [x] 1.8 Páginas na listagem de episódios
  - Modelo: haiku
  - Cobre: episodios, Listagem de episódios ("Páginas do episódio"); design D6
  - Ler antes: `backend/rotas/episodios.ts:19-70`, `testes/rotas_episodios.test.ts`
  - Arquivos: `backend/rotas/episodios.ts`, `testes/rotas_episodios.test.ts`
  - Teste primeiro: o cenário com rótulos ("17–23"), o de uma página só ("17") e `paginas` nulo sem documento.
  - Feito quando: o teste verde

- [x] 1.9 Conferência da narração completa do trecho
  - Modelo: sonnet
  - Cobre: documento-historia, Narração completa do trecho (os três cenários); design D11
  - Ler antes: `backend/modulos/enredo.ts` (geração de cenas do bloco e a nova tentativa, procure por "nova tentativa"), `backend/rotas/episodios.ts` (listagem), `banco/migrations/020_documento_paginas.sql`, `testes/enredo_documento.test.ts`
  - Arquivos: `banco/migrations/021_episodio_frases_faltando.sql` (novo), `backend/modulos/enredo.ts`, `backend/rotas/episodios.ts`, `testes/enredo_narracao.test.ts` (novo)
  - Teste primeiro: `frases_faltando` (frases presentes com diferenças de maiúsculas, espaços e aspas contam como presentes; frases de até 3 palavras não contam) e os três cenários da spec.
  - Feito quando: o teste novo e os demais testes de enredo verdes

## 2. Frontend

- [x] 2.1 API do cliente: análise, envio com intervalo e tipos
  - Modelo: haiku
  - Cobre: design D10 (cliente)
  - Ler antes: `frontend/src/api.ts:364-375` (enviar_documento), o tipo `EpisodioApi`, `testes/ui/store_fila.test.ts` (modelo de teste de URL com fetch mockado)
  - Arquivos: `frontend/src/api.ts`, `testes/ui/api_documento.test.ts` (novo)
  - Teste primeiro: `analisar_documento(arquivo)` chama `/api/documentos/analisar?nome=`; `enviar_documento(id, arquivo, { pagina_inicio, pagina_fim })` põe os dois na query (e nada sem eles); `EpisodioApi` tem `paginas`; o projeto tem `seguir_documento`.
  - Feito quando: o teste verde e o typecheck limpo

- [x] 2.2 Wizard: prévia do PDF, campos de página e "Seguir a história à risca"
  - Modelo: sonnet
  - Cobre: telas-projeto, Prévia do PDF no wizard ("Prévia do intervalo"), Páginas e modo do documento no wizard (os dois cenários), Criação com documento (os três cenários); design D10
  - Ler antes: `frontend/src/componentes/projeto/passo_ideia.vue`, `frontend/src/telas/novo_projeto.vue:85-165`, `testes/ui/passo_ideia.test.ts`, `testes/ui/novo_projeto.test.ts`
  - Arquivos: `frontend/src/componentes/projeto/passo_ideia.vue`, `frontend/src/telas/novo_projeto.vue`, `testes/ui/passo_ideia.test.ts`, `testes/ui/novo_projeto.test.ts`
  - Teste primeiro: os cenários automatizados, com a análise mockada.
  - Feito quando: os dois testes de UI verdes

- [x] 2.3 Páginas no card do episódio
  - Modelo: haiku
  - Cobre: telas-projeto, Páginas no card do episódio
  - Ler antes: `frontend/src/telas/projeto/etapa_roteiro.vue:165-200`, `testes/ui/etapa_roteiro_episodios.test.ts`
  - Arquivos: `frontend/src/telas/projeto/etapa_roteiro.vue`, `testes/ui/etapa_roteiro_episodios.test.ts`
  - Teste primeiro: o cenário da spec.
  - Feito quando: o teste verde

## 3. Verificação

- [x] 3.1 Suíte completa e conferência na tela
  - Modelo: sonnet
  - Cobre: os cenários de verificação na tela ("Documento vira vídeo", "Prévia na tela")
  - Passos: `npx vitest run` e `npm run typecheck` verdes; reiniciar o `npm run dev`; no Chrome, com um PDF que tenha capa e índice antes da página 1 (fornecido pelo usuário ou gerado localmente), conferir a prévia, criar o projeto com um intervalo curto, gerar o enredo e conferir os episódios e as páginas no Roteiro.
  - Feito quando: suíte e typecheck verdes e os dois cenários de tela conferidos
  - Resultado: 1355 testes e typecheck verdes. No Chrome, com um PDF de 7 páginas (rótulos i, ii, 1 a 5), a prévia mostrou "7 páginas · numeração do PDF", recusou a página "9" e, com "1" a "5", começou em "Na vila de Pedra Alta". O projeto gravou as posições 3 a 7; a leitura rodou em 1 lote; os episódios ficaram com "Páginas 1–3" e "Páginas 4–5". A primeira geração deixou um parágrafo do narrador só em imagens, o que levou à tarefa 1.9; depois dela, nenhuma cena ficou sem fala e o parágrafo foi narrado (episódio 1 sem frases de fora; episódio 2 com 1 desvio real).

## Workflow follow-up

- Arquivar a change com `/opsx:archive` depois da confirmação do usuário.
