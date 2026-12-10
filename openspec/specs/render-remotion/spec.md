# render-remotion Specification

## Purpose
Transforma a linha do tempo do episódio em vídeo, localmente e sem serviço pago, com a mesma composição no preview do app e no MP4 final, incluindo legenda queimada no estilo do canal e volume no padrão do YouTube.

## Requirements

### Requirement: Composição única da linha do tempo
Uma única composição SHALL desenhar a linha do tempo, usada tanto pelo player do app quanto pelo render final: a trilha `cenas` (vídeo, imagem com Ken Burns ou tela de espera "Cena N ainda não gerada"), a trilha `narracao` (o áudio de cada fala no seu início) e a trilha `legenda`. A duração em quadros SHALL ser `ceil(duracao_s × fps)`.

#### Scenario: Quadro de cada cena (teste automatizado)
- **WHEN** a composição recebe uma linha do tempo com cenas em [0; 2,4] e [2,4; 5,8] a 30 fps
- **THEN** no quadro 71 aparece a cena 1, no quadro 72 a cena 2, e a duração é 174 quadros

### Requirement: Legenda queimada palavra a palavra
A legenda SHALL ser desenhada no vídeo, um bloco por vez, com a palavra falada no momento destacada na `cor_destaque` e as demais na cor do texto, usando a fonte dos títulos e as cores da marca do canal da série, salvo ajuste de estilo do episódio. Fora dos blocos, nenhuma legenda aparece.

#### Scenario: Palavra destacada (teste automatizado)
- **WHEN** o quadro está dentro do tempo da 2ª palavra de um bloco de 4 e o canal tem `cor_destaque` `#F5B700`
- **THEN** o bloco mostra as 4 palavras, só a 2ª com a cor `#F5B700`, na fonte dos títulos do canal

#### Scenario: Legenda na tela (verificação na tela)
- **WHEN** o usuário toca o episódio no Estúdio de um canal com fonte Bebas Neue
- **THEN** a legenda aparece embaixo, em Bebas Neue, acompanhando a fala palavra a palavra

### Requirement: Render local do episódio
O render SHALL rodar como job da fila, no computador do usuário, gerando um MP4 H.264 com áudio AAC na resolução e fps da linha do tempo, gravado primeiro num arquivo temporário e renomeado ao concluir. O job SHALL reportar progresso pelos quadros renderizados e SHALL poder ser cancelado, apagando o temporário.

#### Scenario: Render de 3 s real (teste automatizado)
- **WHEN** o navegador do render está instalado e uma linha do tempo de 3 s com uma imagem e um áudio é renderizada
- **THEN** o MP4 tem faixa de vídeo e de áudio e duração de 3 s (tolerância de 0,2 s); sem o navegador o teste é pulado

#### Scenario: Cancelamento (teste automatizado)
- **WHEN** o job de render é cancelado no meio, com o renderizador fake
- **THEN** o job termina `interrompido` e nenhum arquivo final ou temporário fica na pasta

### Requirement: Navegador do render
O navegador headless usado pelo render SHALL ser uma ferramenta do painel Ferramentas, detectada e instalada pelo app na pasta de ferramentas. Sem ele, o job de render SHALL falhar com mensagem e sugestão em pt-BR que apontam o painel Ferramentas.

#### Scenario: Navegador ausente (teste automatizado)
- **WHEN** o job de render roda e o painel Ferramentas não detecta o navegador do render
- **THEN** o job falha com mensagem e sugestão em pt-BR citando o painel Ferramentas

### Requirement: Volume normalizado
Depois do render, o áudio do vídeo final SHALL ser normalizado para -14 LUFS integrados, com pico verdadeiro até -1 dBTP, em duas passagens do `loudnorm` do ffmpeg, sem recodificar o vídeo. A loudness medida SHALL ser gravada nos metadados do final.

#### Scenario: Duas passagens (teste automatizado)
- **WHEN** o job normaliza um render com ffmpeg fake que devolve a medição da 1ª passagem
- **THEN** a 2ª chamada usa `loudnorm=I=-14:TP=-1` com os valores medidos e `-c:v copy`, e os metadados trazem `lufs`

#### Scenario: Volume real (teste automatizado)
- **WHEN** o ffmpeg real normaliza um MP4 curto com tom de -30 LUFS
- **THEN** a medição do arquivo final fica entre -15 e -13 LUFS; sem ffmpeg o teste é pulado
