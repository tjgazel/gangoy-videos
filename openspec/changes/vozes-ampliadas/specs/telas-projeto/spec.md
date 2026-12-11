## MODIFIED Requirements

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

### Requirement: Vozes na tela Sistema
A tela Sistema SHALL permitir criar, ouvir, excluir e restaurar vozes sem abrir um projeto, pelo cartão do VoxCPM2. O "Criar voz" SHALL NOT pedir modelo: a tradução da descrição usa o modelo de IA do sistema. "Gerenciar vozes" SHALL mostrar as vozes dos dois idiomas, cada voz padrão com a etiqueta do idioma ("PT" ou "EN"), e cada voz padrão clonada com a linha "Origem: <fonte> · <licença>" e o link da fonte.

#### Scenario: Botões no cartão
- **WHEN** o VoxCPM2 está pronto na tela Sistema
- **THEN** o cartão dele mostra "Criar voz" e "Gerenciar vozes"

#### Scenario: Gerenciar vozes
- **WHEN** o usuário abre "Gerenciar vozes"
- **THEN** vê todas as vozes, as padrão primeiro, com gênero, faixa, ouvir e excluir
- **AND** excluir pede confirmação, e uma voz em uso mostra o erro com os projetos que a usam
- **AND** "Restaurar vozes padrão" aparece quando falta alguma voz padrão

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

## ADDED Requirements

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
