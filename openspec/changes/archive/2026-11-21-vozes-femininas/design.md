# Design

## Context

- `ferramentas/tts/sintetizar.py` lê `pesos/voices/<voz>.bin` como um estilo `(N, 1, 256)` em
  `float32` (`_carregar_voz`, l.84) e chama `motor.create(..., lang="pt-br")` (l.119). O idioma
  não depende da voz.
- `_vozes` (l.188) lista todos os `.bin`, de todos os idiomas. `escolher_voz` (`voz.ts`) filtra
  os ids com prefixo `p`, e `genero_da_voz` lê o 2º caractere do id.
- `gravar_cast` (`enredo.ts:351`) faz o rodízio sem saber qual é a voz do narrador.
- Nenhuma tela permite ouvir uma voz antes de sintetizar as cenas.

## Decisions

**D1. Formato do id misturado.** `id:peso+id:peso`, com pesos inteiros (por exemplo
`pf_dora:60+if_sara:40`). O primeiro componente define o gênero, e por isso `genero_da_voz` e o
filtro de prefixo `p` continuam valendo sem mudança. O id nunca vira nome de arquivo.
- A ponte separa os componentes por `+` e `:`, valida cada nome com a regra de `basename` que já
  existe, carrega os `.bin` e faz `soma(peso_i × estilo_i) / soma(pesos)`. Todos os estilos têm o
  mesmo formato `(N, 1, 256)`.
- Um id sem `:` e sem `+` é tratado como hoje.

**D2. Catálogo no backend.** O novo `backend/modulos/vozes_derivadas.ts` exporta
`VOZES_DERIVADAS: { id, nome }[]`, com pelo menos três femininas e duas masculinas.
- `listar_vozes` acrescenta, depois das vozes do motor, as entradas cujos componentes estão todos
  na lista.
- O catálogo inicial usa uma voz pt como componente principal (60% ou mais) e uma estrangeira do
  mesmo gênero como secundária, para manter a pronúncia. Os candidatos femininos secundários são
  `if_sara`, `ef_dora`, `af_heart` e `bf_emma`; os masculinos, `im_nicola` e `em_alex`.
- Os pesos finais saem da tarefa manual de audição. Até lá, ficam os pesos 60/40.

**D3. Narrador fora do rodízio.** `escolher_voz(vozes, genero, em_uso, voz_narrador?)` tira
`voz_narrador` dos candidatos do gênero quando sobra outro. `gravar_cast` recebe
`projeto.voz_narrador` de quem o chama (são três chamadas, que já leem o projeto).

**D4. Prévia.** `POST /api/vozes/previa { voz }` sintetiza a frase fixa "Olá! Esta é a minha voz
para contar a história." em `<workspace>/.tmp/previa_voz.wav`, sobrescrito a cada pedido, e
devolve o arquivo com `res.sendFile`. Hoje o contexto da rota (`backend/rotas/voz.ts:19`) tem
`listar_vozes` e `resolver_workspace`, mas não tem o TTS. Ele ganha `sintetizar_previa?:
FuncaoSintetizar`, que por padrão é o TTS real, e os testes passam um falso.

**D5. Seletor de voz com prévia.** Um componente novo, `frontend/src/componentes/voz/seletor_voz.vue`,
envolve o `v-select`:
- o slot `item` põe um botão de play em cada opção, com `@click.stop` e `@mousedown.stop`, para não
  selecionar a opção nem fechar a lista;
- o slot `append` põe o botão "Ouvir" da voz selecionada.

As prévias ficam num cache de módulo, em `previa_voz.ts` (`Map<id, url>`, com `URL.createObjectURL`) e um único `Audio`
é compartilhado: tocar uma prévia pausa a anterior. O componente substitui os três `v-select` de
voz: dois em `voz_config.vue:100-128` e um em `card_personagem.vue:131`. No front, `api.ts` ganha `previa_voz(voz): Promise<Blob>`,
e o card toca o resultado com `new Audio(URL.createObjectURL(blob))`.

## Alternativas descartadas

- **Usar vozes estrangeiras puras em pt:** a fonemização é pt, mas a prosódia do falante é de
  outro idioma, e o sotaque fica forte. Elas entram só como componente secundário.
- **Velocidade diferente por personagem:** muda pouco o timbre e soa artificial.
- **Baixar vozes pt de outros motores:** exige download e um motor novo.

## Risks / Trade-offs

- **A mistura pode soar parecida com `pf_dora`:** a tarefa manual compara as amostras e ajusta os
  pesos. Se nenhuma mistura soar distinta, o catálogo fica só com as que passarem.
- **Ids misturados em projetos copiados para máquinas sem a voz secundária:** a síntese devolve o
  erro de componente ausente, com a sugestão de escolher outra voz.

**D6. Filtro por gênero e ordem.** Uma função pura, `vozes_do_seletor(vozes, genero, selecionada)`
em `frontend/src/componentes/voz/ordem_vozes.ts`, faz o filtro e a ordem. O `seletor_voz` ganha a
prop `genero` e aplica a função nas `items`. O card passa o `genero` local (o do seletor de gênero),
e a etapa Voz passa o `genero` de cada personagem; o seletor do narrador não passa gênero.
A voz selecionada de outro gênero continua na lista para o campo não ficar vazio.

**D7. Etiqueta de origem.** `origem_da_voz(id)` em `ordem_vozes.ts` devolve `{ texto, tipo }`, com
`tipo` `original`, `mistura` ou `estrangeira`. O slot `item` do `seletor_voz` mostra um `v-chip`
pequeno (`data-testid="origem-voz"`) antes do play, com cor por tipo: as vozes pt em destaque, as
misturas em tom secundário e as estrangeiras em cinza.
