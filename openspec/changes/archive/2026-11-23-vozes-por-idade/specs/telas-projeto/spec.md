# Spec Delta

## MODIFIED Requirements

### Requirement: Etapa Personagens editável
A etapa Personagens SHALL mostrar três seções: "Personagens", "Objetos" e "Cenários". Cada personagem fica num card com avatar com a inicial, nome, descrição visual, gênero, faixa etária e voz editáveis e um chip de origem ("Você" ou "Modelo"); objetos e cenários, num card com nome e descrição visual editáveis e o chip de origem, sem gênero, faixa nem voz. Salvar SHALL chamar a edição e mostrar o erro da API no card. Cada seção SHALL ter "Adicionar" pelo nome. O seletor de voz SHALL listar primeiro as vozes do gênero e da faixa etária do personagem e mostrar a faixa de cada voz.

#### Scenario: Editar e salvar (teste automatizado)
- **WHEN** o usuário altera a descrição visual de um card e clica em "Salvar"
- **THEN** a edição é enviada só com os campos alterados, e o card mostra o valor salvo

#### Scenario: Adicionar personagem (teste automatizado)
- **WHEN** o usuário clica em "Adicionar", informa o nome "Caio" e confirma
- **THEN** o personagem é criado e aparece na lista com o chip "Você"

#### Scenario: Edição sobrevive à re-geração (verificação na tela)
- **WHEN** o usuário edita o visual de um personagem criado pelo modelo e gera o enredo de novo
- **THEN** o visual editado continua igual, e só personagens novos aparecem com o chip "Modelo"

#### Scenario: Objetos e cenários na etapa (teste automatizado)
- **WHEN** o projeto tem o personagem Léo, o objeto Ovo e o cenário Cabana
- **THEN** cada um aparece na sua seção, o card do Ovo não mostra gênero nem voz, e "Adicionar" na seção Objetos cria uma ficha de tipo `objeto`

#### Scenario: Faixa etária e vozes infantis (teste automatizado)
- **WHEN** o usuário marca o Léo como "Criança" e abre o seletor de voz
- **THEN** a edição envia `faixa_etaria: "crianca"`, e o seletor mostra primeiro as vozes masculinas de criança, cada uma com o chip "Criança"
