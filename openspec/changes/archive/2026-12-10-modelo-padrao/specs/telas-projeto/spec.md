## MODIFIED Requirements

### Requirement: Tela de lista e criação de projetos
A aba "Séries" do canal SHALL mostrar as séries do canal como uma grade de cards. Cada card SHALL trazer o título, a data de atualização e uma barra com os 6 pontos de etapa vindos de `GET /api/projetos/:id/pipeline`, cada ponto com cor, ícone e texto acessível do estado. A aba SHALL ter uma busca por título, que ignora maiúsculas e acentos, e um estado vazio com o botão "Criar primeira série". O botão "Nova série" SHALL abrir o wizard em `/canais/:id/series/nova`, com o canal já definido e mostrado no topo. O wizard tem 2 passos:
- **Ideia:** título, lore/premissa em área de texto e personagens-semente opcionais, só com o nome;
- **Técnica:** resolução e o visual (cards), sem seletor de estilo nem de modelo do Ollama.

O wizard SHALL NOT pedir número de cenas nem duração por cena. Ao criar, o app SHALL:
1. criar o projeto com o `canal_id` e as sementes;
2. enfileirar a geração do enredo;
3. navegar para `/projetos/:id/roteiro`.

As telas da série SHALL mostrar no topo o caminho "Canal › Série", com o canal clicável.

#### Scenario: Criar projeto e acompanhar o job (F1 C-6, verificação na tela)
- **WHEN** o usuário conclui o wizard de nova série a partir de um canal
- **THEN** a geração do enredo é enfileirada, e o dock de jobs e a etapa Roteiro mostram o progresso ao vivo

#### Scenario: Grade com etapas e busca (verificação na tela)
- **WHEN** o usuário abre a aba Séries de um canal com séries em etapas diferentes e digita parte de um título na busca
- **THEN** vê os cards com a barra de 6 etapas coloridas por estado, e só os cards que casam com a busca ficam visíveis

#### Scenario: Estado vazio (teste automatizado)
- **WHEN** a lista de séries do canal vem vazia
- **THEN** a aba mostra o estado vazio com o botão "Criar primeira série", que leva ao wizard do canal

#### Scenario: Wizard cria e abre o roteiro (teste automatizado)
- **WHEN** o usuário preenche os dois passos com duas sementes e clica em "Criar"
- **THEN** o projeto é criado com o `canal_id` do canal, sem `num_cenas` nem `duracao_cena_s`; as duas sementes são criadas só com o nome, o enredo é enfileirado e a rota passa a ser `/projetos/:id/roteiro`

#### Scenario: Seletor de modelos e Ollama desligado (verificação na tela)
- **WHEN** o usuário chega ao passo Técnica com o Ollama ligado e, depois, com ele desligado
- **THEN** nos dois casos o passo não mostra seletor de modelo nem mensagem do Ollama, e a série pode ser criada

#### Scenario: Passo Técnica sem modelo (teste automatizado)
- **WHEN** o passo Técnica é montado
- **THEN** não há seletor de modelo, a lista de modelos do Ollama não é pedida e "Criar" fica habilitado com os outros campos válidos

#### Scenario: Caminho do canal na série (teste automatizado)
- **WHEN** a aba Plano de uma série do canal "Gangoy Bíblia" é aberta
- **THEN** o topo mostra "Gangoy Bíblia › <título da série>", e clicar no canal leva a `/canais/<id>`

### Requirement: Vozes na tela Sistema
A tela Sistema SHALL permitir criar, ouvir, excluir e restaurar vozes sem abrir um projeto, pelo cartão do VoxCPM2. O "Criar voz" SHALL NOT pedir modelo: a tradução da descrição usa o modelo de IA do sistema.

#### Scenario: Botões no cartão
- **WHEN** o VoxCPM2 está pronto na tela Sistema
- **THEN** o cartão dele mostra "Criar voz" e "Gerenciar vozes"

#### Scenario: Gerenciar vozes
- **WHEN** o usuário abre "Gerenciar vozes"
- **THEN** vê todas as vozes, as padrão primeiro, com gênero, faixa, ouvir e excluir
- **AND** excluir pede confirmação, e uma voz em uso mostra o erro com os projetos que a usam
- **AND** "Restaurar vozes padrão" aparece quando falta alguma voz padrão

#### Scenario: Criar voz fora de um projeto
- **WHEN** o "Criar voz" é aberto sem projeto aberto
- **THEN** não mostra o campo "Modelo para traduzir"
- **AND** a prévia é pedida sem `modelo` no corpo

#### Scenario: Criar voz dentro de um projeto
- **WHEN** o "Criar voz" é aberto com um projeto aberto
- **THEN** não mostra o campo "Modelo para traduzir" e a prévia é pedida sem `modelo` no corpo
