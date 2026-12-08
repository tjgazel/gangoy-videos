# Proposal

## Why

O Kokoro instalado traz 54 vozes, mas só três são de português: `pf_dora` (feminina), `pm_alex`
e `pm_santa`. O rodízio por gênero (`escolher_voz` em `backend/modulos/voz.ts`) só usa as vozes
com prefixo `p`. Com isso, toda personagem feminina recebe `pf_dora`, que também é a voz padrão
do narrador. No teste de "A chave do moinho (vozes)", Bia, Lurdes e o narrador soaram iguais. Com
mais de dois homens, o mesmo acontece com as vozes masculinas.

A ponte `ferramentas/tts/sintetizar.py` já fonemiza qualquer voz em `pt-br` pelo espeak, e cada
voz é um vetor de estilo `float32`. Misturar vozes que já estão no disco cria timbres novos que
continuam falando português, sem baixar nada.

## What Changes

- **Vozes misturadas:** um id como `pf_dora:60+if_sara:40` passa a ser uma voz válida. A ponte
  faz a média ponderada dos estilos antes de sintetizar.
- **Catálogo de vozes derivadas:** uma lista fixa no backend, com nome amigável, de pelo menos
  três vozes femininas e duas masculinas em português. `GET /api/vozes` inclui as vozes do
  catálogo cujos componentes existem no disco. Os pesos finais são escolhidos de ouvido, numa
  tarefa manual.
- **Narrador fora do rodízio:** na escolha automática, a voz do narrador do projeto só vai para
  um personagem quando não sobra outra voz do mesmo gênero.
- **Prévia de voz no seletor:** todo seletor de voz (etapa Voz e card do personagem) ganha um
  play em cada opção da lista e um botão "Ouvir" para a voz selecionada, com uma frase curta.

## Capabilities

### New Capabilities
- Nenhuma.

### Modified Capabilities
- `voz-tts`: lista de vozes com o catálogo, rodízio que evita a voz do narrador, síntese de voz
  misturada e prévia de voz.
- `telas-projeto`: botão de prévia no seletor de voz do personagem.

## Impact

`ferramentas/tts/sintetizar.py`, `backend/modulos/servico_tts.ts`, `backend/modulos/voz.ts`,
`backend/modulos/enredo.ts` (`gravar_cast`), `backend/rotas/voz.ts`, `frontend/src/api.ts`,
`frontend/src/componentes/voz/seletor_voz.vue` (novo), `voz_config.vue` e `card_personagem.vue`. Não há migration nem download.

## Fora do escopo

- Baixar vozes ou modelos novos de TTS.
- Trocar a voz de personagens que já existem: a tela Personagens já permite fazer isso.
- Velocidade ou entonação por personagem.
- Editor de mistura na interface: o usuário escolhe uma voz do catálogo, não monta os pesos.
