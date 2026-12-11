# Spec Delta

## ADDED Requirements

### Requirement: Altura alvo do perfil
Quando o pedido de checagem informa uma faixa de altura alvo, o item `altura` SHALL comparar a altura medida com essa faixa, no lugar da faixa do gênero e da idade, e o motivo do alerta SHALL dizer se a voz ficou grave ou aguda demais para o perfil. A faixa alvo SHALL ser a altura de referência mais ou menos 3 semitons, limitada à faixa do gênero e da idade; sem altura de referência, ou sem cruzamento entre as duas, vale a faixa do gênero e da idade.

#### Scenario: Fora do alvo, dentro do gênero (teste automatizado)
- **WHEN** a faixa alvo é de 101 a 143 Hz e a voz de um homem adulto mede 170 Hz
- **THEN** `altura` fica `alerta`, com o motivo "aguda demais para o perfil" e o valor medido

#### Scenario: Faixa alvo calculada (teste automatizado)
- **WHEN** a altura de referência é 120 Hz, de um homem adulto, e depois 80 Hz
- **THEN** a faixa alvo é de 101 a 143 Hz no primeiro caso e de 75 a 95 Hz no segundo

#### Scenario: Sem altura de referência (teste automatizado)
- **WHEN** o perfil não tem altura medida e o gênero é `feminino` adulto
- **THEN** a faixa usada é a do gênero e da idade, de 150 a 280 Hz

### Requirement: Timbres a evitar
Quando o pedido de checagem informa timbres a evitar, cada um com nome e medidas, o item `semelhanca` SHALL comparar a voz também com eles, além das vozes da série, pelo mesmo limite de 0,70. Semelhança igual ou maior com algum deles SHALL deixar o item em `alerta`, citando o nome. Timbre a evitar sem medidas SHALL ser ignorado.

#### Scenario: Parecida com o narrador da referência (teste automatizado)
- **WHEN** a voz candidata tem semelhança 0,78 com o timbre a evitar "narrador de Canal X"
- **THEN** `semelhanca` fica `alerta`, cita "narrador de Canal X" e traz o valor 0,78

#### Scenario: Diferente dos timbres a evitar (teste automatizado)
- **WHEN** a maior semelhança com os timbres a evitar e com as vozes da série é 0,41
- **THEN** `semelhanca` fica `ok`

#### Scenario: Sem timbres a evitar (teste automatizado)
- **WHEN** o pedido não informa timbres a evitar
- **THEN** a checagem compara só com as vozes da série, como antes
