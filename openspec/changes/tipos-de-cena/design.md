# Design: tipos-de-cena

## Contexto
A linha do tempo (contrato `linha_do_tempo.ts`, v1) tem só as trilhas `narracao`, `cenas` e `legenda`, e já reserva espaço para música, efeitos e gráficos. O Remotion desenha imagem com Ken Burns em CSS, vídeo e legenda; a marca do canal só chega à legenda. O modo de vídeo é do projeto. O kit `base` já instala ACE-Step 1.5 e MMAudio, mas nenhum grafo os usa. Nós confirmados no ComfyUI instalado: `TextEncodeAceStepAudio1.5`, `EmptyAceStep1.5LatentAudio`, `VAEDecodeAudio`, `SaveAudio` (core) e `MMAudioModelLoader`, `MMAudioFeatureUtilsLoader`, `MMAudioVoCoderLoader`, `MMAudioSampler` (entrada `images` opcional).

## Decisões

### D1. Tipo por cena
Coluna `cenas.tipo` (`grafico` | `imagem` | `video_ia`, padrão `imagem`). O LLM escolhe o tipo; o servidor corrige antes de gravar: `video_ia` só se o visual permite (D9) e no máximo `max(1, floor(n_cenas / 6))` por episódio (excedentes viram `imagem`, na ordem em que aparecem); `grafico` com campos inválidos vira `imagem`. Toda cena mantém `prompt_visual`, inclusive a de gráfico, para que trocar o tipo na tela não exija o LLM.
Descartado: modo por projeto (não permite misturar); proporção fixa por formato (fica para a change de formatos).

### D2. Gráficos
Coluna `cenas.grafico` (JSON), união por `modelo`:
- `cartela` { titulo, subtitulo? }
- `numero` { valor, rotulo, palavra_gatilho? }
- `citacao` { texto, autor?, estilo: `citacao` | `manchete` }
- `lista` { posicao, titulo, descricao?, palavra_gatilho? }
Textos no idioma do canal. `numero` e `lista` entram no instante da `palavra_gatilho` (pelas `voz_palavras`); sem ela, ou sem a palavra, entram no início da cena. Fundo em gradiente da `cor_principal` com textura animada leve, destaque em `cor_destaque`, fonte `fonte_titulos` e logo no canto quando o canal tem. Cena de gráfico não gera imagem nem vídeo.

### D3. Música por bloco
`episodios.musica` (JSON): 2 ou 3 blocos `{ bloco, cena_inicial, clima_en, clima_pt }`, escritos pelo LLM junto com as cenas; o bloco 1 começa na cena 1 e cada um vai até a cena anterior ao próximo. Job `gerar_musica(projeto, episodio, bloco)`: grafo ACE-Step instrumental (tags = `clima_en` + `estilo_prompt` do visual, letra vazia), duração = soma das durações reais das falas do bloco + 3 s, seed derivada do projeto, episódio e bloco. Saída `episodio_N/musica_B.flac`. Assinatura = clima, duração e seed; mudou, fica desatualizada. É enfileirado quando a última voz do episódio conclui, ou pela geração do episódio se as vozes já existem.
Descartado: faixa única (o usuário quer clima por bloco); música por cena (cortes demais).

### D4. Mixagem e ducking
Trilha `musica` com itens `{ arquivo, inicio_s, fim_s }`. Blocos vizinhos se sobrepõem 1,5 s em crossfade; entrada e saída do episódio com fade de 1 s. Volume base 0,35, que cai para 0,12 sob narração com rampas de 250 ms. O volume por quadro é uma função pura em `video/calculos.ts`, a partir dos intervalos da trilha `narracao`. O loudnorm final (-14 LUFS) continua.
Descartado: sidechain no ffmpeg depois do render (dois caminhos de mixagem e sem preview no player).

### D5. Efeitos sonoros
Colunas `cenas.efeito_en`, `efeito_pt` (nulas quando a cena não tem som claro). Job `gerar_efeito(projeto, ordem)`: MMAudio em bf16, 25 passos, cfg 4,5, negativo "speech, voice, music", duração = min(duração da cena, 8 s). Nas cenas `video_ia`, os quadros do vídeo guiam o som (o job espera o vídeo); nas demais, só o texto. Saída `cena_N/efeito.flac`, na trilha `efeitos` no início da cena, volume 0,6 e sem ducking. Assinatura = texto, duração, seed e (se houver) assinatura do vídeo.
Descartado: efeito em toda cena (custo de GPU).

### D6. Kits ausentes
Gerar imagem continua exigindo o kit `imagem` (422). Sem o kit `video_ia`, ou com falta de memória, a cena `video_ia` é desenhada como `imagem` e o estado da cena mostra "vídeo IA: caiu para imagem" com o motivo. Sem o kit `base`, música e efeitos não são enfileirados; o episódio é montável sem eles e a tela avisa qual kit instalar. Sem opção de desligar o fallback.

### D7. Fim do Ken Burns em ffmpeg
Saem o job `render_video`, o `ken_burns.ts` de ffmpeg e o `video.mp4` das cenas de imagem: a imagem é animada só no Remotion (movimento escolhido pela seed). A rota de vídeo pendente passa a valer só para cenas `video_ia`.

### D8. Linha do tempo v2
`versao: 2` (a v1 é recusada). Trilhas: `narracao`, `cenas`, `legenda`, `musica`, `efeitos`. O visual da cena ganha `{ tipo: 'grafico', grafico }`. A raiz ganha `marca { cor_principal, cor_destaque, fonte_titulos, logo_url? }`, que alimenta gráficos e legenda. Montagem continua pura em `montar_linha_do_tempo.ts`.

### D9. Visual e vídeo IA
`visuais.ts` ganha `video_ia: boolean` (`realista` e `animacao_3d`: sim; `desenho_2d` e `livro_ilustrado`: não; `personalizado`: sim). Os kits do visual incluem `video_ia` só quando permitido, e `base` sempre. Saem do projeto `modo_video`, `modelo_movimento` e `fallback_ken_burns`; a faixa de duração das cenas fica no visual.

### D10. Ordem na geração do episódio
Por cena: voz; imagem (tipos `imagem` e `video_ia`); vídeo depois da imagem (`video_ia`); efeito (sem esperar, exceto `video_ia`, que espera o vídeo). Por episódio: música depois da última voz. Jobs de imagem, vídeo, música e efeito ficam no grupo `comfyui` (qualquer placa). A montagem da linha do tempo continua por pedido do usuário.

## Riscos
- JSON maior para o LLM local → mais falhas de validação. Mitigação: campos novos opcionais com correção no servidor (D1) e um exemplo por tipo no prompt.
- O ACE-Step pode variar o volume entre blocos → o crossfade e o loudnorm final suavizam; volume por bloco é ajuste futuro.
- O vídeo como guia do MMAudio depende de um nó que carregue o vídeo em quadros; se o core não tiver, o efeito da cena `video_ia` fica só pelo texto (verificar no fixture de `object_info` na tarefa do grafo).

## Decisões fixadas ao escrever as specs
- Faixa de duração por visual: 3 a 6 s quando o visual permite vídeo IA, 3 a 12 s nos demais (como hoje); não varia por tipo de cena.
- `musica` inválida na resposta do LLM grava nulo, sem erro no job; os blocos podem ser gerados de novo.
- Editar o tipo à mão recusa `video_ia` (400) num visual sem vídeo IA; o limite `floor(n/6)` vale só para a resposta do LLM.
- Trocar para um visual sem vídeo IA não reescreve o `tipo`; essas cenas são desenhadas como imagem.
- Vídeo IA sem o kit: nenhum job de vídeo é criado e a cena fica marcada "caiu para imagem" (sem 422).
- Painel de música do episódio: blocos, estado, player e "Gerar de novo" por bloco; o clima não se edita nesta change.
- MMAudio: pesos do kit em fp16, execução em bf16 (`base_precision` e `precision`).
- Depois do arquivamento, ajustar à mão o Purpose de `video-por-cena` e de `movimento-ia`, que ainda citam Ken Burns em ffmpeg.
