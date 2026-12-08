# Spec Delta

## MODIFIED Requirements

### Requirement: Cabeçalho do episódio
`/projetos/:id/episodios/:n` SHALL mostrar "Episódio N · título", as setas para o episódio anterior e o seguinte, o resumo de passos deste episódio (cenas, voz, imagem e vídeo prontos sobre o total, e o vídeo final), "Assistir episódio" e "Gerar episódio inteiro" (o que falta em todas as cenas). As ações por tipo ("Gerar vozes", "Gerar imagens", "Gerar vídeos") SHALL ficar em "Avançado". O 409 de prompt sem inglês SHALL mostrar o aviso com "Completar as traduções".

#### Scenario: Próximo episódio (teste automatizado)
- **WHEN** o usuário está no episódio 1 e clica na seta para a direita
- **THEN** a rota vira `/projetos/:id/episodios/2`

#### Scenario: Gerar só as vozes (teste automatizado)
- **WHEN** o usuário abre "Avançado" e clica em "Gerar vozes"
- **THEN** a tela chama a mídia do episódio com `tipos: ["voz"]` e aplica os jobs devolvidos na fila

#### Scenario: Gerar episódio inteiro (teste automatizado)
- **WHEN** o usuário clica em "Gerar episódio inteiro"
- **THEN** a tela chama a mídia do episódio sem `tipos`, e os botões por tipo não aparecem fora de "Avançado"

## REMOVED Requirements

### Requirement: Cenas em cards completos
**Reason**: o card fica simples, com o player e a fala à vista e o resto em "Avançado".
**Migration**: tela-episodio, "Card de cena simples" e "Prévia da cena com voz e legenda".

### Requirement: Ações no card da cena
**Reason**: os botões de gerar por tipo dão lugar a "Gerar cena".
**Migration**: tela-episodio, "Gerar cena no card" e "Card de cena simples" (os botões por tipo ficam em "Avançado").

## ADDED Requirements

### Requirement: Card de cena simples
As cenas SHALL aparecer numa grade fluida (largura mínima de 440 px). Cada card SHALL mostrar a duração, um selo único de estado ("Pronta", "Falta gerar", "Desatualizada", "Gerando" com progresso ou "Erro" com a mensagem), o player da cena, a fala (legenda) e quem fala, editáveis, com "Salvar", "Gerar cena" e "Pedir à IA". Em "Avançado", recolhido, SHALL ficar o resto: os pares Imagem e Movimento em português e inglês com a tradução, a duração e "Gerar voz", "Gerar imagem" e "Gerar vídeo".

#### Scenario: Card recolhido (teste automatizado)
- **WHEN** a tela mostra uma cena com tudo gerado
- **THEN** o card mostra o player, a fala, o falante, "Gerar cena" e "Pedir à IA", e os pares de prompt só aparecem ao abrir "Avançado"

#### Scenario: Selo único (teste automatizado)
- **WHEN** a cena tem voz pronta e imagem desatualizada
- **THEN** o card mostra só o selo "Desatualizada"

### Requirement: Prévia da cena com voz e legenda
O play do card SHALL tocar o vídeo da cena (ou a imagem, sem vídeo) junto com o áudio da voz e mostrar por cima a legenda da prévia do episódio, trocando de legenda no tempo certo. Sem áudio, SHALL tocar só o vídeo e mostrar a fala inteira.

#### Scenario: Legenda no tempo (teste automatizado)
- **WHEN** a cena tem duas legendas (0 a 4,5 s e 4,5 a 9 s) e o player está em 5 s
- **THEN** a legenda mostrada é a segunda

#### Scenario: Ouvir e ver juntos (verificação na tela)
- **WHEN** o usuário dá play numa cena com vídeo e voz
- **THEN** ouve a voz, vê o vídeo e lê a legenda, que acompanha a fala

### Requirement: Gerar cena no card
"Gerar cena" SHALL chamar a rota de gerar a cena, que faz só o que falta ou está desatualizado. Com tudo em dia, o botão SHALL virar "Gerar de novo" e pedir confirmação antes de refazer tudo. Com edição não salva, SHALL ficar desabilitado com "Salve para gerar".

#### Scenario: Gerar o que falta (teste automatizado)
- **WHEN** a cena tem a imagem desatualizada e o usuário clica em "Gerar cena"
- **THEN** a tela chama a rota de gerar a cena sem `refazer` e aplica os jobs na fila

#### Scenario: Gerar de novo com confirmação (teste automatizado)
- **WHEN** a cena está em dia, o usuário clica em "Gerar de novo" e confirma
- **THEN** a tela chama a rota com `refazer: true`; cancelar não chama nada

### Requirement: Assistir episódio
"Assistir episódio" SHALL abrir um player que toca as cenas do episódio em sequência, cada uma com o vídeo (ou a imagem), a voz e as legendas da prévia. Cena sem vídeo nem imagem SHALL aparecer como uma tela de espera com "Cena N ainda não gerada", pela duração da cena. O player SHALL ter play, pausa, cena anterior e seguinte, e mostrar "Cena N de M".

#### Scenario: Sequência com cena faltando (teste automatizado)
- **WHEN** o episódio tem 3 cenas e a 2 não tem imagem
- **THEN** o player toca a 1, mostra a espera "Cena 2 ainda não gerada" e passa para a 3

#### Scenario: Assistir antes de exportar (verificação na tela)
- **WHEN** o usuário clica em "Assistir episódio" no episódio 1 do Gênesis
- **THEN** as cenas tocam em sequência, com voz e legenda, sem ele ter exportado nada
