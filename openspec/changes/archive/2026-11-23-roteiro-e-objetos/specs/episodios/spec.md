# Spec Delta

## MODIFIED Requirements

### Requirement: Prompt do bloco
O prompt do bloco SHALL levar o resumo do episódio, a lista dos momentos (ou trechos) do episódio com o do bloco marcado, a descrição curta de todas as cenas já escritas no episódio (no bloco 1, as últimas falas do episódio anterior), a duração alvo e, sob "Memória da história", a memória dos episódios concluídos. SHALL pedir que não repita acontecimentos já escritos nem conte os momentos seguintes. Acima de 8.000 caracteres, as memórias mais antigas SHALL ser cortadas primeiro.

#### Scenario: Continuidade entre blocos (teste automatizado)
- **WHEN** o bloco 2 de um episódio é gerado depois do bloco 1
- **THEN** o prompt do bloco 2 contém o momento 2 e a última fala gravada no bloco 1

#### Scenario: Memória dos episódios anteriores (teste automatizado)
- **WHEN** os episódios 1 e 2 estão concluídos com memória e o episódio 3 é gerado
- **THEN** o prompt do bloco 1 do episódio 3 contém as duas memórias, a do 1 antes da do 2

#### Scenario: Memória longa cortada (teste automatizado)
- **WHEN** as memórias concluídas somam 12.000 caracteres
- **THEN** o trecho de memória do prompt tem no máximo 8.000 caracteres, e a memória do episódio anterior está inteira

#### Scenario: Momentos e cenas já escritas (teste automatizado)
- **WHEN** o episódio tem os momentos "caminha na praia", "encontra o ovo" e "esconde o ovo", e o bloco 2 é gerado depois de o bloco 1 gravar 5 cenas
- **THEN** o prompt do bloco 2 lista os três momentos com o segundo marcado como atual, traz a descrição das 5 cenas do bloco 1 e pede para não repetir esses acontecimentos nem contar "esconde o ovo"

#### Scenario: Cenas escritas longas cortadas (teste automatizado)
- **WHEN** as cenas já escritas do episódio somam mais de 6.000 caracteres de descrição
- **THEN** o prompt leva as mais recentes até 6.000 caracteres, e a última cena escrita está inteira

#### Scenario: Episódio sem repetição (verificação na tela)
- **WHEN** o episódio 1 de "As aventuras de Léo e o Dragão" é gerado de novo
- **THEN** o achado do ovo acontece uma vez só, e cada momento aparece na ordem do plano
