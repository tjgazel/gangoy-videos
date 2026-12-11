## MODIFIED Requirements

### Requirement: Cabeçalho do episódio
`/projetos/:id/episodios/:n` SHALL mostrar "Episódio N · título", as setas para o episódio anterior e o seguinte, o resumo de passos deste episódio (cenas, voz, imagem e vídeo prontos sobre o total, e o vídeo final), "Assistir episódio" e "Gerar episódio inteiro" (o que falta em todas as cenas, com efeitos e música). As ações por tipo ("Gerar vozes", "Gerar imagens", "Gerar vídeos") SHALL ficar em "Avançado"; "Gerar vídeos" SHALL ficar desabilitado sem cena `video_ia` pendente ou sem o kit `video_ia` instalado. O 409 de prompt sem inglês SHALL mostrar o aviso com "Completar as traduções".

#### Scenario: Próximo episódio (teste automatizado)
- **WHEN** o usuário está no episódio 1 e clica na seta para a direita
- **THEN** a rota vira `/projetos/:id/episodios/2`

#### Scenario: Gerar só as vozes (teste automatizado)
- **WHEN** o usuário abre "Avançado" e clica em "Gerar vozes"
- **THEN** a tela chama a mídia do episódio com `tipos: ["voz"]` e aplica os jobs devolvidos na fila

#### Scenario: Gerar episódio inteiro (teste automatizado)
- **WHEN** o usuário clica em "Gerar episódio inteiro"
- **THEN** a tela chama a mídia do episódio sem `tipos`, e os botões por tipo não aparecem fora de "Avançado"

#### Scenario: Gerar vídeos sem cena de vídeo IA (teste automatizado)
- **WHEN** o episódio só tem cenas `imagem` e `grafico`, ou tem cena `video_ia` pendente sem o kit `video_ia`
- **THEN** "Gerar vídeos" fica desabilitado; com a cena pendente e o kit instalado, fica habilitado

### Requirement: Card de cena simples
As cenas SHALL aparecer numa grade fluida (largura mínima de 440 px). Cada card SHALL mostrar a duração, o seletor de tipo ("Gráfico", "Imagem" ou "Vídeo IA", este só quando o visual permite), um selo único de estado ("Pronta", "Falta gerar", "Desatualizada", "Gerando" com progresso ou "Erro" com a mensagem), o player da cena (na cena de gráfico, o gráfico desenhado), a fala (legenda) e quem fala, editáveis, com "Salvar", "Gerar cena" e "Pedir à IA". Na cena de gráfico, o card SHALL mostrar o editor do gráfico (modelo e campos). Em "Avançado", recolhido, SHALL ficar o resto: os pares Imagem e Movimento em português e inglês com a tradução, o par Efeito sonoro, a duração e "Gerar voz", "Gerar imagem" e "Gerar vídeo".

#### Scenario: Card recolhido (teste automatizado)
- **WHEN** a tela mostra uma cena com tudo gerado
- **THEN** o card mostra o seletor de tipo, o player, a fala, o falante, "Gerar cena" e "Pedir à IA", e os pares de prompt e de efeito só aparecem ao abrir "Avançado"

#### Scenario: Selo único (teste automatizado)
- **WHEN** a cena tem voz pronta e imagem desatualizada
- **THEN** o card mostra só o selo "Desatualizada"

#### Scenario: Trocar para gráfico (teste automatizado)
- **WHEN** o usuário escolhe "Gráfico" no seletor, escolhe o modelo "Número", preenche valor e rótulo e salva
- **THEN** a tela envia `tipo` `grafico` e o `grafico` no `PATCH` da cena, e o card passa a mostrar o editor do gráfico

#### Scenario: Visual sem vídeo IA (teste automatizado)
- **WHEN** o projeto está em `livro_ilustrado`
- **THEN** o seletor de tipo não oferece "Vídeo IA"

#### Scenario: Editar um gráfico (verificação na tela)
- **WHEN** o usuário muda o título de uma cartela e salva
- **THEN** o player do card mostra o título novo com as cores, a fonte e o logo do canal

### Requirement: Assistir episódio
"Assistir episódio" SHALL tocar o episódio no player do Estúdio a partir da linha do tempo, com as cenas, os gráficos, a narração, a música, os efeitos e a legenda palavra a palavra exatamente como no render final. Cena com visual `espera` SHALL aparecer como uma tela de espera com "Cena N ainda não gerada", pelo tempo da cena. O player SHALL ter play, pausa, cena anterior e seguinte, e mostrar "Cena N de M" pela cena sob a agulha.

#### Scenario: Sequência com cena faltando (teste automatizado)
- **WHEN** a linha do tempo tem 3 cenas e a 2 tem visual `espera`
- **THEN** o player mostra a espera "Cena 2 ainda não gerada" no intervalo da cena 2 e "Cena 3 de 3" depois dele

#### Scenario: Assistir antes de exportar (verificação na tela)
- **WHEN** o usuário clica em "Assistir episódio" no episódio 1 de uma série com linha do tempo montada
- **THEN** as cenas e os gráficos tocam em sequência, cortando na fala, com voz, música, efeitos e legenda queimada, sem ele ter exportado nada

### Requirement: Referências no card da cena
O card da cena SHALL mostrar, junto do player, as miniaturas das referências que a cena consulta, com o nome de cada ficha, e a lista das fichas presentes sem referência aprovada, só como aviso: a geração da cena SHALL continuar disponível. Cena sem fichas presentes e cena do tipo `grafico` SHALL não mostrar essa área; nas cenas `imagem` e `video_ia` (inclusive a caída para imagem), a área segue as referências da imagem.

#### Scenario: Miniaturas e faltas (teste automatizado)
- **WHEN** o estado da cena traz as referências da "Ana" e da "Cabana" e o "Léo" sem referência
- **THEN** o card mostra as duas miniaturas com os nomes e o texto "Sem referência: Léo", e o botão de gerar a cena continua habilitado

#### Scenario: Cena sem fichas (teste automatizado)
- **WHEN** o estado da cena vem sem referências e sem fichas presentes
- **THEN** o card não mostra a área de referências

#### Scenario: Cena de gráfico (teste automatizado)
- **WHEN** a cena é `grafico` e tem a "Ana", com referência aprovada, entre os presentes
- **THEN** o card mostra o editor do gráfico e não mostra a área de referências; trocada para "Imagem" e salva, a área volta com a miniatura da Ana

## ADDED Requirements

### Requirement: Queda de vídeo IA visível no card
O card de uma cena `video_ia` caída para imagem SHALL mostrar "vídeo IA: caiu para imagem" com o motivo (kit ausente ou falta de memória).

#### Scenario: Motivo da queda (teste automatizado)
- **WHEN** o estado de render traz a cena 3 caída para imagem por falta de memória
- **THEN** o card da cena 3 mostra "vídeo IA: caiu para imagem" e o motivo "faltou memória de vídeo"

### Requirement: Painel de música do episódio
A tela SHALL mostrar o painel "Música" com os blocos do episódio: a cena inicial, o clima em português, o estado ("Falta gerar", "Gerando", "Pronta" ou "Desatualizada") e um player da faixa pronta. Sem o kit `base`, o painel SHALL avisar que música e efeitos precisam do kit "Base de áudio" e oferecer instalá-lo na tela Modelos; sem blocos, SHALL dizer que o episódio não tem música.

#### Scenario: Blocos e estados (teste automatizado)
- **WHEN** o episódio tem 2 blocos, o 1 com faixa pronta e o 2 sem faixa
- **THEN** o painel mostra os dois com a cena inicial e o clima, o bloco 1 "Pronta" com player e o 2 "Falta gerar"

#### Scenario: Kit base ausente (teste automatizado)
- **WHEN** o kit `base` não está instalado
- **THEN** o painel mostra o aviso com o kit "Base de áudio" e o link para a tela Modelos

#### Scenario: Ouvir a música do bloco (verificação na tela)
- **WHEN** o usuário toca a faixa do bloco 1 no painel
- **THEN** ouve uma música instrumental, sem voz, no clima descrito
