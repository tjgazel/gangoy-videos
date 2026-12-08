# Spec Delta

## ADDED Requirements

### Requirement: Presentes gravados na imagem
Quando a cena tem `presentes` gravado, o prompt da imagem SHALL usar as fichas desses personagens e SHALL NOT procurar nomes no texto. Com `presentes` nulo, SHALL manter a regra do falante mais os nomes citados no texto.

#### Scenario: Personagem sem o nome no texto (teste automatizado)
- **WHEN** a cena diz "a menina corre pelo campo" e tem `presentes: ["Bia"]`
- **THEN** o prompt contém a ficha da Bia

### Requirement: Variação nas partes de uma fala dividida
Cada cena SHALL ter `variacao` (0 por padrão). As partes de uma fala dividida SHALL receber 0, 1, 2… O seed SHALL ser `(seed_base + variacao × 7919) mod 2^48`, e o prompt SHALL ganhar o enquadramento da lista fixa do design (D4), conforme a `variacao`. Com `variacao` 0, o resultado SHALL ser igual ao de hoje.

#### Scenario: Partes com imagens diferentes (teste automatizado)
- **WHEN** duas cenas com o mesmo prompt e o mesmo personagem têm `variacao` 0 e 1
- **THEN** os seeds são diferentes, o prompt da segunda contém "close-up shot" e o da primeira não muda
