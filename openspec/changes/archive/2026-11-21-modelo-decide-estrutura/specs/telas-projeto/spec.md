# Spec Delta

## Purpose
Ajusta as telas de projeto: o seletor de modelo, o número de cenas e a duração saem do
formulário, a descrição vira lore, o cast é editável e o detalhe mostra episódios.

## MODIFIED Requirements

### Requirement: Tela de lista e criação de projetos
A tela "Novo Projeto" SHALL pedir título, modelo (seletor alimentado pela API),
descrição da história (área de texto), `max_min_episodio`, resolução, modo de voz e
personagens (nome + visual), além de um upload opcional de documento. NÃO exibirá campo
de número de cenas nem de duração por cena (decisão do modelo).

#### Scenario: Sem campos de estrutura (F5, verificação na tela)
- **WHEN** o usuário abre o formulário de novo projeto
- **THEN** não há campo de número de cenas nem de duração; o modelo é um seletor e a descrição é uma área de texto

### Requirement: Tela de detalhe do projeto
A tela "Detalhe do Projeto" SHALL mostrar os episódios (cada um com suas cenas: ordem,
descrição, seed, duração), o texto do enredo e o cast (nome + visual) com edição de
nome, visual e voz, além dos botões "Regenerar", "Voz" e "Render".

#### Scenario: Episódios no detalhe (F5, verificação na tela)
- **WHEN** o usuário abre o detalhe de um projeto com enredo gerado
- **THEN** as cenas aparecem agrupadas por episódio, cada cena com sua duração

#### Scenario: Editar personagem (F5, verificação na tela)
- **WHEN** o usuário altera nome, visual ou voz de um personagem no detalhe
- **THEN** a mudança é gravada e sobrevive a uma nova geração do enredo

## ADDED Requirements

### Requirement: Seletor de modelo
O formulário de novo projeto SHALL oferecer o modelo Ollama como seletor alimentado por
`GET /api/modelos`, no lugar do texto livre.

#### Scenario: Seletor de modelo (F5, verificação na tela)
- **WHEN** o usuário abre o novo projeto
- **THEN** o campo de modelo é um seletor com os modelos do Ollama

### Requirement: Lore
O campo de descrição do novo projeto SHALL ser uma área de texto (textarea) para a
história/lore que orienta o enredo, com contador maior que o de 200 caracteres.

#### Scenario: Descrição longa (F5, verificação na tela)
- **WHEN** o usuário escreve uma descrição longa e gera o enredo
- **THEN** a lore gerada reflete a descrição fornecida

### Requirement: Upload de documento
O novo projeto SHALL oferecer um input de arquivo (`.txt`/`.md`/`.pdf`) para enviar uma
história já escrita; com o documento enviado, o modelo a segmenta ao gerar.

#### Scenario: Upload de documento (F5, verificação na tela)
- **WHEN** o usuário envia um PDF e gera o enredo
- **THEN** os episódios e o cast vêm do conteúdo do documento
