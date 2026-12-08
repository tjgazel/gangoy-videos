## Context

O job `gerar_enredo` (em `job_enredo.ts`) chama `gerar_plano` e, no sucesso, enfileira o bloco 1 do episódio 1. `gerar_cenas_bloco` devolve `proximo` (o bloco seguinte, ou o bloco 1 do episódio seguinte), e o job do bloco enfileira esse próximo, o que gera todos os episódios em cadeia. A rota `gerar-enredo/episodio/:n` apaga as cenas dos episódios `>= n` e recomeça a cadeia em `n`. As pastas de mídia (`projetos/<alias>/cena_<ordem>`) usam a `ordem` da cena. A etapa Roteiro (`etapa_roteiro.vue`) só lista os episódios, sem edição.

## Decisions

**D1 · Aprovação numa coluna.** A migration `022_plano_aprovado` cria `projetos.plano_aprovado_em INTEGER` e preenche com `atualizado_em` os projetos que já têm cenas, para eles continuarem funcionando como antes. `gerar_plano` zera o campo na mesma transação em que grava o plano.

**D2 · A cadeia para no fim do episódio.** `gerar_cenas_bloco` passa a devolver `proximo = null` depois do último bloco do episódio, em vez do bloco 1 do episódio seguinte. O job de enredo deixa de enfileirar o episódio 1. Quem enfileira um episódio são só a aprovação (episódio 1) e a rota de gerar um episódio.

**D3 · Gerar um episódio mantém a regra de apagar os seguintes.** Para a `ordem` das cenas continuar contínua e casada com as pastas de mídia, gerar (ou regerar) o episódio `n` apaga as cenas dos episódios `>= n`, como hoje; a diferença é que só o episódio `n` é enfileirado. A rota recusa (409) quando o plano não está aprovado ou quando `n > 1` e o episódio `n − 1` não tem cenas. Descartado renumerar as cenas depois de regerar um episódio do meio: exigiria renomear as pastas de mídia de todas as cenas seguintes.

**D4 · Edição do plano por substituição.** `PUT /api/projetos/:id/plano` recebe o plano inteiro (enredo e episódios) e grava numa transação. Para cada episódio, atualiza título e resumo; sem documento, os momentos viram os blocos (`episodios.blocos`), como na fase 1. Com documento, `texto_fonte`, páginas e blocos não mudam. Acrescentar ou remover episódios só é aceito sem documento e antes da aprovação; aí a tabela é refeita com os números de 1 a N, e os episódios novos ganham os blocos dos momentos informados. Descartado salvar campo a campo: a tela tem um botão "Salvar plano", e a gravação inteira evita estados parciais.

**D5 · Instrução de ajuste.** O corpo de `POST gerar-enredo` aceita `instrucao`, guardada nos `parametros` do job e passada a `gerar_plano`, que a acrescenta aos dois prompts de plano (sem documento e no lote com documento) como "Ajuste pedido pelo usuário: …". Não é guardada no projeto: vale só para aquela geração.

**D6 · Pipeline.** `estado_roteiro` ganha um caso antes do "pronta/pendente": se o projeto tem episódios e `plano_aprovado_em` é nulo, a etapa fica `pendente` com o motivo da aprovação. As etapas seguintes já dependem de haver cenas, então ficam bloqueadas naturalmente.

**D7 · Tela.** Um componente novo, `plano_roteiro.vue`, recebe o plano (enredo e episódios), guarda uma cópia local editável, sabe se há edições não salvas e emite `salvar` e `aprovar`. `etapa_roteiro.vue` usa esse componente antes da aprovação e, depois, mostra os cards com os botões por episódio; o resumo geral continua editável depois da aprovação, pelo mesmo componente, sem a parte de acrescentar e remover. O aviso ao sair usa `onBeforeRouteLeave` com `confirm` do Vuetify (diálogo próprio), não o `window.confirm`.

**D8 · Listagem.** `GET /episodios` passa a trazer `plano_aprovado` e `momentos` (os blocos, sem documento; lista vazia com documento), para a tela montar a revisão sem outra chamada.

## Risks / Trade-offs

- Regerar o episódio 1 de um projeto com 5 episódios gerados apaga os outros 4. A tela avisa antes, mas é uma perda grande; a alternativa (renumerar cenas e pastas) fica para quando houver necessidade real.
- Quem já usava o app passa a precisar clicar em "Gerar este episódio" para cada episódio. É a intenção (revisar antes de gastar GPU), mas muda o hábito.
- O plano gerado com documento continua com a lista de episódios fixa (as partes do texto). Mudar a divisão exige gerar o plano de novo com outro intervalo ou outro tamanho de episódio.
