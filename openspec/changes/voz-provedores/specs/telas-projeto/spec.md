# Spec Delta

## MODIFIED Requirements

### Requirement: Prévia de voz no seletor
Toda tela que permite escolher ou trocar uma voz SHALL usar o componente
`seletor_voz`. Hoje são a etapa Voz (narrador e personagens) e o card da etapa
Personagens. O seletor SHALL ter um play em cada opção da lista, que toca a prévia sem
selecioná-la, e um botão "Ouvir" ao lado do campo, que toca a voz selecionada e fica
desabilitado sem voz. Cada opção SHALL mostrar o provedor ("Local" ou "ElevenLabs") e a
origem da voz. O play SHALL enviar o id qualificado; quando a tela pedir uma frase
específica (teste cego), a prévia SHALL enviar também o `texto`.

#### Scenario: Ouvir uma opção da lista (teste automatizado)
- **WHEN** a lista está aberta, a voz selecionada é `kokoro/pf_dora` e o usuário clica no play da opção `eleven/abc123`
- **THEN** a API de prévia é chamada com `eleven/abc123`, o áudio toca e a seleção continua `kokoro/pf_dora`

#### Scenario: Sem voz (teste automatizado)
- **WHEN** o seletor está sem voz
- **THEN** o botão "Ouvir" fica desabilitado

#### Scenario: Prévia na etapa Voz (verificação na tela)
- **WHEN** o usuário abre o seletor da Lurdes e clica no play de uma voz Kokoro e de uma ElevenLabs
- **THEN** ouve as duas frases, uma de cada vez, sem trocar a voz da Lurdes

#### Scenario: Prévia no card do personagem (verificação na tela)
- **WHEN** o usuário clica em "Ouvir" ao lado do campo Voz do card da Bia
- **THEN** ouve a frase com a voz da Bia, e o card não fica com alteração por salvar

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
No seletor de voz de um personagem com gênero definido, a lista SHALL mostrar só as
vozes desse gênero, mais a voz já selecionada quando ela for de outro gênero. Sem
gênero (e no seletor do narrador) a lista SHALL mostrar todas as vozes. Em todos os
seletores, as vozes em português SHALL vir primeiro e, dentro do grupo, as vozes Kokoro
antes das ElevenLabs, mantendo a ordem original dentro de cada provedor. Voz com idioma
desconhecido SHALL ficar no fim. No card, o filtro SHALL seguir o gênero escolhido no
próprio card, mesmo antes de salvar.

#### Scenario: Filtro e ordem (teste automatizado)
- **WHEN** o seletor recebe `kokoro/af_heart`, `kokoro/pf_dora`, `eleven/abc123` (pt-BR), `kokoro/pf_dora:60+if_sara:40` e `kokoro/xx`, o gênero `feminino` e a voz selecionada `kokoro/pm_alex`
- **THEN** a lista é `kokoro/pf_dora`, `kokoro/pf_dora:60+if_sara:40`, `eleven/abc123`, `kokoro/af_heart`, `kokoro/pm_alex`

#### Scenario: Gênero trocado no card (teste automatizado)
- **WHEN** o usuário troca o gênero da Bia para `masculino` no card, sem salvar
- **THEN** a lista de vozes do card passa a mostrar as masculinas

### Requirement: Origem da voz no seletor
Cada opção da lista do seletor de voz SHALL mostrar uma etiqueta com a origem vinda do
catálogo: "Original" para a voz nativa, "Mistura" para as misturas do Kokoro, "Ajuste"
para as vozes derivadas por tom/velocidade, "Clonada" para a voz clonada, "Biblioteca"
para a voz de biblioteca e "Design" para a voz de design. A etiqueta de idioma SHALL
mostrar "Português" para `pt-BR` e o nome do idioma para os demais; idioma desconhecido
SHALL mostrar "Outro idioma". O chip do provedor SHALL acompanhar a origem.

#### Scenario: Etiquetas por origem (teste automatizado)
- **WHEN** a lista tem `kokoro/pf_dora` (original), `kokoro/pf_dora:60+if_sara:40` (mistura), `kokoro/pm_alex@tom+3` (ajuste) e `eleven/abc123` (clonada)
- **THEN** as etiquetas são "Original", "Mistura", "Ajuste" e "Clonada", com os chips "Local" e "ElevenLabs" nos provedores certos

### Requirement: Dono da voz e continuidade
Todo seletor de voz de personagem ou do narrador (etapa Voz, card de personagem e tela
do episódio) SHALL mostrar um marcador com o nome do dono da voz, e cada opção já usada
por outro dono SHALL mostrar "usada por <nome>". Se o dono tem `episodios_com_audio`,
escolher outra voz SHALL mostrar um alerta "<nome> já fala com outra voz no episódio
<n> (ou nos episódios <lista>). Trocar muda a voz que o público já conhece.", sem
impedir a troca. Se a troca mudar o provedor, o alerta SHALL acrescentar que as cenas
com áudio ficarão desatualizadas e precisarão ser geradas de novo.

#### Scenario: Alerta sem bloqueio (teste automatizado)
- **WHEN** a Lia tem áudio no episódio 1 e o usuário escolhe outra voz para ela
- **THEN** o alerta aparece citando o episódio 1, e a nova voz é salva

#### Scenario: Troca de provedor (teste automatizado)
- **WHEN** a Lia tem áudio em Kokoro e o usuário escolhe uma voz ElevenLabs
- **THEN** o alerta cita o episódio com áudio e avisa que as cenas ficarão desatualizadas

#### Scenario: Voz nova sem alerta (teste automatizado)
- **WHEN** o personagem ainda não tem falas com áudio
- **THEN** trocar a voz não mostra alerta

## ADDED Requirements

### Requirement: Teste cego de vozes
A configuração de voz SHALL ter o botão "Testar vozes", que abre um modal com papel,
frase de até 300 caracteres, quatro candidatos (dois Kokoro e dois ElevenLabs) e o custo
das prévias pagas. Os players SHALL ser anônimos (A–D) até "Revelar", e a escolha SHALL
ser salva pelas rotas existentes. Fechar sem salvar SHALL NOT alterar nada. Com um
provedor indisponível, o modal SHALL avisar e oferecer quatro candidatos do provedor
disponível.

#### Scenario: Quatro candidatos anônimos (teste automatizado)
- **WHEN** o modal abre com os dois provedores disponíveis, gênero `feminino` e voz `adulto`
- **THEN** mostra quatro players A/B/C/D, dois Kokoro e dois ElevenLabs, sem revelar nome ou provedor

#### Scenario: Revelar e salvar (teste automatizado)
- **WHEN** o usuário ouve os quatro, clica em "Revelar" e escolhe o candidato B para a Lurdes
- **THEN** o modal mostra quem é B e salva a voz da Lurdes pela rota de personagem

#### Scenario: Custo antes das prévias (teste automatizado)
- **WHEN** os quatro candidatos incluem duas vozes ElevenLabs e a frase tem 120 caracteres
- **THEN** o modal mostra o custo estimado antes de gerar e não gera áudio pago sem confirmação

#### Scenario: Provedor ausente (teste automatizado)
- **WHEN** a chave do ElevenLabs não está configurada
- **THEN** o modal avisa e oferece quatro candidatos Kokoro, sem players ElevenLabs

#### Scenario: Teste na tela (verificação na tela)
- **WHEN** o usuário roda o teste com a chave real e ouve os quatro candidatos
- **THEN** consegue revelar, escolher e salvar a voz sem sair da tela

### Requirement: Custo da voz visível
A aba Configurações e o cabeçalho do episódio SHALL mostrar um cartão com os caracteres
previstos por provedor, os créditos estimados, os reais estimados, a cota mensal e o
restante. Em 80% ou mais da cota, o cartão SHALL mostrar um alerta. Antes de sintetizar
um lote com voz paga, a tela SHALL pedir confirmação e enviar `confirmar_custo: true`;
cancelar SHALL NOT enfileirar nada.

#### Scenario: Cartão de custo (teste automatizado)
- **WHEN** o projeto tem 10.000 caracteres de fala, 7.000 em ElevenLabs e 3.000 em Kokoro
- **THEN** o cartão mostra 7.000 caracteres pagos, os créditos correspondentes, a estimativa em reais e o restante da cota

#### Scenario: Aviso de 80% (teste automatizado)
- **WHEN** o realizado chega a 80% da cota
- **THEN** o cartão mostra o alerta de cota e a sugestão de usar Kokoro ou revisar o plano

#### Scenario: Confirmação do lote (teste automatizado)
- **WHEN** o usuário clica em "Sintetizar todas" num projeto com voz paga e confirma
- **THEN** o pedido envia `confirmar_custo: true` e os jobs são enfileirados

#### Scenario: Cartão na tela (verificação na tela)
- **WHEN** o usuário abre a aba Configurações de um projeto com as duas vozes
- **THEN** vê os caracteres, os créditos, a estimativa em reais e o restante da cota sem precisar gerar áudio
