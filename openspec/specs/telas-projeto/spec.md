# telas-projeto Specification

## Purpose
Telas Vue de lista, criação e detalhe de projetos, com acompanhamento do job de geração.

## Requirements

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

### Requirement: Store do projeto atual
O frontend SHALL manter um store único com o projeto aberto, suas cenas, personagens e a pipeline, recarregados juntos ao trocar de projeto e após ações que mudam o estado (gerar roteiro, sintetizar, renderizar, exportar).

#### Scenario: Carregar projeto (teste automatizado)
- **WHEN** o store carrega o projeto `p1` com a API simulada
- **THEN** expõe projeto, cenas ordenadas por `ordem`, personagens e as seis etapas, e `carregando` volta a falso

#### Scenario: Falha ao carregar (teste automatizado)
- **WHEN** a API responde 404 para o projeto
- **THEN** o store expõe o erro com a mensagem da API e `projeto` fica nulo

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

### Requirement: Modo de voz no wizard
O passo Técnica do wizard SHALL ter o seletor "Vozes", com as opções "Um narrador" (`narrado`) e "Uma voz por personagem" (`personagens`). Enquanto o usuário não mexer no seletor, o padrão SHALL ser `personagens` quando houver semente ou documento, e `narrado` nos outros casos. O valor escolhido SHALL ir em `modo_voz` no `criar_projeto`.

#### Scenario: Padrão conforme o elenco (teste automatizado)
- **WHEN** o usuário adiciona uma semente no passo Ideia e depois a remove, sem mexer no seletor
- **THEN** o seletor mostra "Uma voz por personagem" e, depois de remover, "Um narrador"

#### Scenario: Escolha do usuário prevalece (teste automatizado)
- **WHEN** há semente, o usuário escolhe "Um narrador" e clica em "Criar"
- **THEN** `criar_projeto` recebe `modo_voz: 'narrado'`

### Requirement: Prévia de voz no seletor
Toda tela que permite escolher ou trocar uma voz SHALL usar o componente `seletor_voz`. Hoje são a etapa Voz (narrador e personagens) e o card da etapa Personagens.
- O seletor SHALL ter um play em cada opção da lista, que toca a prévia sem selecioná-la.
- Ao lado do campo, SHALL ter um botão "Ouvir", que toca a voz selecionada e fica desabilitado sem voz.
- O play SHALL enviar o id qualificado.

#### Scenario: Ouvir uma opção da lista (teste automatizado)
- **WHEN** a lista está aberta, a voz selecionada é `voxcpm/padrao-adulto_f1` e o usuário clica no play da opção `voxcpm/padrao-idoso_f1`
- **THEN** a API de prévia é chamada com `voxcpm/padrao-idoso_f1`, o áudio toca e a seleção continua `voxcpm/padrao-adulto_f1`

#### Scenario: Sem voz (teste automatizado)
- **WHEN** o seletor está sem voz
- **THEN** o botão "Ouvir" fica desabilitado

#### Scenario: Prévia na etapa Voz (verificação na tela)
- **WHEN** o usuário abre o seletor da Lurdes e clica no play de duas vozes padrão
- **THEN** ouve as duas frases, uma de cada vez, sem trocar a voz da Lurdes

#### Scenario: Prévia no card do personagem (verificação na tela)
- **WHEN** o usuário clica em "Ouvir" ao lado do campo Voz do card de um personagem
- **THEN** ouve a frase com a voz dele, e o card não fica com alteração por salvar

### Requirement: Reprodução da prévia
Enquanto a prévia carrega, o botão clicado SHALL ficar em estado de carregamento. A
prévia de uma combinação voz + texto já ouvida SHALL vir do cache da tela, sem chamar a
API de novo. Tocar uma prévia SHALL parar a que estiver tocando.

#### Scenario: Cache da prévia (teste automatizado)
- **WHEN** o usuário clica em "Ouvir" duas vezes com a mesma voz e a mesma frase
- **THEN** a API de prévia é chamada uma vez só e o áudio toca nas duas

#### Scenario: Cache por voz e texto (teste automatizado)
- **WHEN** o usuário ouve a mesma voz com a mesma frase duas vezes e depois com outra frase
- **THEN** a API é chamada uma vez para a primeira frase e de novo para a segunda

#### Scenario: Troca de áudio (teste automatizado)
- **WHEN** o usuário toca a prévia da voz A e depois a da voz B
- **THEN** o áudio de A para antes de B começar

### Requirement: Lista de vozes por gênero e idioma
O seletor de voz de uma série SHALL mostrar só as vozes que servem ao idioma do canal da série (as desse idioma e as sem idioma), mais a voz já selecionada quando ela for de outro idioma. No seletor de um personagem com gênero definido, a lista SHALL mostrar só as vozes desse gênero, mais a voz já selecionada quando ela for de outro gênero. Sem gênero, e no seletor do narrador, a lista SHALL mostrar as vozes dos dois gêneros.
- As vozes padrão SHALL vir primeiro, na ordem da lista (criança, adulto, idoso, narrador), e depois as criadas pelo usuário, em ordem de nome.
- No card, o filtro SHALL seguir o gênero escolhido no próprio card, mesmo antes de salvar.

#### Scenario: Filtro e ordem (teste automatizado)
- **WHEN** o seletor recebe `voxcpm/minha_voz` (feminina), `voxcpm/padrao-adulto_f1`, `voxcpm/padrao-crianca_f1` e `voxcpm/padrao-adulto_m1`, com o idioma `pt`, o gênero `feminino` e a voz selecionada `voxcpm/padrao-adulto_m1`
- **THEN** a lista é `voxcpm/padrao-crianca_f1`, `voxcpm/padrao-adulto_f1`, `voxcpm/minha_voz`, `voxcpm/padrao-adulto_m1`

#### Scenario: Filtro por idioma (teste automatizado)
- **WHEN** o seletor recebe `voxcpm/padrao-adulto_f1`, `voxcpm/padrao-en_adulto_f1`, `voxcpm/padrao-en_adulto_f2` e `voxcpm/minha_voz` (sem idioma), com o idioma `en` e a voz selecionada `voxcpm/padrao-adulto_f1`
- **THEN** a lista é `voxcpm/padrao-en_adulto_f1`, `voxcpm/padrao-en_adulto_f2`, `voxcpm/minha_voz`, `voxcpm/padrao-adulto_f1`

#### Scenario: Gênero trocado no card (teste automatizado)
- **WHEN** o usuário troca o gênero da Bia para `masculino` no card, sem salvar
- **THEN** a lista de vozes do card passa a mostrar as masculinas

#### Scenario: Seletor de série em inglês (verificação na tela)
- **WHEN** o usuário abre o seletor de voz do narrador e de um personagem numa série de canal `en`
- **THEN** vê as vozes padrão em inglês e as vozes criadas por ele, e nenhuma voz padrão em português

### Requirement: Prévia do PDF no wizard
Ao escolher um PDF, o passo Ideia SHALL chamar a análise prévia e mostrar o total de páginas e a numeração usada ("numeração do PDF" ou "posição no arquivo"). Com "Da página" e "Até a página" preenchidos, SHALL mostrar o começo da página inicial e da final, o tamanho do recorte e a estimativa de episódios (`ceil(caracteres / (minutos × 600))`, com os minutos do formato escolhido no passo Formato). Falha na análise SHALL aparecer no campo de arquivo.

#### Scenario: Prévia do intervalo (teste automatizado)
- **WHEN** com o formato Ficção com personagens (5 minutos) escolhido, a análise falsa devolve 60 páginas com rótulos e o usuário preenche "Da página" "5" e "Até a página" "8"
- **THEN** a tela mostra "60 páginas · numeração do PDF", o começo da página "5" e da página "8", a soma dos tamanhos das páginas 5 a 8 e a estimativa de episódios para 5 minutos

#### Scenario: Prévia na tela (verificação na tela)
- **WHEN** o usuário escolhe um PDF real com capa e índice antes da página 1 e digita um intervalo
- **THEN** o começo mostrado na prévia confere com o texto das páginas que ele vê no leitor de PDF

### Requirement: Páginas e modo do documento no wizard
Com um PDF escolhido, o passo Ideia SHALL mostrar "Da página" e "Até a página" (opcionais; vazios = o arquivo todo), que aceitam a numeração indicada pela prévia. Com qualquer documento, SHALL mostrar o interruptor "Seguir a história à risca", ligado por padrão. Página que não existe na numeração, início depois do fim ou recorte acima de 1.000.000 de caracteres SHALL bloquear o avanço com mensagem.

#### Scenario: Campos só com PDF (teste automatizado)
- **WHEN** o usuário escolhe um `.md` e depois troca por um PDF
- **THEN** com o `.md` aparece só o interruptor, e com o PDF aparecem também os dois campos de página e a prévia

#### Scenario: Intervalo inválido no wizard (teste automatizado)
- **WHEN** com a análise de 60 páginas, o usuário preenche "Da página" 10 e "Até a página" 3, e depois "Até a página" 99
- **THEN** nos dois casos o campo mostra a mensagem de erro e o passo Ideia não fica válido

### Requirement: Revisão do plano na aba Plano
Com plano gravado, a aba Plano da história SHALL mostrar o resumo geral num campo de texto e cada episódio com título e resumo editáveis (e momentos, um por linha, sem documento). Sem documento, SHALL ter "Acrescentar episódio" e "Remover" nos episódios sem cenas (antes da aprovação, em todos). "Salvar plano" SHALL gravar as edições; com edições não salvas, a tela SHALL avisar ao sair. Antes da aprovação, SHALL mostrar o aviso "Revise o plano e aprove para gerar o episódio 1."

#### Scenario: Editar e salvar (teste automatizado)
- **WHEN** com o plano mockado de 2 episódios, o usuário muda o resumo geral e o título do episódio 2 e clica em "Salvar plano"
- **THEN** a API recebe o enredo novo e os 2 episódios com o título novo

#### Scenario: Acrescentar e remover (teste automatizado)
- **WHEN** num plano sem documento e não aprovado, o usuário acrescenta um episódio e remove o primeiro
- **THEN** "Salvar plano" manda a lista com os números refeitos a partir de 1

#### Scenario: Retomar depois (verificação na tela)
- **WHEN** o usuário edita o plano, salva, fecha o app e abre o projeto de novo
- **THEN** o projeto abre na aba Plano da história com as edições e o botão de aprovar

#### Scenario: Acrescentar depois da aprovação (teste automatizado)
- **WHEN** num plano aprovado sem documento o episódio 1 tem cenas e os episódios 2 e 3 não
- **THEN** os episódios 2 e 3 têm "Remover", o 1 não, e há "Acrescentar episódio"

### Requirement: Aprovar e pedir ajuste na aba Plano
Antes da aprovação, a aba Plano da história SHALL ter "Aprovar e gerar o episódio 1", que salva edições pendentes, chama a aprovação e leva à aba Episódios. "Gerar o plano de novo" SHALL abrir um diálogo com o campo opcional "O que a IA deve mudar?" e o aviso de que o plano atual e as cenas serão substituídos. Gerar um episódio, ou gerá-lo de novo, SHALL ficar na tela do episódio.

#### Scenario: Aprovar (teste automatizado)
- **WHEN** o plano não está aprovado e o usuário clica em "Aprovar e gerar o episódio 1"
- **THEN** a tela chama a aprovação e vai para a aba Episódios, com o episódio 1 na coluna Cenas

#### Scenario: Ajuste com instrução (teste automatizado)
- **WHEN** o usuário abre "Gerar o plano de novo", escreve "Menos episódios" e confirma
- **THEN** a tela chama a geração do enredo com essa instrução

#### Scenario: Botões por episódio (teste automatizado)
- **WHEN** o plano aprovado tem o episódio 1 concluído e os episódios 2 e 3 pendentes
- **THEN** a tela do episódio 1 tem "Gerar de novo este episódio", a do 2 tem "Gerar este episódio" habilitado e a do 3 o tem desabilitado

### Requirement: Pedir à IA na cena
"Pedir à IA" SHALL abrir um diálogo com a escolha entre fala e imagem e o campo "O que mudar?". Quando a sugestão chega, o diálogo SHALL mostrar o antes e o depois, com "Usar" (grava na cena; na imagem, também gera a imagem) e "Descartar". Havendo proposta de ficha, SHALL mostrá-la com uma caixa "Corrigir também a ficha de <nome>", desmarcada, que grava a ficha só se marcada.

#### Scenario: Aceitar a imagem sem a ficha (teste automatizado)
- **WHEN** a sugestão mockada traz prompt e ficha da Lia, e o usuário clica "Usar" sem marcar a caixa
- **THEN** a tela salva o `prompt_visual` da cena e gera a imagem, sem alterar a Lia

### Requirement: Replanejar na aba Plano
Num projeto sem documento, com o último episódio gerado concluído e episódios restantes, a aba Plano da história SHALL ter "Replanejar os próximos episódios", que abre um diálogo com o campo opcional "Para onde a história deve ir?" e o aviso de que os episódios ainda não gerados serão substituídos. A lista nova aparece na revisão do plano, editável antes de gerar o próximo episódio.

#### Scenario: Replanejar com instrução (teste automatizado)
- **WHEN** o usuário abre "Replanejar os próximos episódios", escreve uma instrução e confirma
- **THEN** a tela chama o replanejamento com a instrução

#### Scenario: Novela que cresce (verificação na tela)
- **WHEN** o usuário conclui o episódio 1 de uma história livre e replaneja pedindo mais episódios
- **THEN** o kanban mostra o episódio 1 em Concluído e os episódios novos em Planejado

### Requirement: Aviso de pronúncia na cena
A cena com áudio SHALL mostrar o estado da checagem de pronúncia: "ok", "Pronúncia a revisar" (com a semelhança e o trecho divergente) ou "não verificada". Na lista de cenas do episódio, as cenas a revisar SHALL ter um indicador e um filtro "Só pronúncia a revisar".

#### Scenario: Cena a revisar (teste automatizado)
- **WHEN** a cena tem semelhança 0,6 e o trecho "voou" → "vou"
- **THEN** a cena mostra "Pronúncia a revisar", 60% e o trecho divergente

#### Scenario: Filtro de cenas (teste automatizado)
- **WHEN** o episódio tem 10 cenas e 2 estão a revisar, e o filtro é ligado
- **THEN** a lista mostra só as 2 cenas

#### Scenario: Ouvir e regerar (verificação na tela)
- **WHEN** o usuário abre uma cena marcada, ouve o áudio e manda gerar de novo
- **THEN** o novo áudio passa pela checagem e o aviso some se a semelhança atingir o limite

### Requirement: Vozes na tela Sistema
A tela Sistema SHALL permitir criar, ouvir, excluir e restaurar vozes sem abrir um projeto, pelo cartão do VoxCPM2. O "Criar voz" SHALL NOT pedir modelo: a tradução da descrição usa o modelo de IA do sistema. "Gerenciar vozes" SHALL mostrar as vozes dos dois idiomas, cada voz padrão com a etiqueta do idioma ("PT" ou "EN"), e cada voz padrão clonada com a linha "Origem: <fonte> · <licença>" e o link da fonte. "Gerenciar vozes" SHALL ser o único lugar do app que apaga voz. Cada voz usada em alguma série SHALL mostrar o aviso "Em uso em <canal> › <série> (<onde>)" para cada uso, com o botão de apagar desabilitado e a dica de trocar a voz nessas séries antes; voz sem uso SHALL ser apagada após a confirmação.

#### Scenario: Botões no cartão
- **WHEN** o VoxCPM2 está pronto na tela Sistema
- **THEN** o cartão dele mostra "Criar voz" e "Gerenciar vozes"

#### Scenario: Gerenciar vozes
- **WHEN** o usuário abre "Gerenciar vozes"
- **THEN** vê todas as vozes, as padrão primeiro, com gênero, faixa, ouvir e excluir
- **AND** excluir pede confirmação
- **AND** "Restaurar vozes padrão" aparece quando falta alguma voz padrão

#### Scenario: Voz em uso com aviso que impede (teste automatizado)
- **WHEN** "Gerenciar vozes" lista uma voz usada como narrador da série "Mistérios" do canal "Contos"
- **THEN** a linha mostra "Em uso em Contos › Mistérios (narrador)", o botão de apagar fica desabilitado e a API de exclusão não é chamada

#### Scenario: Voz sem uso apaga (teste automatizado)
- **WHEN** o usuário clica em apagar numa voz sem uso e confirma
- **THEN** a API de exclusão recebe o id e a lista é recarregada

#### Scenario: Idioma, origem e licença (teste automatizado)
- **WHEN** "Gerenciar vozes" lista `padrao-adulto_f1` (desenhada, `pt`), `padrao-en_adulto_f1` (clonada, fonte "Kokoro-82M", licença "Apache-2.0") e uma voz do usuário
- **THEN** a primeira mostra "PT", a segunda mostra "EN" e "Origem: Kokoro-82M · Apache-2.0" com o link, e a do usuário não mostra etiqueta de idioma nem linha de origem

#### Scenario: Criar voz fora de um projeto
- **WHEN** o "Criar voz" é aberto sem projeto aberto
- **THEN** não mostra o campo "Modelo para traduzir"
- **AND** a prévia é pedida sem `modelo` no corpo

#### Scenario: Criar voz dentro de um projeto
- **WHEN** o "Criar voz" é aberto com um projeto aberto
- **THEN** não mostra o campo "Modelo para traduzir" e a prévia é pedida sem `modelo` no corpo

### Requirement: Aviso e restauração das vozes padrão
Com o aviso de vozes padrão pendente, a configuração de voz SHALL mostrar "Há vozes padrão novas prontas para usar, em português e em inglês." com um botão de fechar, que marca o aviso como visto. Ao lado de "Criar voz", SHALL haver o botão "Restaurar vozes padrão", habilitado só quando falta alguma voz padrão.

#### Scenario: Restaurar pela tela (teste automatizado)
- **WHEN** falta uma voz padrão e o usuário clica em "Restaurar vozes padrão"
- **THEN** a API de restauração é chamada, a lista de vozes é recarregada e o botão fica desabilitado

#### Scenario: Fechar o aviso (teste automatizado)
- **WHEN** o aviso está pendente e o usuário o fecha
- **THEN** a API marca o aviso como visto e ele some

### Requirement: Variações no Criar voz
Na aba Desenhar do diálogo "Criar voz", "Gerar 3 variações" SHALL pedir três prévias da mesma descrição, com sementes sorteadas pelo backend, e mostrá-las como A, B e C, cada uma com player e semente. O usuário SHALL escolher uma, e "Salvar" SHALL gravar a voz com a semente da escolhida. Com a mesma descrição, gerar de novo SHALL repetir as três sementes (para ouvir as mesmas vozes com outra frase). "Outras variações" SHALL sortear três novas. Mudar a descrição SHALL bloquear o Salvar até gerar de novo.

#### Scenario: Escolher entre três variações (teste automatizado)
- **WHEN** o usuário gera as variações, escolhe a C e salva
- **THEN** a API de prévia foi chamada três vezes sem semente, e a voz é salva com a semente da C

#### Scenario: Outra frase com as mesmas vozes (teste automatizado)
- **WHEN** o usuário pede outras variações, troca a frase e gera de novo
- **THEN** as três novas prévias repetem as sementes das últimas variações, agora com a frase nova

#### Scenario: Comparar na tela (verificação na tela)
- **WHEN** o usuário descreve uma voz e gera as variações
- **THEN** ouve A, B e C lado a lado e salva a que preferir

### Requirement: Etiqueta da voz no seletor
Cada opção da lista do seletor de voz SHALL mostrar uma etiqueta: "Padrão" para a voz padrão, "Design" para a voz desenhada pelo usuário e "Clonada" para a voz clonada. A etiqueta de faixa etária SHALL mostrar "Criança", "Adulto" ou "Idoso" quando a voz tiver faixa.

#### Scenario: Etiquetas (teste automatizado)
- **WHEN** a lista tem `voxcpm/padrao-idoso_m1`, uma voz desenhada pelo usuário e uma clonada
- **THEN** as etiquetas são "Padrão" e "Idoso", "Design" e "Clonada"

### Requirement: Dono da voz e aviso de troca
Todo seletor de voz de personagem ou do narrador (etapa Voz, card de personagem e tela do episódio) SHALL mostrar um marcador com o nome do dono da voz. Cada opção já usada por outro dono SHALL mostrar "usada por <nome>".
- Se o dono tem `episodios_com_audio`, escolher outra voz SHALL mostrar o alerta "<nome> já fala com outra voz no episódio <n> (ou nos episódios <lista>). Trocar muda a voz que o público já conhece.", sem impedir a troca.
- O alerta SHALL acrescentar que as cenas com áudio ficarão desatualizadas e precisarão ser geradas de novo.

#### Scenario: Alerta sem bloqueio (teste automatizado)
- **WHEN** a Lia tem áudio no episódio 1 e o usuário escolhe outra voz para ela
- **THEN** o alerta aparece citando o episódio 1 e as cenas desatualizadas, e a nova voz é salva

#### Scenario: Voz nova sem alerta (teste automatizado)
- **WHEN** o personagem ainda não tem falas com áudio
- **THEN** trocar a voz não mostra alerta

### Requirement: Alerta de personagem sem voz
No modo "personagens", a tela do episódio SHALL mostrar um alerta enquanto algum personagem do projeto estiver sem voz, com os nomes e um botão que leva à escolha das vozes. O cartão do personagem sem voz SHALL mostrar o chip "Sem voz" e o botão "Criar voz", que abre o "Criar voz" já com o gênero e a faixa do personagem; a voz salva ali SHALL ser atribuída ao personagem.

#### Scenario: Alerta no episódio (teste automatizado)
- **WHEN** o projeto no modo "personagens" tem "Rui" sem voz
- **THEN** o episódio mostra o alerta citando "Rui"; com todos com voz, ou no modo "narrado", o alerta some

#### Scenario: Criar voz pelo cartão (teste automatizado)
- **WHEN** o editor clica em "Criar voz" no cartão de "Rui" (masculino, idoso) e salva uma voz
- **THEN** o modal abre com gênero masculino e faixa idoso, e "Rui" passa a usar a voz salva

### Requirement: Áudio e vídeo bloqueados sem voz
Enquanto houver personagem sem voz no modo "personagens", os botões de gerar áudio, gerar vídeo, gerar o episódio inteiro, gerar a mídia da cena e exportar SHALL ficar desativados, com o motivo "Falta voz para: <nomes>". Os botões de imagem SHALL continuar ativos.

#### Scenario: Botões desativados (teste automatizado)
- **WHEN** o episódio de um projeto com "Rui" sem voz é aberto
- **THEN** os botões de áudio, vídeo, episódio inteiro e exportar estão desativados com o motivo, e o de imagens está ativo

#### Scenario: Verificação na tela
- **WHEN** o editor cria a voz de "Rui" pelo cartão e volta ao episódio
- **THEN** o alerta some e os botões de áudio e vídeo voltam a funcionar

### Requirement: Voz em uso indisponível no seletor
O seletor de voz de um personagem SHALL mostrar as vozes que outro personagem ou o narrador do mesmo projeto já usa como indisponíveis, com o nome do dono, sem permitir escolhê-las.

#### Scenario: Voz de outro personagem (teste automatizado)
- **WHEN** "Ana" usa `voxcpm/padrao-adulto_f1` e o editor abre o seletor de "Bia"
- **THEN** essa voz aparece desativada com "em uso por Ana"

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

### Requirement: Passo Formato no wizard
O primeiro passo do wizard SHALL mostrar os prontos e os formatos da biblioteca como cards, cada um com o nome, o tipo de fala, o tipo de corpo, o ppm e a duração, e o link "Gerenciar formatos" para `/formatos`. O passo SHALL NOT ficar válido sem um formato escolhido.

#### Scenario: Cards de formato (teste automatizado)
- **WHEN** o usuário abre o wizard com um formato "Meu canal" na biblioteca
- **THEN** o passo Formato mostra os três prontos e "Meu canal", cada card com falas, corpo, ppm e duração, e "Continuar" só habilita depois de escolher um

#### Scenario: Escolha do formato na tela (verificação na tela)
- **WHEN** o usuário abre "Nova série" num canal
- **THEN** o primeiro passo é Formato, com os cards e o link "Gerenciar formatos", seguido de Ideia e Técnica

### Requirement: Voz repetida no cartão do personagem
O cartão do personagem cuja voz outro personagem do mesmo projeto também usa SHALL mostrar o chip "Voz repetida", com o nome do outro personagem, e o botão "Criar voz", que abre o "Criar voz" já com o gênero e a faixa do personagem; a voz salva ali SHALL ser atribuída ao personagem. Voz repetida SHALL NOT bloquear áudio, vídeo nem exportação, e SHALL NOT entrar no alerta de personagem sem voz.

#### Scenario: Chip no cartão (teste automatizado)
- **WHEN** "Ana" e "Eva" usam `voxcpm/padrao-adulto_f1` e "Bia" usa outra voz
- **THEN** os cartões de "Ana" e "Eva" mostram "Voz repetida" com o nome da outra, o de "Bia" não, e os botões de áudio e vídeo do episódio continuam ativos

#### Scenario: Criar voz pelo chip (teste automatizado)
- **WHEN** o editor clica em "Criar voz" no cartão de "Eva" (feminina, adulta) e salva uma voz
- **THEN** o modal abre com gênero feminino e faixa adulto, "Eva" passa a usar a voz salva e o chip some dos dois cartões

#### Scenario: Elenco grande na tela (verificação na tela)
- **WHEN** o usuário gera o roteiro de uma série com cinco personagens adultos do mesmo gênero
- **THEN** todos têm voz, o quinto mostra "Voz repetida" e o áudio do episódio pode ser gerado

### Requirement: Referência visual no card da ficha
O card de cada ficha (personagem, objeto ou cenário) SHALL mostrar a área "Referência visual": sem referência, o botão "Gerar referência"; durante a geração, as 4 posições com o progresso de cada job; com candidatas, a grade das 4 imagens, em que clicar numa a seleciona e "Aprovar" a torna a referência; com referência aprovada, a imagem em destaque (no card de personagem, também no lugar do avatar com a inicial), "Gerar outras" e "Remover referência". Erro da API SHALL aparecer no card.

#### Scenario: Gerar e aprovar (teste automatizado)
- **WHEN** o usuário clica em "Gerar referência", os 4 jobs concluem, ele clica na terceira imagem e em "Aprovar"
- **THEN** o pedido de candidatas e a aprovação com `indice: 3` são enviados, e o card mostra a terceira imagem como referência

#### Scenario: Trocar e remover (teste automatizado)
- **WHEN** o card tem referência aprovada e o usuário clica em "Gerar outras" e, depois, em "Remover referência"
- **THEN** uma rodada nova é pedida mantendo a imagem aprovada à vista, e a remoção volta o card ao estado sem referência, com as candidatas ainda na grade

#### Scenario: Referência desatualizada (teste automatizado)
- **WHEN** a ficha vem com a referência aprovada e desatualizada
- **THEN** o card mostra o aviso "A ficha mudou depois da aprovação" ao lado da imagem, com "Gerar outras"

#### Scenario: Escolher a referência de um personagem (verificação na tela)
- **WHEN** o usuário gera as candidatas de um personagem com o ComfyUI real e aprova uma
- **THEN** as 4 imagens aparecem de corpo inteiro em fundo neutro, no visual da série, e a aprovada passa a ser o avatar do card

### Requirement: Ações de referência na etapa Personagens
A etapa Personagens SHALL ter o botão "Gerar as que faltam", que pede candidatas para todas as fichas sem referência e mostra quantas fichas foram puladas e por quê. Sem o kit `imagem` instalado, o erro da API (422, citando o kit "Imagem") SHALL aparecer na etapa.

#### Scenario: Gerar as que faltam (teste automatizado)
- **WHEN** o usuário clica em "Gerar as que faltam" e a API devolve jobs de 2 fichas e 1 ficha pulada por falta do inglês
- **THEN** os cards das 2 fichas mostram a geração em andamento, e a etapa mostra o aviso da ficha pulada com o motivo

#### Scenario: Kit de imagem ausente (teste automatizado)
- **WHEN** o usuário clica em "Gerar as que faltam" e a API responde 422 citando o kit "Imagem"
- **THEN** a etapa mostra a mensagem e a sugestão da API, e nenhum card entra em geração
