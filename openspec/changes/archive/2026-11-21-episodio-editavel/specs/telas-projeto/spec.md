## ADDED Requirements

### Requirement: Tela de edição do episódio
Clicar no card de um episódio com cenas no Roteiro SHALL abrir `/projetos/:id/episodios/:n`, com as cenas do episódio em cards: imagem (ou vazio), fala, falante, prompt visual, duração e os estados de voz, imagem e vídeo (pronta, pendente, desatualizada ou gerando). Cada card SHALL ter "Salvar", "Gerar voz", "Gerar imagem", "Gerar vídeo" e "Pedir à IA". O topo SHALL ter "Gerar o pendente do episódio", com o total do que será gerado.

#### Scenario: Editar e gerar a voz (teste automatizado)
- **WHEN** com a API mockada, o usuário muda a fala da cena 2, salva e clica em "Gerar voz"
- **THEN** a tela chama a edição da cena com o texto novo e depois a voz da cena 2

#### Scenario: Estado desatualizado (teste automatizado)
- **WHEN** o estado mockado traz a voz da cena 2 desatualizada
- **THEN** o card da cena 2 mostra o chip "Desatualizada" na voz

#### Scenario: Corrigir um episódio na tela (verificação na tela)
- **WHEN** o usuário abre o episódio 1 pelo card, corrige uma fala, gera a voz e a imagem só daquela cena
- **THEN** a cena mostra o áudio e a imagem novos, e as outras cenas não mudam

### Requirement: Pedir à IA na cena
"Pedir à IA" SHALL abrir um diálogo com a escolha entre fala e imagem e o campo "O que mudar?". Quando a sugestão chega, o diálogo SHALL mostrar o antes e o depois, com "Usar" (grava na cena; na imagem, também gera a imagem) e "Descartar". Havendo proposta de ficha, SHALL mostrá-la com uma caixa "Corrigir também a ficha de <nome>", desmarcada, que grava a ficha só se marcada.

#### Scenario: Aceitar a imagem sem a ficha (teste automatizado)
- **WHEN** a sugestão mockada traz prompt e ficha da Lia, e o usuário clica "Usar" sem marcar a caixa
- **THEN** a tela salva o `prompt_visual` da cena e gera a imagem, sem alterar a Lia

### Requirement: Dono da voz e continuidade
Todo seletor de voz de personagem ou do narrador (etapa Voz, card de personagem e tela do episódio) SHALL mostrar um marcador com o nome do dono da voz, e cada opção já usada por outro dono SHALL mostrar "usada por <nome>". Se o dono tem `episodios_com_audio`, escolher outra voz SHALL mostrar um alerta "<nome> já fala com outra voz no episódio <n> (ou nos episódios <lista>). Trocar muda a voz que o público já conhece.", sem impedir a troca.

#### Scenario: Alerta sem bloqueio (teste automatizado)
- **WHEN** a Lia tem áudio no episódio 1 e o usuário escolhe outra voz para ela
- **THEN** o alerta aparece citando o episódio 1, e a nova voz é salva

#### Scenario: Voz nova sem alerta (teste automatizado)
- **WHEN** o personagem ainda não tem falas com áudio
- **THEN** trocar a voz não mostra alerta

### Requirement: Lore editável no Roteiro
A etapa Roteiro SHALL mostrar a ideia do projeto num campo editável. Salvar uma ideia diferente SHALL abrir um aviso de que o plano e as cenas serão gerados de novo e, confirmado, gravar a ideia e gerar o enredo.

#### Scenario: Editar a lore (teste automatizado)
- **WHEN** o usuário muda a ideia, salva e confirma o aviso
- **THEN** a tela atualiza o projeto com a ideia nova e chama a geração do enredo

### Requirement: Arquivos da montagem
A etapa Montagem SHALL listar, para cada vídeo final exportado, os nomes da legenda `.srt`, da `.vtt` e do áudio `.m4a` gravados ao lado dele.

#### Scenario: Legenda listada (verificação na tela)
- **WHEN** o usuário exporta um episódio
- **THEN** a Montagem mostra o vídeo, a legenda e o áudio desse episódio
