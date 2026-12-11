## ADDED Requirements

### Requirement: Jobs da série parados antes da exclusão
`DELETE /api/projetos/:id` SHALL cancelar os jobs `pendente` e `executando` da série e esperar até 10 s que os em execução cheguem a um estado final antes de apagar qualquer coisa. Se algum continuar em execução, a resposta SHALL ser 409 em pt-BR e nada SHALL ser apagado. A resposta de sucesso SHALL trazer `jobs_cancelados`.

#### Scenario: Jobs da série cancelados antes (teste automatizado)
- **WHEN** a série tem um job pendente e um em execução que obedece ao cancelamento, e recebe `DELETE`
- **THEN** os dois jobs terminam `interrompido` antes de a série sair do banco, e a resposta traz `jobs_cancelados: 2`

#### Scenario: Job que não para (teste automatizado)
- **WHEN** a série tem um job em execução que não termina em 10 s
- **THEN** a resposta é 409, e a série, a pasta e as vozes continuam

### Requirement: Vozes ficam e áudios saem na exclusão
A exclusão SHALL apagar a série com o que depende dela no banco e a pasta `projetos/<alias>`, levando os áudios gerados na série (falas e narração das cenas). A exclusão SHALL NOT apagar nenhuma voz de `vozes_locais`, nem as criadas para a série: essas SHALL ficar com `projeto_id` nulo e o arquivo de referência, se houver, no lugar. A resposta SHALL trazer `vozes_sem_dono` com os nomes delas.

#### Scenario: Voz da série fica sem dono (teste automatizado)
- **WHEN** a série tem uma voz própria usada pelo narrador e cenas com áudio gerado, e recebe `DELETE`
- **THEN** a voz continua em `vozes_locais` com `projeto_id` nulo, a pasta da série com os áudios não existe mais, e a resposta traz o nome da voz em `vozes_sem_dono`

#### Scenario: Outras vozes intactas (teste automatizado)
- **WHEN** uma série que usa uma voz padrão e uma voz do usuário é apagada
- **THEN** as duas vozes continuam iguais

### Requirement: Resumo do que a exclusão apaga
`GET /api/projetos/:id/exclusao` SHALL devolver, sem mudar nada, `titulo`, `canal_id`, `episodios` (quantidade), `audios` (quantidade de cenas com áudio gerado), `vozes_sem_dono` (nomes das vozes da série, que ficam sem dono) e `jobs_ativos` (quantidade). Série inexistente SHALL dar 404.

#### Scenario: Resumo antes de apagar (teste automatizado)
- **WHEN** a série tem 3 episódios, 2 cenas com áudio, 1 voz própria e 1 job pendente
- **THEN** o resumo traz `episodios: 3`, `audios: 2`, `vozes_sem_dono` com o nome da voz e `jobs_ativos: 1`, e o job segue pendente e a voz segue da série
