# checagem-pronuncia Specification

## Purpose
Garantir que o áudio de cada cena diga o texto do roteiro: o transcritor local (faster-whisper na CPU) compara o que foi ouvido com o texto, marca a cena como ok, a revisar ou não verificada e, nas vozes locais, gera de novo até duas vezes antes de pedir revisão.

## Requirements

### Requirement: Checagem de pronúncia da cena
Depois de sintetizar o áudio de uma cena, o sistema SHALL transcrever o áudio com o transcritor local e calcular a semelhança com o texto falado, normalizando os dois: minúsculas, sem pontuação, números por extenso.
- A semelhança SHALL ser 1 menos a taxa de erro de palavras.
- O limite padrão SHALL ser 0,85.
- O resultado SHALL ser gravado na cena: semelhança, trecho divergente e data.

#### Scenario: Áudio fiel (teste automatizado)
- **WHEN** o transcritor simulado devolve o mesmo texto da cena, com outra pontuação
- **THEN** a semelhança é 1 e a cena fica "ok"

#### Scenario: Palavra trocada (teste automatizado)
- **WHEN** o texto é "o dragão voou sobre a aldeia" e a transcrição é "o dragão vou sobre a aldeia"
- **THEN** a semelhança fica abaixo de 1 e o trecho divergente aponta "voou" → "vou"

### Requirement: Checagem sem transcritor
Sem o transcritor instalado, a checagem SHALL ser pulada e a cena SHALL ficar "não verificada", sem falhar o job.

#### Scenario: Sem transcritor (teste automatizado)
- **WHEN** o transcritor não está instalado
- **THEN** o job conclui, o áudio é gravado e a cena fica "não verificada"

### Requirement: Nova tentativa automática nas vozes locais
Quando a semelhança ficar abaixo do limite numa voz local (Kokoro ou VoxCPM2), o sistema SHALL sintetizar de novo, até 2 vezes, e ficar com a melhor tentativa. Na segunda tentativa, o VoxCPM2 SHALL usar outra semente.
- Uma voz paga (ElevenLabs) SHALL NOT ser sintetizada de novo automaticamente: a cena só é marcada.
- Se nenhuma tentativa atingir o limite, a cena SHALL ficar "Pronúncia a revisar".

#### Scenario: Segunda tentativa acerta (teste automatizado)
- **WHEN** a primeira transcrição fica em 0,6 e a segunda em 0,95, numa voz VoxCPM2
- **THEN** o áudio gravado é o da segunda tentativa, feita com outra semente, e a cena fica "ok"

#### Scenario: Voz paga não repete (teste automatizado)
- **WHEN** uma cena ElevenLabs fica em 0,6
- **THEN** o provedor é chamado uma vez só, o consumo registra uma síntese e a cena fica "Pronúncia a revisar"

#### Scenario: Esgota as tentativas (teste automatizado)
- **WHEN** as três tentativas de uma voz local ficam abaixo do limite
- **THEN** o áudio gravado é o de maior semelhança e a cena fica "Pronúncia a revisar"
