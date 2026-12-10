## ADDED Requirements

### Requirement: Tipos de ficha
Cada ficha do projeto SHALL ter um tipo: `personagem` (padrão), `objeto` ou `cenario`. Objetos e cenários SHALL ter nome, `descricao_visual`, `descricao_visual_en`, seed e origem, sem gênero nem voz. O nome SHALL ser único no projeto entre todos os tipos. A API de personagens SHALL devolver o tipo e aceitá-lo na criação.

#### Scenario: Criar objeto pela API (teste automatizado)
- **WHEN** o cliente cria a ficha "Ovo" com tipo `objeto` e visual
- **THEN** a resposta traz o tipo `objeto`, sem gênero nem voz, e o objeto não entra na escolha automática de voz

#### Scenario: Nome repetido entre tipos (teste automatizado)
- **WHEN** já existe o personagem "Léo" e o cliente cria o cenário "Léo"
- **THEN** a API responde 409 citando o nome repetido

### Requirement: Faixa etária da ficha de personagem
A ficha de tipo `personagem` SHALL ter `faixa_etaria` (`crianca`, `adulto`, `idoso` ou nula, tratada como adulto). A API de personagens SHALL devolvê-la e aceitá-la na criação e na edição; objetos e cenários SHALL ficar sem faixa. Mudar a faixa SHALL não trocar a voz já escolhida.

#### Scenario: Editar a faixa (teste automatizado)
- **WHEN** o cliente edita o personagem "Léo" com `faixa_etaria: "crianca"`
- **THEN** a resposta traz a faixa nova e a voz continua a mesma

## REMOVED Requirements

### Requirement: Fichas de objetos e cenários
**Reason**: O texto citava migrações antigas, que deixam de existir com o esquema único `001_esquema.sql`; o comportamento continua no requisito "Tipos de ficha".
**Migration**: Nenhuma; um banco das migrações antigas é guardado ao lado e trocado por um novo (requisito "Banco antigo guardado" de `esquema-banco`).

### Requirement: Faixa etária do personagem
**Reason**: O texto citava migrações antigas, que deixam de existir com o esquema único `001_esquema.sql`; o comportamento continua no requisito "Faixa etária da ficha de personagem".
**Migration**: Nenhuma; um banco das migrações antigas é guardado ao lado e trocado por um novo (requisito "Banco antigo guardado" de `esquema-banco`).
