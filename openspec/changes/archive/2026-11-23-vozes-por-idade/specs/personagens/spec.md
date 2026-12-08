# Spec Delta

## MODIFIED Requirements

### Requirement: Voz automática do personagem do enredo
Todo personagem criado ou completado pelo enredo que esteja sem voz SHALL receber uma voz pela regra de voz por gênero e faixa etária; com o banco de vozes vazio, SHALL ficar sem voz.

#### Scenario: Personagem novo com voz do gênero (teste automatizado)
- **WHEN** o enredo cria o personagem masculino "Rui" e o banco tem `pf_dora` e `pm_alex`
- **THEN** "Rui" é criado com `voz: "pm_alex"`; com o banco vazio, é criado sem voz

#### Scenario: Criança do enredo com voz infantil (teste automatizado)
- **WHEN** o enredo cria o personagem masculino "Léo" com `faixa_etaria: "crianca"` e o banco tem `pm_alex` e `pm_alex@tom+3`
- **THEN** "Léo" é criado com `voz: "pm_alex@tom+3"`

## ADDED Requirements

### Requirement: Faixa etária do personagem
A ficha de tipo `personagem` SHALL ter `faixa_etaria` (`crianca`, `adulto`, `idoso` ou nula, tratada como adulto). A API de personagens SHALL devolvê-la e aceitá-la na criação e na edição; objetos e cenários SHALL ficar sem faixa. Mudar a faixa SHALL não trocar a voz já escolhida.

#### Scenario: Fichas existentes sem faixa (teste automatizado)
- **WHEN** a migration roda num banco com personagens cadastrados
- **THEN** todos ficam com `faixa_etaria` nula e com a voz que tinham

#### Scenario: Editar a faixa (teste automatizado)
- **WHEN** o cliente edita o personagem "Léo" com `faixa_etaria: "crianca"`
- **THEN** a resposta traz a faixa nova e a voz continua a mesma
