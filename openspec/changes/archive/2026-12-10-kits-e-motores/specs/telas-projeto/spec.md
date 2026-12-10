## MODIFIED Requirements

### Requirement: Tela de lista e criação de projetos
A aba "Séries" do canal SHALL mostrar as séries do canal como uma grade de cards. Cada card SHALL trazer o título, o modelo, a data de atualização e uma barra com os 6 pontos de etapa vindos de `GET /api/projetos/:id/pipeline`, cada ponto com cor, ícone e texto acessível do estado. A aba SHALL ter uma busca por título, que ignora maiúsculas e acentos, e um estado vazio com o botão "Criar primeira série". O botão "Nova série" SHALL abrir o wizard em `/canais/:id/series/nova`, com o canal já definido e mostrado no topo. O wizard tem 2 passos:
- **Ideia:** título, lore/premissa em área de texto e personagens-semente opcionais, só com o nome;
- **Técnica:** seletor com os modelos Ollama instalados, resolução e o visual (cards), sem seletor de estilo.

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

## REMOVED Requirements

### Requirement: Seletor de modo de vídeo e vídeos pendentes
**Reason**: Os modos LTX-Video e Wan 2.2 5B, o chip dos pesos e o botão "Instalar pesos" saem do app.
**Migration**: Ver o requisito "Seletor de modo de vídeo com o Wan 2.2 14B e vídeos pendentes" desta spec; os pesos são instalados pelo kit `video_ia` (spec `kits-modelos`).

### Requirement: GPU no cartão da ferramenta
**Reason**: A escolha "GPU do ComfyUI" vira o painel "Placas do ComfyUI", e a resolução do LTX deixa de existir.
**Migration**: Ver o requisito "GPU e placas no cartão da ferramenta" desta spec e a spec `instancias-comfyui`.

## ADDED Requirements

### Requirement: Seletor de modo de vídeo com o Wan 2.2 14B e vídeos pendentes
O seletor de modo de vídeo com "Ken Burns" e "Wan 2.2 14B", os dois habilitados, SHALL ficar em "Avançado", na aba Configurações e no passo Técnica do wizard; à vista, o movimento vem do visual. Com o Wan 2.2 14B, a aba Configurações SHALL mostrar "Usar Ken Burns se faltar memória de vídeo". "Gerar vídeos" na tela do episódio SHALL ficar desabilitado sem cena pendente ou, no modo `movimento`, sem o kit `video_ia` instalado.

#### Scenario: Dois modos (teste automatizado)
- **WHEN** a aba Configurações recebe um projeto em `movimento`/`wan`
- **THEN** o seletor mostra "Wan 2.2 14B" e a opção "Usar Ken Burns se faltar memória de vídeo"

#### Scenario: Modo movimento desabilitado (verificação na tela)
- **WHEN** o usuário abre "Avançado" na aba Configurações
- **THEN** nenhum dos dois modos aparece desabilitado ou com "em breve"

#### Scenario: Gerar vídeos sem o kit (teste automatizado)
- **WHEN** o projeto está em `movimento`, há cena com imagem e sem vídeo, e o kit `video_ia` não está instalado
- **THEN** "Gerar vídeos" fica desabilitado; com o kit instalado, fica habilitado

#### Scenario: Gerar vídeos pendentes (verificação na tela)
- **WHEN** há cenas do episódio com imagem e sem vídeo e o usuário clica em "Gerar vídeos" em "Avançado"
- **THEN** só essas cenas mostram progresso de vídeo e terminam com o player

#### Scenario: Modo escolhido no wizard (verificação na tela)
- **WHEN** o usuário cria um projeto escolhendo o visual "Animação 3D" no passo Técnica
- **THEN** a aba Configurações do projeto novo mostra esse visual, e o "Avançado" mostra o "Wan 2.2 14B"

### Requirement: GPU e placas no cartão da ferramenta
A tela Sistema SHALL mostrar a escolha de GPU dentro do cartão da ferramenta que a usa, e não em seções soltas.

#### Scenario: GPU da voz
- **WHEN** a tela Sistema lista as ferramentas
- **THEN** a escolha "GPU da voz" aparece dentro do cartão do VoxCPM2

#### Scenario: Placas do ComfyUI
- **WHEN** a tela Sistema lista as ferramentas
- **THEN** o painel "Placas do ComfyUI" aparece dentro do cartão do ComfyUI
- **AND** não há mais seções de GPU soltas abaixo dos cartões
