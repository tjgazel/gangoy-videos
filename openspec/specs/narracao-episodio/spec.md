# narracao-episodio Specification

## Purpose
Dá à fala de cada cena o tempo real de cada palavra, alinhado ao texto do roteiro, para que a narração do episódio defina o ritmo dos cortes e da legenda.

## Requirements

### Requirement: Tempo por palavra da fala da cena
Ao sintetizar a voz de uma cena com transcritor instalado, o sistema SHALL transcrever o `audio.wav` com tempo por palavra e guardar na cena a lista de palavras (`texto`, `inicio`, `fim` em segundos, crescentes e dentro da duração do áudio), junto com a assinatura da voz que as gerou. A mesma transcrição SHALL servir à checagem de pronúncia, sem transcrever duas vezes.

#### Scenario: Palavras gravadas após a síntese (teste automatizado)
- **WHEN** o job `sintetizar_voz` conclui a cena 2 com um transcritor fake que devolve 3 palavras com tempos
- **THEN** a cena 2 passa a ter 3 palavras com `inicio` ≤ `fim`, em ordem crescente, e o transcritor foi chamado uma única vez

#### Scenario: Sem transcritor (teste automatizado)
- **WHEN** o job `sintetizar_voz` conclui sem transcritor instalado
- **THEN** a cena fica sem palavras e com pronúncia `nao_verificada`, e o job não falha

### Requirement: Alinhamento das palavras ao roteiro
As palavras guardadas SHALL ser as do texto falado da cena (sem rubricas), na grafia do roteiro, com os tempos vindos da transcrição. Palavra do roteiro sem correspondente na transcrição SHALL receber tempo interpolado entre as vizinhas; palavra ouvida que não está no roteiro SHALL ser descartada.

#### Scenario: Grafia do roteiro preservada (teste automatizado)
- **WHEN** o roteiro diz "Em 1914, o arquiduque morreu." e a transcrição devolve "em 1914 o arquiduk morreu"
- **THEN** as palavras guardadas são "Em", "1914,", "o", "arquiduque", "morreu.", e "arquiduque" recebe o tempo de "arquiduk" (troca na mesma posição entre palavras iguais)

#### Scenario: Palavra não ouvida (teste automatizado)
- **WHEN** a palavra do meio de três não aparece na transcrição
- **THEN** ela recebe `inicio` igual ao `fim` da anterior e `fim` igual ao `inicio` da seguinte

### Requirement: Transcrição das falas já sintetizadas
O sistema SHALL oferecer um job `transcrever_palavras` por cena que só transcreve o `audio.wav` existente e grava as palavras, sem nova síntese, para cenas com áudio e sem palavras (ou com palavras de outra assinatura de voz). O job SHALL rodar sem ocupar a GPU.

#### Scenario: Áudio antigo sem palavras (teste automatizado)
- **WHEN** o job `transcrever_palavras` roda numa cena com `audio.wav` e sem palavras
- **THEN** a cena passa a ter as palavras e o `audio.wav` não é alterado

### Requirement: Narração do episódio
A narração do episódio SHALL ser a sequência das falas das cenas na ordem, cada uma com o seu áudio e a sua voz, separadas por uma pausa entre cenas (padrão 0,4 s). Cena sem texto falado SHALL ocupar a duração de cena do projeto, em silêncio. Cena com fala e sem áudio ou sem palavras SHALL ser listada como pendência da narração.

#### Scenario: Pendências da narração (teste automatizado)
- **WHEN** o episódio tem a cena 1 com áudio e palavras, a 2 com fala e sem áudio e a 3 com áudio e sem palavras
- **THEN** as pendências citam a cena 2 (falta a voz) e a cena 3 (falta o tempo das palavras)
