## MODIFIED Requirements

### Requirement: Composição única da linha do tempo
Uma única composição SHALL desenhar a linha do tempo, usada tanto pelo player do app quanto pelo render final: a trilha `cenas` (gráfico, vídeo, imagem animada ou tela de espera "Cena N ainda não gerada"), a trilha `narracao` (o áudio de cada fala no seu início), a trilha `legenda`, a trilha `musica` e a trilha `efeitos`. A duração em quadros SHALL ser `ceil(duracao_s × fps)`.

#### Scenario: Quadro de cada cena (teste automatizado)
- **WHEN** a composição recebe uma linha do tempo com cenas em [0; 2,4] e [2,4; 5,8] a 30 fps
- **THEN** no quadro 71 aparece a cena 1, no quadro 72 a cena 2, e a duração é 174 quadros

#### Scenario: Música e efeitos tocados (teste automatizado)
- **WHEN** a composição recebe um item de música em [0; 26,5] e um efeito em [18; 21]
- **THEN** o áudio da música toca de 0 a 26,5 s com o volume por quadro da regra de ducking, e o efeito de 18 a 21 s com volume 0,6

## ADDED Requirements

### Requirement: Imagem animada no Remotion
A cena com visual `imagem` SHALL ser animada só na composição, com um movimento de câmera sobre a imagem escolhido de forma determinística pela seed da cena e contínuo na duração toda da cena, sem arquivo de vídeo intermediário.

#### Scenario: Mesma seed, mesmo movimento (teste automatizado)
- **WHEN** o movimento é calculado duas vezes para a mesma seed e para um conjunto de seeds variadas
- **THEN** a mesma seed dá o mesmo movimento, e as seeds variadas cobrem mais de um movimento

#### Scenario: Movimento suave (verificação na tela)
- **WHEN** o usuário assiste a uma cena de imagem de 10 s no player do Estúdio
- **THEN** a imagem se move de forma contínua, sem saltos nem bordas vazias

### Requirement: Gráfico desenhado na composição
A cena com visual `grafico` SHALL ser desenhada pela composição com a `marca` da linha do tempo, conforme a spec `graficos-cena`, entrando no instante indicado pelo item.

#### Scenario: Gráfico antes e depois da entrada (teste automatizado)
- **WHEN** um item `grafico` de `numero` entra em 1,2 s dentro de uma cena que começa em 10 s, a 30 fps
- **THEN** no quadro 330 o número ainda não aparece, e no quadro 340 aparece na `cor_destaque` da marca
