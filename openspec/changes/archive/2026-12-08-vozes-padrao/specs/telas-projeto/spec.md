## ADDED Requirements

### Requirement: GPU no cartão da ferramenta
A tela Sistema SHALL mostrar a escolha de GPU dentro do cartão da ferramenta que a usa, e não em seções soltas.

#### Scenario: GPU da voz
- **WHEN** a tela Sistema lista as ferramentas
- **THEN** a escolha "GPU da voz" aparece dentro do cartão do VoxCPM2

#### Scenario: GPU do ComfyUI
- **WHEN** a tela Sistema lista as ferramentas
- **THEN** a escolha "GPU do ComfyUI" aparece dentro do cartão do ComfyUI
- **AND** não há mais seções de GPU soltas abaixo dos cartões

#### Scenario: Resolução do LTX
- **WHEN** a tela Sistema mostra o pacote de movimento LTX-Video
- **THEN** a escolha da resolução do vídeo com movimento aparece dentro do cartão do LTX-Video, e não numa seção solta

### Requirement: Vozes na tela Sistema
A tela Sistema SHALL permitir criar, ouvir, excluir e restaurar vozes sem abrir um projeto, pelo cartão do VoxCPM2.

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
- **THEN** mostra o campo "Modelo para traduzir" com os modelos instalados no Ollama, já com o primeiro
- **AND** a prévia usa esse modelo para traduzir a descrição

#### Scenario: Criar voz dentro de um projeto
- **WHEN** o "Criar voz" é aberto com um projeto aberto
- **THEN** usa o modelo do projeto e não mostra o campo

### Requirement: Aviso e restauração das vozes padrão
Com o aviso de vozes padrão pendente, a configuração de voz SHALL mostrar "As 14 vozes padrão estão prontas para usar." com um botão de fechar, que marca o aviso como visto. Ao lado de "Criar voz", SHALL haver o botão "Restaurar vozes padrão", habilitado só quando falta alguma voz padrão.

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

### Requirement: Excluir voz no seletor
Na configuração de voz do projeto, cada opção do seletor SHALL ter uma lixeira. Ela abre uma confirmação com o nome da voz e, ao confirmar, apaga a voz pela API e recarrega a lista e o estado de "Restaurar vozes padrão". Se a voz estiver em uso, o seletor SHALL mostrar a mensagem do backend com os lugares de uso, sem apagar.

#### Scenario: Apagar com confirmação (teste automatizado)
- **WHEN** o usuário clica na lixeira de "Minha voz" e confirma
- **THEN** a API de exclusão recebe o id sem o prefixo `voxcpm/`, e a tela recarrega as vozes

#### Scenario: Voz em uso (teste automatizado)
- **WHEN** o usuário confirma a exclusão de uma voz usada como narrador de um projeto
- **THEN** o seletor mostra a mensagem do backend com o projeto, e nada é recarregado

#### Scenario: Apagar e restaurar na tela (verificação na tela)
- **WHEN** o usuário apaga uma voz padrão sem uso e clica em "Restaurar vozes padrão"
- **THEN** a voz some da lista e volta depois da restauração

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

## MODIFIED Requirements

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

### Requirement: Lista de vozes por gênero e idioma
No seletor de voz de um personagem com gênero definido, a lista SHALL mostrar só as vozes desse gênero, mais a voz já selecionada quando ela for de outro gênero. Sem gênero, e no seletor do narrador, a lista SHALL mostrar todas as vozes.
- As vozes padrão SHALL vir primeiro, na ordem da lista (criança, adulto, idoso, narrador), e depois as criadas pelo usuário, em ordem de nome.
- No card, o filtro SHALL seguir o gênero escolhido no próprio card, mesmo antes de salvar.

#### Scenario: Filtro e ordem (teste automatizado)
- **WHEN** o seletor recebe `voxcpm/minha_voz` (feminina), `voxcpm/padrao-adulto_f1`, `voxcpm/padrao-crianca_f1` e `voxcpm/padrao-adulto_m1`, com o gênero `feminino` e a voz selecionada `voxcpm/padrao-adulto_m1`
- **THEN** a lista é `voxcpm/padrao-crianca_f1`, `voxcpm/padrao-adulto_f1`, `voxcpm/minha_voz`, `voxcpm/padrao-adulto_m1`

#### Scenario: Gênero trocado no card (teste automatizado)
- **WHEN** o usuário troca o gênero da Bia para `masculino` no card, sem salvar
- **THEN** a lista de vozes do card passa a mostrar as masculinas

## REMOVED Requirements

### Requirement: Origem da voz no seletor
**Reason**: Reescrito sem Kokoro e ElevenLabs.
**Migration**: Ver o requisito "Etiqueta da voz no seletor".

### Requirement: Dono da voz e continuidade
**Reason**: Reescrito sem Kokoro e ElevenLabs.
**Migration**: Ver o requisito "Dono da voz e aviso de troca".

### Requirement: Teste cego de vozes
**Reason**: O teste comparava provedores, e agora só existe o VoxCPM2.
**Migration**: O usuário ouve as vozes pelo play do seletor. O botão "Testar vozes" sai.

### Requirement: Custo da voz visível
**Reason**: A voz local não tem custo.
**Migration**: Saem o cartão de custo da aba Configurações, o do cabeçalho do episódio e o diálogo de confirmação do lote.
