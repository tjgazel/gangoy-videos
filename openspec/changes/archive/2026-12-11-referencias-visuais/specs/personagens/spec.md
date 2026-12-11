## ADDED Requirements

### Requirement: Referência visual na ficha
A API de personagens SHALL devolver, em cada ficha de qualquer tipo, o campo `referencia` com: se há referência aprovada, a URL dela (com versão para o cache), o índice aprovado, se está desatualizada, as candidatas da rodada atual (índice e URL) e se há candidatas sendo geradas. Ficha sem nada SHALL vir com `aprovada: false` e lista vazia. O campo SHALL ser só de leitura: a edição da ficha SHALL recusar `referencia` com 400.

#### Scenario: Ficha sem referência (teste automatizado)
- **WHEN** a lista de personagens de uma série nova é lida
- **THEN** cada ficha traz `referencia` com `aprovada: false`, URL nula e nenhuma candidata

#### Scenario: Edição não aceita o campo (teste automatizado)
- **WHEN** o `PATCH` da ficha envia `referencia`
- **THEN** a resposta é 400 citando o campo

### Requirement: Referência acompanha a ficha
A referência e as candidatas SHALL ficar presas ao id da ficha, não ao nome: renomear a ficha SHALL manter a referência aprovada e as candidatas, e as cenas SHALL continuar consultando a mesma referência pelo nome novo.

#### Scenario: Renomear mantém a referência (teste automatizado)
- **WHEN** a personagem "Ana", com referência aprovada e presente na cena 2, passa a se chamar "Ana Clara"
- **THEN** a ficha continua com a mesma referência aprovada, e a cena 2 consulta a referência da "Ana Clara"
