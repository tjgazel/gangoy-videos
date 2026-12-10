## MODIFIED Requirements

### Requirement: Tela de lista e criação de projetos
A aba "Séries" do canal SHALL mostrar as séries do canal como uma grade de cards. Cada card SHALL trazer o título, a data de atualização e uma barra com os 6 pontos de etapa vindos de `GET /api/projetos/:id/pipeline`, cada ponto com cor, ícone e texto acessível do estado. A aba SHALL ter uma busca por título, que ignora maiúsculas e acentos, e um estado vazio com o botão "Criar primeira série". O botão "Nova série" SHALL abrir o wizard em `/canais/:id/series/nova`, com o canal já definido e mostrado no topo. O wizard tem 3 passos:
- **Formato:** a escolha do formato da série (requisito "Passo Formato no wizard");
- **Ideia:** título, lore/premissa em área de texto e personagens-semente opcionais, só com o nome;
- **Técnica:** resolução e o visual (cards), sem seletor de estilo nem de modelo do Ollama.

O wizard SHALL NOT pedir número de cenas nem duração por cena. Ao criar, o app SHALL:
1. criar o projeto com o `canal_id`, o `formato_id` escolhido e as sementes;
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
- **WHEN** o usuário escolhe um formato, preenche os outros dois passos com duas sementes e clica em "Criar"
- **THEN** o projeto é criado com o `canal_id` do canal e o `formato_id` escolhido, sem `num_cenas` nem `duracao_cena_s`; as duas sementes são criadas só com o nome, o enredo é enfileirado e a rota passa a ser `/projetos/:id/roteiro`

#### Scenario: Seletor de modelos e Ollama desligado (verificação na tela)
- **WHEN** o usuário chega ao passo Técnica com o Ollama ligado e, depois, com ele desligado
- **THEN** nos dois casos o passo não mostra seletor de modelo nem mensagem do Ollama, e a série pode ser criada

#### Scenario: Passo Técnica sem modelo (teste automatizado)
- **WHEN** o passo Técnica é montado
- **THEN** não há seletor de modelo, a lista de modelos do Ollama não é pedida e "Criar" fica habilitado com os outros campos válidos

#### Scenario: Caminho do canal na série (teste automatizado)
- **WHEN** a aba Plano de uma série do canal "Gangoy Bíblia" é aberta
- **THEN** o topo mostra "Gangoy Bíblia › <título da série>", e clicar no canal leva a `/canais/<id>`

### Requirement: Episódio e documento no wizard
O wizard de novo projeto SHALL ter, no passo Ideia, um campo de arquivo opcional "Documento com a história", que aceita `.txt`, `.md` e `.pdf`. O passo Técnica SHALL NOT ter campo de minutos por episódio: a duração vem do formato escolhido.

#### Scenario: Campos no wizard (teste automatizado)
- **WHEN** o usuário abre o wizard
- **THEN** o passo Ideia tem o campo de arquivo que aceita `.txt`, `.md` e `.pdf`, e o passo Técnica não tem "Minutos por episódio"

### Requirement: Criação com documento
Ao criar, o app SHALL criar o projeto com o `formato_id` e o `modo_documento`, enviar o documento com o intervalo de páginas (quando houver), criar as sementes e enfileirar o enredo. Se o envio do documento falhar, o wizard SHALL mostrar o erro e a sugestão e SHALL NOT enfileirar o enredo. O projeto já criado SHALL ficar na lista, para o usuário tentar de novo.

#### Scenario: Wizard com documento (teste automatizado)
- **WHEN** o usuário escolhe o formato Documental narrado (8 minutos), um `.md` e clica em "Criar"
- **THEN** o projeto é criado com `formato_id` `pronto:documental`, o documento é enviado antes de enfileirar o enredo e a rota passa a ser `/projetos/:id/roteiro`

#### Scenario: Documento recusado (teste automatizado)
- **WHEN** o envio do documento responde 422
- **THEN** o wizard mostra o erro e a sugestão, e `gerar_enredo` não é chamado

#### Scenario: PDF com intervalo e modo (teste automatizado)
- **WHEN** o usuário escolhe um PDF, preenche "Da página" 5 e "Até a página" 52, desliga "Seguir a história à risca" e clica em "Criar"
- **THEN** o projeto é criado com `modo_documento` `inspiracao` e o documento é enviado com `pagina_inicio` 5 e `pagina_fim` 52

### Requirement: Prévia do PDF no wizard
Ao escolher um PDF, o passo Ideia SHALL chamar a análise prévia e mostrar o total de páginas e a numeração usada ("numeração do PDF" ou "posição no arquivo"). Com "Da página" e "Até a página" preenchidos, SHALL mostrar o começo da página inicial e da final, o tamanho do recorte e a estimativa de episódios (`ceil(caracteres / (minutos × 600))`, com os minutos do formato escolhido no passo Formato). Falha na análise SHALL aparecer no campo de arquivo.

#### Scenario: Prévia do intervalo (teste automatizado)
- **WHEN** com o formato Ficção com personagens (5 minutos) escolhido, a análise falsa devolve 60 páginas com rótulos e o usuário preenche "Da página" "5" e "Até a página" "8"
- **THEN** a tela mostra "60 páginas · numeração do PDF", o começo da página "5" e da página "8", a soma dos tamanhos das páginas 5 a 8 e a estimativa de episódios para 5 minutos

#### Scenario: Prévia na tela (verificação na tela)
- **WHEN** o usuário escolhe um PDF real com capa e índice antes da página 1 e digita um intervalo
- **THEN** o começo mostrado na prévia confere com o texto das páginas que ele vê no leitor de PDF

## ADDED Requirements

### Requirement: Passo Formato no wizard
O primeiro passo do wizard SHALL mostrar os prontos e os formatos da biblioteca como cards, cada um com o nome, o tipo de fala, o tipo de corpo, o ppm e a duração, e o link "Gerenciar formatos" para `/formatos`. O passo SHALL NOT ficar válido sem um formato escolhido.

#### Scenario: Cards de formato (teste automatizado)
- **WHEN** o usuário abre o wizard com um formato "Meu canal" na biblioteca
- **THEN** o passo Formato mostra os três prontos e "Meu canal", cada card com falas, corpo, ppm e duração, e "Continuar" só habilita depois de escolher um

#### Scenario: Escolha do formato na tela (verificação na tela)
- **WHEN** o usuário abre "Nova série" num canal
- **THEN** o primeiro passo é Formato, com os cards e o link "Gerenciar formatos", seguido de Ideia e Técnica
