## MODIFIED Requirements

### Requirement: Tela de lista e criação de projetos
A tela "Projetos" SHALL mostrar os projetos como uma grade de cards. Cada card SHALL trazer o título, o modelo, a data de atualização e uma barra com os 6 pontos de etapa vindos de `GET /api/projetos/:id/pipeline`, cada ponto com cor, ícone e texto acessível do estado. A tela SHALL ter uma busca por título, que ignora maiúsculas e acentos, e um estado vazio com o botão "Criar primeiro projeto". O botão "Novo projeto" SHALL abrir um wizard de 2 passos:
- **Ideia:** título, lore/premissa em área de texto e personagens-semente opcionais, só com o nome;
- **Técnica:** seletor com os modelos Ollama instalados, resolução e estilo.

O wizard SHALL NOT pedir número de cenas nem duração por cena. Ao criar, o app SHALL:
1. criar o projeto e as sementes;
2. enfileirar a geração do enredo;
3. navegar para `/projetos/:id/roteiro`.

#### Scenario: Criar projeto e acompanhar o job (F1 C-6, verificação na tela)
- **WHEN** o usuário conclui o wizard de novo projeto
- **THEN** a geração do enredo é enfileirada e o dock de jobs e a etapa Roteiro mostram o progresso ao vivo

#### Scenario: Grade com etapas e busca (verificação na tela)
- **WHEN** o usuário abre Projetos com projetos em etapas diferentes e digita parte de um título na busca
- **THEN** vê os cards com a barra de 6 etapas coloridas por estado, e só os cards que casam com a busca ficam visíveis

#### Scenario: Estado vazio (teste automatizado)
- **WHEN** a lista de projetos vem vazia
- **THEN** a tela mostra o estado vazio com o botão "Criar primeiro projeto", que leva ao wizard

#### Scenario: Wizard cria e abre o roteiro (teste automatizado)
- **WHEN** o usuário preenche os dois passos com duas sementes e clica em "Criar"
- **THEN** o projeto é criado sem `num_cenas` nem `duracao_cena_s`, as duas sementes são criadas só com o nome, o enredo é enfileirado e a rota passa a ser `/projetos/:id/roteiro`

#### Scenario: Seletor de modelos e Ollama desligado (verificação na tela)
- **WHEN** o usuário chega ao passo Técnica com o Ollama ligado e, depois, com ele desligado
- **THEN** no primeiro caso escolhe o modelo num seletor com os modelos instalados; no segundo vê a mensagem com a sugestão e o botão "Tentar de novo", sem poder criar

## ADDED Requirements

### Requirement: Roteiro acompanha a geração do enredo
A etapa Roteiro SHALL mostrar o progresso enquanto o job de enredo do projeto estiver pendente ou executando, SHALL recarregar o enredo, as cenas e os personagens quando o job concluir e SHALL mostrar `erro` e `sugestao` com o botão "Gerar de novo" quando o job falhar.

#### Scenario: Geração ao vivo no roteiro (teste automatizado)
- **WHEN** a store de jobs recebe o job `enredo:<id>:final` em `executando` e depois em `concluido`
- **THEN** a etapa mostra o progresso e, ao concluir, exibe o enredo recarregado

#### Scenario: Do wizard ao enredo (verificação na tela)
- **WHEN** o usuário cria um projeto pelo wizard com o Ollama ligado
- **THEN** cai na etapa Roteiro vendo a geração em andamento e, ao final, o enredo e as cenas

### Requirement: Etapa Personagens editável
A etapa Personagens SHALL listar cada personagem num card com:
- avatar com a inicial do nome;
- nome, descrição visual, gênero e voz editáveis;
- um chip de origem ("Você" ou "Modelo").

Salvar SHALL chamar a edição de personagem e mostrar o erro da API no próprio card. O botão "Adicionar" SHALL criar um personagem pelo nome, com gênero opcional. O seletor de voz SHALL listar primeiro as vozes do gênero do personagem.

#### Scenario: Editar e salvar (teste automatizado)
- **WHEN** o usuário altera a descrição visual de um card e clica em "Salvar"
- **THEN** a edição é enviada só com os campos alterados, e o card mostra o valor salvo

#### Scenario: Adicionar personagem (teste automatizado)
- **WHEN** o usuário clica em "Adicionar", informa o nome "Caio" e confirma
- **THEN** o personagem é criado e aparece na lista com o chip "Você"

#### Scenario: Edição sobrevive à re-geração (verificação na tela)
- **WHEN** o usuário edita o visual de um personagem criado pelo modelo e gera o enredo de novo
- **THEN** o visual editado continua igual, e só personagens novos aparecem com o chip "Modelo"
