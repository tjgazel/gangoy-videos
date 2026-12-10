## ADDED Requirements

### Requirement: Série criada com cópia do formato
Criar um projeto SHALL exigir `formato_id` (um pronto ou um formato da biblioteca). O servidor SHALL copiar os `dados` e as `origem_campos` do formato para `formato` do projeto e gravar o id em `formato_origem_id`. Criar sem `formato_id` SHALL dar 400, e com um formato inexistente, 404. A leitura do projeto SHALL trazer `formato` e `formato_origem_id`.

#### Scenario: Criar com formato (teste automatizado)
- **WHEN** um projeto é criado com `formato_id` `pronto:documental` e outro sem `formato_id`
- **THEN** o primeiro volta com `formato.dados.falas` `so_narrador`, `formato.dados.forma.duracao_min` 8 e `formato_origem_id` `pronto:documental`, e o segundo recebe 400

#### Scenario: Formato inexistente (teste automatizado)
- **WHEN** um projeto é criado com `formato_id` de um formato que não existe
- **THEN** a resposta é 404 com mensagem em pt-BR, e nenhum projeto é criado

### Requirement: Formato da série editado ou recarregado
O PUT do projeto SHALL aceitar `formato` (dados completos, validados pela regra do conteúdo do formato, com a origem dos campos alterados virando `voce`) ou `recarregar_formato_id`, que copia de novo um formato e troca `formato_origem_id`. Os dois juntos ou dados inválidos SHALL dar 400. Um PUT sem os dois SHALL manter o formato atual.

#### Scenario: Editar a cópia (teste automatizado)
- **WHEN** um PUT manda o formato da série com `forma.ppm` 170
- **THEN** a série passa a ter ppm 170 com origem `voce`, e o formato da biblioteca de origem não muda

#### Scenario: Recarregar de outro formato (teste automatizado)
- **WHEN** um PUT manda `recarregar_formato_id` `pronto:lista` numa série criada com Ficção
- **THEN** a série passa a ter os dados de Lista e `formato_origem_id` `pronto:lista`; um PUT seguinte sem campo de formato mantém esses dados

#### Scenario: Formato inválido no PUT (teste automatizado)
- **WHEN** um PUT manda `formato` com `forma.duracao_min` 11, ou `formato` junto com `recarregar_formato_id`
- **THEN** a resposta é 400 no formato de erro padrão, e o formato da série não muda

### Requirement: Total de cenas sem teto
`num_cenas` SHALL aceitar qualquer total maior ou igual a 0, sem o teto antigo de 30.

#### Scenario: Mais de 30 cenas (teste automatizado)
- **WHEN** um projeto recebe 45 cenas
- **THEN** `num_cenas` vale 45, sem erro

## REMOVED Requirements

### Requirement: Máximo de minutos por episódio
**Reason**: A duração do episódio passa a ser `formato.dados.forma.duracao_min` da cópia do formato na série; `max_min_episodio` sai do contrato e do banco.
**Migration**: Envie `formato_id` na criação e edite a duração pelo `formato` no PUT; a regra de `num_cenas` sem teto continua no requisito "Total de cenas sem teto". No banco em uso, a migração `003_formatos.sql` dá a cada série a cópia do pronto Ficção com personagens, com `duracao_min` igual ao `max_min_episodio` antigo (spec `esquema-banco`).
