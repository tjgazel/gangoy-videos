## MODIFIED Requirements

### Requirement: Plano de episódios
Sem documento, a fase 1 SHALL devolver `episodios[]`, de 1 a 20 itens, cada um com `titulo`, `resumo` e `momentos` (2 a 8 frases curtas, uma por bloco de cerca de 1,5 min). Com documento, o número de episódios SHALL ser o número de partes do recorte, até 300. O app SHALL gravar os episódios na tabela `episodios`, com `numero` de 1 a N, e SHALL substituir os anteriores. Projeto sem linhas em `episodios` SHALL ser tratado como um episódio só, de número 1 e sem título.

#### Scenario: Plano gravado (teste automatizado)
- **WHEN** um Ollama fake devolve, na fase 1, 3 episódios com título, resumo e 4 momentos cada
- **THEN** a tabela `episodios` do projeto tem os números 1, 2 e 3, com os títulos, resumos e 4 blocos cada, e as cenas anteriores foram apagadas

#### Scenario: Plano fora do limite (teste automatizado)
- **WHEN** sem documento, a fase 1 devolve 0 ou 21 episódios
- **THEN** o job termina em `erro`, com `mensagem` em pt-BR, e o projeto mantém o enredo, os episódios e as cenas anteriores

#### Scenario: Documento com mais de 20 episódios (teste automatizado)
- **WHEN** um recorte é dividido em 25 partes e o Ollama fake responde a todos os lotes
- **THEN** o projeto fica com 25 episódios, sem erro

### Requirement: Listagem de episódios
`GET /api/projetos/:id/episodios` SHALL devolver `episodios[]` em ordem de número. Cada item SHALL ter `numero`, `titulo`, `resumo`, `cenas` (quantidade), `duracao_s` (soma das cenas), `estado` (`pendente`, `andamento`, `pronto` ou `erro`, pelo último job `enredo:<id>:ep_<n>_b<k>` do episódio), `motivo` quando houver erro, e `paginas`: o intervalo de origem na numeração do documento (rótulos, se houver), como "17–23" ou "17" (nulo sem documento). Projeto sem plano SHALL devolver um item, de número 1, com as cenas existentes.

#### Scenario: Estado por episódio (teste automatizado)
- **WHEN** o episódio 1 está gerado e o job do episódio 2 falhou
- **THEN** a listagem traz o episódio 1 `pronto`, com cenas e duração, e o episódio 2 em `erro`, com `motivo`

#### Scenario: Páginas do episódio (teste automatizado)
- **WHEN** um projeto com um PDF de rótulos "i", "ii", "1", "2"… tem o episódio 2 vindo das posições 19 a 25
- **THEN** a listagem traz o episódio 2 com `paginas` "17–23"; e num episódio de uma página só, `paginas` é só o número
