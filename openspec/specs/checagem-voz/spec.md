# checagem-voz Specification

## Purpose
Confere automaticamente se uma voz serve ao personagem (idioma, clareza, altura e timbre diferente das vozes da série), para a geração automática de vozes e para orientar o usuário no "Criar voz".

## Requirements

### Requirement: Checagem de idioma e clareza
A checagem SHALL transcrever o áudio da voz e comparar com o texto falado. O item `idioma` SHALL ficar `ok` quando o idioma detectado é o esperado, e `alerta` quando é outro. O item `clareza` SHALL ficar `ok` quando a semelhança entre o texto falado e o transcrito é de 0,90 ou mais, e `alerta` abaixo disso. Sem idioma esperado, o item `idioma` SHALL ficar `nao_verificada`.

#### Scenario: Voz clara no idioma certo (teste automatizado)
- **WHEN** a frase em português é transcrita igual, com idioma detectado `pt`, e o idioma esperado é `pt`
- **THEN** `idioma` e `clareza` ficam `ok`

#### Scenario: Idioma trocado (teste automatizado)
- **WHEN** o idioma esperado é `en` e o detectado é `pt`
- **THEN** `idioma` fica `alerta`, com o motivo citando os dois idiomas

#### Scenario: Fala pouco clara (teste automatizado)
- **WHEN** a transcrição tem semelhança 0,80 com o texto falado
- **THEN** `clareza` fica `alerta`, com o valor medido

### Requirement: Checagem de altura
A checagem SHALL medir a altura da voz (F0 mediana, em Hz) e compará-la com a faixa do gênero e da faixa etária informados: homem adulto 75 a 195; mulher adulta 150 a 280; homem idoso 75 a 190; mulher idosa 140 a 265; criança, dos dois gêneros, 220 a 450. Fora da faixa, o item `altura` SHALL ficar `alerta`, dizendo se a voz é grave ou aguda demais. Faixa etária não informada conta como adulto; sem gênero, o item SHALL ficar `nao_verificada`.

#### Scenario: Menino com voz de adulto (teste automatizado)
- **WHEN** a voz de um menino criança mede 140 Hz
- **THEN** `altura` fica `alerta`, com o motivo "grave demais" e o valor medido

#### Scenario: Limites da faixa (teste automatizado)
- **WHEN** a voz de uma mulher adulta mede 150 Hz, 280 Hz e 281 Hz
- **THEN** `altura` fica `ok`, `ok` e `alerta` ("aguda demais")

#### Scenario: Sem gênero (teste automatizado)
- **WHEN** a checagem é pedida sem gênero
- **THEN** `altura` fica `nao_verificada`

### Requirement: Checagem de semelhança de timbre
Com a série informada, a checagem SHALL comparar o timbre da voz com o de cada voz do mesmo gênero já usada na série (narrador e personagens). Semelhança de 0,70 ou mais com alguma delas SHALL deixar o item `semelhanca` em `alerta`, citando o nome da voz mais parecida. Sem série, ou sem voz do mesmo gênero em uso, o item SHALL ficar `ok` sem comparação. Voz em uso que não pôde ser medida SHALL ser ignorada na comparação.

#### Scenario: Timbre parecido com o de outro personagem (teste automatizado)
- **WHEN** a voz candidata tem semelhança 0,82 com a voz "Rafael", usada por um homem da série
- **THEN** `semelhanca` fica `alerta`, cita "Rafael" e traz o valor 0,82

#### Scenario: Só compara o mesmo gênero (teste automatizado)
- **WHEN** a série só tem vozes femininas em uso e a candidata é masculina
- **THEN** `semelhanca` fica `ok`

### Requirement: Resultado da checagem
A checagem SHALL devolver os quatro itens (`idioma`, `clareza`, `altura`, `semelhanca`), cada um com estado (`ok`, `alerta` ou `nao_verificada`), valor medido e motivo em pt-BR, e um estado geral: `alerta` quando algum item está em alerta; senão `nao_verificada` quando algum item não pôde ser verificado; senão `aprovada`. A checagem SHALL NOT falhar por falta do transcritor ou do medidor: os itens afetados ficam `nao_verificada`.

#### Scenario: Aprovada (teste automatizado)
- **WHEN** os quatro itens ficam `ok`
- **THEN** o estado geral é `aprovada`

#### Scenario: Alerta prevalece (teste automatizado)
- **WHEN** `altura` fica `alerta` e `idioma` fica `nao_verificada`
- **THEN** o estado geral é `alerta`

#### Scenario: Transcritor não instalado (teste automatizado)
- **WHEN** o transcritor não está instalado
- **THEN** `idioma` e `clareza` ficam `nao_verificada`, o estado geral é `nao_verificada` e nenhum erro é devolvido

### Requirement: Checagens no "Criar voz"
No diálogo "Criar voz", cada variação ouvida SHALL mostrar o resultado da checagem (aprovada, alerta com os motivos, ou não verificada), calculado sobre o áudio da própria prévia com o gênero e a faixa escolhidos no diálogo e, quando aberto a partir de um personagem, com o idioma do canal e as vozes da série dele. O áudio SHALL poder ser ouvido antes de a checagem terminar, e o alerta SHALL NOT impedir o usuário de salvar a voz.

#### Scenario: Checagem da prévia pela API (teste automatizado)
- **WHEN** o áudio de uma prévia é enviado à checagem com o texto falado, gênero `masculino`, faixa `crianca` e a série do personagem, e a altura medida é 140 Hz
- **THEN** a resposta traz os quatro itens, com `altura` em `alerta`, e nenhuma voz é salva

#### Scenario: Alerta não bloqueia (teste automatizado)
- **WHEN** a variação escolhida no diálogo está em alerta
- **THEN** o botão de salvar continua ativo e a voz é salva

#### Scenario: Variações conferidas na tela (verificação na tela)
- **WHEN** o usuário abre "Criar voz" pelo cartão de um personagem criança, descreve uma voz grave e ouve as variações
- **THEN** cada variação mostra "Conferindo…" e depois o resultado; a variação grave mostra o alerta de altura com o motivo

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
