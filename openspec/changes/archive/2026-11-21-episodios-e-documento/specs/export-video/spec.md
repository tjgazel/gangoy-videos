# Spec Delta

## ADDED Requirements

### Requirement: Exportação por episódio
Com mais de um episódio, o job `exportar` SHALL costurar só as cenas do episódio pedido, em ordem, com as mesmas regras de áudio, silêncio e corte da exportação existente. O resultado SHALL ser gravado em `projetos/<alias>/video_final_ep<n>.mp4`, com os metadados em `video_final_ep<n>.json`, e a `referencia` do job SHALL ser `export:<projeto_id>:ep_<n>`. Projeto com um episódio só SHALL manter `video_final.mp4` e a `referencia` `export:<projeto_id>:final`.

#### Scenario: Dois episódios, dois arquivos (teste automatizado)
- **WHEN** um projeto com os episódios 1 (cenas 1 e 2) e 2 (cena 3) exporta o episódio 2
- **THEN** só `video_final_ep2.mp4` é criado, com o clipe da cena 3, e o job tem a referência `export:<id>:ep_2`

#### Scenario: Um episódio só (teste automatizado)
- **WHEN** um projeto sem plano de episódios exporta sem `episodio`
- **THEN** o resultado é `video_final.mp4`, como antes desta change

### Requirement: Pedido e estado da exportação por episódio
`POST /api/exportar/:id` SHALL aceitar `{ episodio }`:
- a validação de arquivos faltantes (422 com `problemas`) SHALL olhar só as cenas do episódio;
- sem `episodio`, num projeto com vários episódios, SHALL responder 422 pedindo o episódio.

`GET /api/projetos/:id/montagem` SHALL devolver `episodios[]` com `numero`, `titulo`, `cenas`, `duracao_s` e `final` (url, existe, desatualizado) de cada episódio.

#### Scenario: Episódio incompleto (teste automatizado)
- **WHEN** falta o `video.mp4` de uma cena do episódio 1 e o pedido é para o episódio 2, que está completo
- **THEN** o episódio 2 é enfileirado; o pedido para o episódio 1 dá 422 citando só a cena faltante dele
