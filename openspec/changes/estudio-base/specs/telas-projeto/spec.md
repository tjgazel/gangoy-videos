## MODIFIED Requirements

### Requirement: Tela de lista e criação de projetos
A aba "Séries" do canal SHALL mostrar as séries do canal como uma grade de cards. Cada card SHALL trazer o título, o modelo, a data de atualização e uma barra com os 6 pontos de etapa vindos de `GET /api/projetos/:id/pipeline`, cada ponto com cor, ícone e texto acessível do estado. A aba SHALL ter uma busca por título, que ignora maiúsculas e acentos, e um estado vazio com o botão "Criar primeira série". O botão "Nova série" SHALL abrir o wizard em `/canais/:id/series/nova`, com o canal já definido e mostrado no topo. O wizard tem 2 passos:
- **Ideia:** título, lore/premissa em área de texto e personagens-semente opcionais, só com o nome;
- **Técnica:** seletor com os modelos Ollama instalados, resolução e estilo.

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
- **THEN** no primeiro caso escolhe o modelo num seletor com os modelos instalados; no segundo vê a mensagem com a sugestão e o botão "Tentar de novo", sem poder criar

#### Scenario: Caminho do canal na série (teste automatizado)
- **WHEN** a aba Plano de uma série do canal "Gangoy Bíblia" é aberta
- **THEN** o topo mostra "Gangoy Bíblia › <título da série>", e clicar no canal leva a `/canais/<id>`
