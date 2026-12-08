# Tasks

> Uma tarefa por vez, teste primeiro. Os testes nunca chamam o Kokoro real, o Ollama real nem o
> workspace real. "Modelo" é o subagente sugerido.

## 1. Síntese misturada

- [x] 1.1 Voz misturada na ponte Python
  - Modelo: sonnet
  - Cobre: voz-tts, Síntese com voz misturada
  - Ler antes: design D1, `ferramentas/tts/sintetizar.py:84-120`, `testes/pytest/test_sintetizar.py`
  - Arquivos: `ferramentas/tts/sintetizar.py`, `testes/pytest/test_sintetizar.py`
  - Teste primeiro: "Média ponderada dos estilos" (com `.bin` falsos numa pasta temporária e o
    motor substituído), "Componente ausente", peso zero ou não numérico, e id simples igual ao de hoje.
  - Feito quando: o pytest da ponte verde

## 2. Catálogo e rodízio

- [x] 2.1 Catálogo de vozes derivadas na listagem
  - Modelo: haiku
  - Cobre: voz-tts, Lista de vozes disponíveis
  - Ler antes: design D2, `listar_vozes` em `backend/modulos/servico_tts.ts:123`
  - Arquivos: `backend/modulos/vozes_derivadas.ts` (novo), `backend/modulos/servico_tts.ts`, `testes/servico_tts.test.ts`
  - Teste primeiro: "Catálogo só com componentes presentes"; motor ausente continua dando lista vazia.
  - Feito quando: `testes/servico_tts.test.ts` e `testes/rotas_voz*.test.ts` verdes

- [x] 2.2 Narrador fora do rodízio
  - Modelo: sonnet
  - Cobre: voz-tts, Voz por gênero em round-robin; personagens, Voz automática do personagem do enredo (sem mudança de texto)
  - Ler antes: design D3, `escolher_voz` em `backend/modulos/voz.ts`, `gravar_cast` e as três chamadas em `backend/modulos/enredo.ts`
  - Arquivos: `backend/modulos/voz.ts`, `backend/modulos/enredo.ts`, `testes/voz_round_robin.test.ts`, `testes/enredo_elenco.test.ts`
  - Teste primeiro: "Narrador fora do rodízio" em `escolher_voz` e, no enredo, um projeto com
    narrador `pf_dora` cria uma personagem feminina com a primeira voz derivada.
  - Feito quando: `testes/voz*.test.ts` e `testes/enredo*.test.ts` verdes

## 3. Prévia

- [x] 3.1 Rota de prévia de voz
  - Modelo: sonnet
  - Cobre: voz-tts, Prévia de voz
  - Ler antes: design D4, `backend/rotas/voz.ts`, `testes/rotas_voz.test.ts`
  - Arquivos: `backend/rotas/voz.ts`, `testes/rotas_voz_previa.test.ts` (novo) e, se o default não bastar, o arquivo que monta o contexto das rotas
  - Teste primeiro: "Prévia sintetizada" e "Prévia com falha"; `voz` vazia dá 400.
  - Feito quando: os testes de rotas de voz verdes

- [x] 3.2 Componente `seletor_voz` com prévia
  - Modelo: sonnet
  - Cobre: telas-projeto, Prévia de voz no seletor e Reprodução da prévia (cenários automatizados)
  - Ler antes: design D5, `frontend/src/componentes/voz/voz_config.vue:99-129`, `frontend/src/api.ts`
  - Arquivos: `frontend/src/api.ts`, `frontend/src/componentes/voz/seletor_voz.vue` (novo), `testes/ui/seletor_voz.test.ts` (novo)
  - Teste primeiro: "Ouvir uma opção da lista", "Sem voz" e "Cache da prévia",
    com a API, o `Audio` e o `URL.createObjectURL` falsos.
  - Feito quando: `testes/ui/seletor_voz.test.ts` verde

- [x] 3.3 Seletor com prévia na etapa Voz e no card do personagem
  - Modelo: haiku
  - Cobre: telas-projeto, Prévia de voz no seletor (uso nas telas)
  - Ler antes: design D5, `testes/ui/voz_config*.test.ts` e `testes/ui/card_personagem.test.ts`
  - Arquivos: `frontend/src/componentes/voz/voz_config.vue`, `frontend/src/componentes/projeto/card_personagem.vue`, e os testes dessas telas
  - Teste primeiro: as telas renderizam o `seletor_voz` com os mesmos `data-testid` de hoje, e trocar a voz continua emitindo o mesmo evento. No card, ouvir a prévia não marca o card como alterado (o "Salvar" continua desabilitado).
  - Conferir com `grep` que não sobrou nenhum `v-select` de voz fora do `seletor_voz`.
  - Feito quando: os testes de UI de voz e de personagem verdes

- [x] 3.4 Lista de vozes por gênero e idioma
  - Modelo: haiku
  - Cobre: telas-projeto, Lista de vozes por gênero e idioma
  - Ler antes: design D6, `frontend/src/componentes/voz/seletor_voz.vue`, `vozes_ordenadas` em `card_personagem.vue`
  - Arquivos: `frontend/src/componentes/voz/ordem_vozes.ts` (novo), `seletor_voz.vue`, `voz_config.vue`, `card_personagem.vue`, `testes/ui/seletor_voz.test.ts`
  - Teste primeiro: "Filtro e ordem" na função pura e "Gênero trocado no card".
  - Feito quando: os testes de UI de voz e de personagem verdes

- [x] 3.5 Etiqueta de origem da voz
  - Modelo: haiku
  - Cobre: telas-projeto, Origem da voz no seletor
  - Ler antes: design D7
  - Arquivos: `frontend/src/componentes/voz/ordem_vozes.ts`, `seletor_voz.vue`, `testes/ui/ordem_vozes.test.ts`, `testes/ui/seletor_voz.test.ts`
  - Teste primeiro: "Etiquetas por origem" na função e o chip na opção aberta.
  - Feito quando: os testes de UI de voz verdes

## 4. Verificação

- [x] 4.1 [MANUAL] Audição e pesos do catálogo
  - Roteiro: com o app rodando, o usuário abre um seletor de voz na etapa Voz, ouve pelo play da
    lista cada voz do catálogo e `pf_dora`, e escolhe de ouvido quais ficam e com que pesos. Gravar a escolha em `vozes_derivadas.ts`
    e o resultado aqui.
  - Feito quando: o catálogo tem pelo menos três femininas distintas de `pf_dora`, aprovadas pelo usuário
  - Resultado (2026-11-21): o usuário ouviu as misturas no seletor e aprovou todas, com os pesos
    60/40: Dora Sara, Dora Clara, Dora Heart, Dora Emma, Alex Nicola e Santa Alex.

- [x] 4.2 Suíte, typecheck e specs
  - Modelo: haiku
  - Feito quando: `npm test`, o pytest da ponte e `npm run typecheck` verdes, e `openspec validate vozes-femininas --strict` válido

- [x] 4.3 [MANUAL] Projeto com o Ollama real
  - Roteiro: criar um projeto com o `.md` de teste em "Uma voz por personagem", gerar o enredo e as
    vozes; Bia, Lurdes e o narrador soam diferentes, e a síntese das vozes misturadas não falha.
  - Resultado (2026-11-21, gemma4:26b-a4b-it-qat, projeto "A chave do moinho (vozes femininas)"):
    o enredo gerou 41 cenas e o rodízio deu Bia `pf_dora:60+if_sara:40` (Dora Sara), Lurdes
    `pf_dora:60+ef_dora:40` (Dora Clara), Tonico `pm_alex` e Davi `pm_santa`, com o narrador em
    `pf_dora`. As 41 vozes sintetizaram sem falha, e as 6 falas de personagem saíram sem rubrica.
