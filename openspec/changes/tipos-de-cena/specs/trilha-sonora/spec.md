## Purpose
Trilha sonora local do episódio: música instrumental por bloco gerada pelo ACE-Step, efeitos sonoros por cena gerados pelo MMAudio e a mixagem com crossfade e ducking sob a narração.

## ADDED Requirements

### Requirement: Blocos de música do episódio
O episódio SHALL guardar em `musica` de 2 a 3 blocos `{ bloco, cena_inicial, clima_en, clima_pt }`. O bloco 1 SHALL começar na primeira cena do episódio, e cada bloco SHALL ir até a cena anterior à `cena_inicial` do seguinte; o último vai até o fim do episódio.

#### Scenario: Cenas de cada bloco (teste automatizado)
- **WHEN** um episódio de 12 cenas tem blocos com `cena_inicial` 1, 5 e 10
- **THEN** o bloco 1 cobre as cenas 1 a 4, o 2 as cenas 5 a 9 e o 3 as cenas 10 a 12

### Requirement: Job de música do bloco
O job `gerar_musica(projeto, episodio, bloco)` SHALL gerar no ComfyUI uma faixa instrumental com o ACE-Step 1.5 (tags = `clima_en` + texto de estilo do visual, letra vazia), com duração igual à soma das durações reais das falas do bloco mais 3 s e seed derivada do projeto, do episódio e do bloco, gravando `episodio_<N>/musica_<B>.flac`.

#### Scenario: Grafo da música (teste automatizado)
- **WHEN** o job roda com um ComfyUI fake para um bloco com falas de 20 s e 25,5 s
- **THEN** o fake recebe um grafo ACE-Step com letra vazia, as tags do clima e do estilo e 48,5 s de duração, e `musica_<B>.flac` é gravado na pasta do episódio

#### Scenario: Mesma entrada, mesma seed (teste automatizado)
- **WHEN** o grafo é montado duas vezes para o mesmo projeto, episódio e bloco
- **THEN** as duas seeds são iguais, e a de outro bloco é diferente

### Requirement: Assinatura e enfileiramento da música
Ao concluir, o job de música SHALL gravar a assinatura do bloco (clima, duração e seed); com assinatura atual diferente, a música SHALL ficar desatualizada. A música SHALL ser enfileirada quando a última voz do episódio conclui, ou pela geração do episódio quando as vozes já existem, só para os blocos sem faixa ou desatualizados.

#### Scenario: Última voz dispara a música (teste automatizado)
- **WHEN** o episódio tem 3 blocos e o job de voz da última cena sem áudio conclui
- **THEN** são criados 3 jobs `gerar_musica`, um por bloco

#### Scenario: Fala editada desatualiza o bloco (teste automatizado)
- **WHEN** a voz de uma cena do bloco 2 é refeita com outra duração
- **THEN** o estado da música traz o bloco 2 desatualizado e os outros em dia

### Requirement: Job de efeito sonoro da cena
O job `gerar_efeito(projeto, ordem)` SHALL gerar com o MMAudio em bf16 (25 passos, cfg 4,5, negativo "speech, voice, music") o som descrito em `efeito_en`, com duração igual ao menor entre a duração da cena e 8 s, gravando `cena_<N>/efeito.flac`. A assinatura SHALL ser texto, duração, seed e, quando houver, a assinatura do vídeo. Cena sem `efeito_en` SHALL NOT ter job de efeito.

#### Scenario: Efeito só pelo texto (teste automatizado)
- **WHEN** o job roda com um ComfyUI fake para uma cena `imagem` de 11 s com `efeito_en` "thunder rumble"
- **THEN** o fake recebe um grafo MMAudio em bf16 com 25 passos, cfg 4,5, o negativo fixo, 8 s e sem quadros, e `efeito.flac` é gravado na pasta da cena

### Requirement: Efeito guiado pelo vídeo
Numa cena `video_ia` com vídeo gerado, os quadros do vídeo SHALL guiar o MMAudio, e o job de efeito SHALL esperar o vídeo da cena concluir. Se a cena caiu para imagem, o efeito SHALL ser gerado só pelo texto.

#### Scenario: Efeito espera o vídeo (teste automatizado)
- **WHEN** a mídia de uma cena `video_ia` com efeito é gerada
- **THEN** o job de efeito só é enfileirado depois que o vídeo conclui, e o grafo enviado traz os quadros do vídeo

### Requirement: Jobs de áudio no grupo do ComfyUI
`gerar_musica` e `gerar_efeito` SHALL entrar no grupo do ComfyUI (qualquer placa), como os jobs de imagem e vídeo.

#### Scenario: Placa livre pega a música (teste automatizado)
- **WHEN** a lista do ComfyUI é `["1"]` e um `gerar_musica` é enfileirado
- **THEN** o job executa na placa `1` e grava `gpu` `1`

### Requirement: Kit base ausente
Sem o kit `base` instalado, a música e os efeitos SHALL NOT ser enfileirados, e o episódio SHALL continuar montável sem eles. O estado da música e dos efeitos SHALL informar o kit que falta.

#### Scenario: Episódio sem o kit base (teste automatizado)
- **WHEN** o kit `base` não está instalado e a geração do episódio é pedida
- **THEN** nenhum job de música ou efeito é criado, o estado aponta o kit `base` e a linha do tempo é montada sem itens de música e efeitos

### Requirement: Mixagem com crossfade e ducking
O volume da música SHALL ter base 0,35 e cair para 0,12 sob a narração, com rampas de 250 ms; blocos vizinhos SHALL se sobrepor 1,5 s em crossfade, e o episódio SHALL ter fade de entrada e de saída de 1 s. Os efeitos SHALL tocar com volume 0,6, sem ducking. O volume por quadro SHALL vir dos intervalos da trilha `narracao`, igual no player e no render.

#### Scenario: Volume sob a narração (teste automatizado)
- **WHEN** a narração ocupa de 2 s a 5 s e o volume é calculado a 2,0 s, 2,125 s, 3 s e 6 s
- **THEN** os valores são 0,35, cerca de 0,235, 0,12 e 0,35

#### Scenario: Crossfade e fades (teste automatizado)
- **WHEN** o volume é calculado no meio da sobreposição de dois blocos, sem narração, e a 0,5 s do início do episódio
- **THEN** cada bloco toca a cerca da metade do volume base, e o início está a cerca da metade do volume base

#### Scenario: Música abaixa na fala (verificação na tela)
- **WHEN** o usuário assiste a um episódio com música e narração
- **THEN** a música abaixa sem corte quando a voz entra, volta entre as falas e muda de clima com transição suave entre os blocos
