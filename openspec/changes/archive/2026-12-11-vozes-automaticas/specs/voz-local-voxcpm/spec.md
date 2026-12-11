# Spec Delta

## MODIFIED Requirements

### Requirement: Idioma da voz
Cada voz SHALL ter um idioma `pt`, `en` ou nenhum. Voz padrão SHALL ter o idioma do seu conjunto; voz criada pelo usuário SHALL ficar sem idioma; voz gerada para uma série SHALL ter o idioma do canal dela. Uma voz SHALL servir a uma série quando o idioma dela é o do canal da série ou quando ela não tem idioma; série sem canal conta como `pt`. A voz de uma série SHALL servir só à série dona: SHALL NOT entrar na escolha automática nem aparecer no seletor de voz de outra série, e a escolha manual dela em outra série SHALL ser recusada.

#### Scenario: Conjunto do canal em inglês (teste automatizado)
- **WHEN** as vozes disponíveis para uma série de canal `en` são pedidas num workspace com as 52 vozes padrão e uma voz do usuário
- **THEN** a lista traz as 26 vozes `padrao-en_*` e a voz do usuário, e nenhuma voz do conjunto `pt`

#### Scenario: Voz da série fora das outras séries (teste automatizado)
- **WHEN** a série A tem uma voz gerada e as vozes disponíveis para a série B, do mesmo canal, são pedidas
- **THEN** a lista de B não traz a voz de A, e a lista de A traz

#### Scenario: Escolha manual em outra série recusada (teste automatizado)
- **WHEN** o usuário tenta salvar a voz da série A num personagem da série B
- **THEN** a resposta é um erro em pt-BR e o personagem não muda

#### Scenario: Catálogo informa a série dona (teste automatizado)
- **WHEN** o catálogo de vozes é listado
- **THEN** a voz gerada traz a série dona, e as vozes padrão e do usuário vêm sem série
