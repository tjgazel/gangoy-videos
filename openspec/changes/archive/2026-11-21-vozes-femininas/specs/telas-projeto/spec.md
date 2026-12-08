# Spec Delta

## ADDED Requirements

### Requirement: Prévia de voz no seletor
Toda tela que permite escolher ou trocar uma voz SHALL usar o componente `seletor_voz`. Hoje são a
etapa Voz (narrador e personagens) e o card da etapa Personagens. O seletor SHALL ter um play em
cada opção da lista, que toca a prévia sem selecioná-la, e um botão "Ouvir" ao lado do campo, que
toca a voz selecionada e fica desabilitado sem voz.

#### Scenario: Ouvir uma opção da lista (teste automatizado)
- **WHEN** a lista está aberta, a voz selecionada é `pf_dora` e o usuário clica no play da opção `pf_dora:60+if_sara:40`
- **THEN** a API de prévia é chamada com `pf_dora:60+if_sara:40`, o áudio toca e a seleção continua `pf_dora`

#### Scenario: Sem voz (teste automatizado)
- **WHEN** o seletor está sem voz
- **THEN** o botão "Ouvir" fica desabilitado

#### Scenario: Prévia na etapa Voz (verificação na tela)
- **WHEN** o usuário abre o seletor da Lurdes na etapa Voz e clica no play de duas vozes diferentes
- **THEN** ouve as duas frases, uma de cada vez, sem trocar a voz da Lurdes

#### Scenario: Prévia no card do personagem (verificação na tela)
- **WHEN** o usuário clica em "Ouvir" ao lado do campo Voz do card da Bia, na etapa Personagens
- **THEN** ouve a frase com a voz da Bia, e o card não fica com alteração por salvar

### Requirement: Reprodução da prévia
Enquanto a prévia carrega, o botão clicado SHALL ficar em estado de carregamento. A prévia de uma
voz já ouvida SHALL vir do cache da tela, sem chamar a API de novo. Tocar uma prévia SHALL parar a
que estiver tocando.

#### Scenario: Cache da prévia (teste automatizado)
- **WHEN** o usuário clica em "Ouvir" duas vezes com a mesma voz selecionada
- **THEN** a API de prévia é chamada uma vez só e o áudio toca nas duas

### Requirement: Lista de vozes por gênero e idioma
No seletor de voz de um personagem com gênero definido, a lista SHALL mostrar só as vozes desse
gênero, mais a voz já selecionada quando ela for de outro gênero. Sem gênero (e no seletor do
narrador) a lista SHALL mostrar todas as vozes. Em todos os seletores, as vozes em português e as
misturas (ids com prefixo `p`) SHALL vir primeiro, mantendo a ordem original dentro de cada grupo.
No card, o filtro SHALL seguir o gênero escolhido no próprio card, mesmo antes de salvar.

#### Scenario: Filtro e ordem (teste automatizado)
- **WHEN** o seletor recebe `af_heart`, `pf_dora`, `pm_alex`, `pf_dora:60+if_sara:40` e `xx`, o gênero `feminino` e a voz selecionada `pm_alex`
- **THEN** a lista é `pf_dora`, `pm_alex`, `pf_dora:60+if_sara:40`, `af_heart` (sem `xx`)

#### Scenario: Gênero trocado no card (teste automatizado)
- **WHEN** o usuário troca o gênero da Bia para `masculino` no card, sem salvar
- **THEN** a lista de vozes do card passa a mostrar as masculinas

### Requirement: Origem da voz no seletor
Cada opção da lista do seletor de voz SHALL mostrar uma etiqueta com a origem da voz, tirada da
primeira letra do id do Kokoro: "Português" para as vozes originais pt-BR, "Mistura pt" para as
misturas (ids com `+`) e o nome do idioma para as demais (`a` Inglês EUA, `b` Inglês UK, `e`
Espanhol, `f` Francês, `h` Hindi, `i` Italiano, `j` Japonês, `z` Chinês). Letra desconhecida SHALL
mostrar "Outro idioma".

#### Scenario: Etiquetas por origem (teste automatizado)
- **WHEN** a lista tem `pf_dora`, `pf_dora:60+if_sara:40`, `af_heart`, `jf_alpha` e `xx`
- **THEN** as etiquetas são "Português", "Mistura pt", "Inglês EUA", "Japonês" e "Outro idioma"
