## MODIFIED Requirements

### Requirement: Voz gerada pertence à série
A voz aprovada SHALL ser salva como voz desenhada da série do personagem, com o nome do personagem, o gênero e a faixa dele e o idioma do canal, guardando a descrição e a semente aprovadas. O nome SHALL respeitar a regra de nome único de voz. Apagar a série SHALL NOT apagar a voz: ela SHALL ficar sem série dona e passar a servir às séries do idioma dela; só os áudios gerados na série saem com ela. A voz SHALL sair apenas pelo "Gerenciar vozes".

#### Scenario: Voz salva na série (teste automatizado)
- **WHEN** o job aprova uma voz para "Tonho", homem adulto de uma série de canal `pt`
- **THEN** existe uma voz desenhada da série, masculina, adulta, de idioma `pt`, com "Tonho" no nome

#### Scenario: Voz fica quando a série sai (teste automatizado)
- **WHEN** a série de "Tonho" é apagada
- **THEN** a voz de "Tonho" continua, sem série dona, e aparece nas vozes disponíveis de outra série de canal `pt`
