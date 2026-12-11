# Design: tipos-de-cena

## Contexto
A linha do tempo (contrato `compartilhado/contratos/linha_do_tempo.ts`, v1) tem só as trilhas `narracao`, `cenas` e `legenda`. A composição (`compartilhado/video/`) já anima a imagem com Ken Burns pela seed (change narracao-primeiro, `ken_burns.tsx` e `escolher_movimento`), toca vídeo e legenda; a marca do canal chega à legenda e à capa (`MarcaCanal`, `familia_fonte`, `aguardar_fonte`, change pacote-publicacao). O modo de vídeo ainda é do projeto (`modo_video`, `modelo_movimento`, `fallback_ken_burns`) e o job `render_video` ainda gera `video.mp4` com Ken Burns em ffmpeg. O formato da série (change formatos) já guarda `estilo_cena` (`proporcao_grafico`, `proporcao_video_ia`, `graficos`, `clima_musica`, `efeitos`), sem efeito na geração. As cenas são escritas por bloco (um job `gerar_cenas_episodio` por momento do episódio), com o modelo único do sistema (change modelo-padrao). O kit `base` instala ACE-Step 1.5 e MMAudio, e o ComfyUI roda uma instância por placa no grupo do ComfyUI (change kits-e-motores). Desde a change `referencias-visuais` (arquivada em 2026-12-11), toda imagem sai do FLUX.2 klein 4B (kit `imagem`, motor único; o motor anterior saiu do app e do disco), cada ficha pode ter uma referência aprovada, e a imagem da cena consulta até 4 referências (falante → outros personagens → cenário → objetos) por `prompt_da_cena`, que devolve também `referencias` e `sem_referencia`; a assinatura da imagem inclui a marca do motor e as referências usadas. O vídeo de cena já espera a voz da mesma cena na fila (`enfileirar_video_apos_voz` em `backend/midia/enfileirar_video.ts`), porque a duração do clipe vem do `audio.wav`. Nós confirmados no ComfyUI instalado: `TextEncodeAceStepAudio1.5`, `EmptyAceStep1.5LatentAudio`, `VAEDecodeAudio`, `SaveAudio` (core) e `MMAudioModelLoader`, `MMAudioFeatureUtilsLoader`, `MMAudioVoCoderLoader`, `MMAudioSampler` (entrada `images` opcional).

## Decisões

### D1. Tipo por cena, limitado pelo formato
Coluna `cenas.tipo` (`grafico` | `imagem` | `video_ia`, padrão `imagem`). O LLM escolhe o tipo; o servidor corrige antes de gravar cada bloco, com tetos acumulados no episódio: `teto(p, total) = 0` se `p = 0`, senão `max(1, floor(p × total))`, sendo `total` as cenas do episódio até o fim do bloco. `video_ia` só se o visual permite (D9), com teto por `estilo_cena.proporcao_video_ia`; `grafico` com teto por `proporcao_grafico` e modelo dentro de `estilo_cena.graficos`; excedentes e gráficos inválidos viram `imagem`, na ordem em que aparecem. Toda cena mantém `prompt_visual`, para trocar o tipo na tela sem o LLM. Os tetos valem só para a resposta do LLM; a edição à mão não tem teto.
Descartado: modo por projeto (não permite misturar); teto fixo `floor(n/6)` (ignora o formato).

### D2. Gráficos
Coluna `cenas.grafico` (JSON), união por `modelo`:
- `cartela` { titulo, subtitulo? }
- `numero` { valor, rotulo, palavra_gatilho? }
- `citacao` { texto, autor?, estilo: `citacao` | `manchete` }
- `lista` { posicao, titulo, descricao?, palavra_gatilho? }
Textos no idioma do canal. `numero` e `lista` entram no instante da `palavra_gatilho` (pelas palavras com tempo da voz); sem ela, ou sem a palavra, no início da cena. Fundo em gradiente da `cor_principal` com textura animada leve, destaque em `cor_destaque`, fonte `fonte_titulos` (reusa `familia_fonte` e `aguardar_fonte` da capa) e logo no canto quando o canal tem. Cena de gráfico não gera imagem nem vídeo. Arquivos `compartilhado/video/grafico_<modelo>.tsx`, soltos na pasta (sem subpasta nova).

### D3. Música por bloco de escrita
Cada bloco de escrita (um momento, cerca de 1,5 min) ganha uma faixa. A resposta de cada job de bloco traz `musica { clima_en, clima_pt }`; o servidor grava em `episodios.musica` (JSON) o item `{ bloco, cena_inicial, clima_en, clima_pt }` (o bloco 1 zera a lista). Clima ausente ou inválido herda o do bloco anterior; no bloco 1, o bloco fica sem música, sem erro no job. O prompt do bloco leva `estilo_cena.clima_musica` do formato como clima geral. Job `gerar_musica(projeto, episodio, bloco)`: grafo ACE-Step instrumental (tags = `clima_en`, letra vazia), duração = soma das durações das cenas do bloco pela narração (fala real; cena sem fala, `duracao_s`) + 3 s, seed derivada do projeto, episódio e bloco. Saída `episodio_N/musica_B.flac`. Assinatura (clima, duração e seed) gravada no item do bloco; mudou, fica desatualizada. É enfileirado quando a última voz do episódio conclui, ou pela geração do episódio se as vozes já existem.
Descartado: faixa única (sem clima por trecho); música por cena (cortes demais); texto de estilo do visual nas tags (é texto de imagem, não de música).

### D4. Mixagem e ducking
Trilha `musica` com itens `{ arquivo, inicio_s, fim_s }`. Blocos vizinhos se sobrepõem 1,5 s em crossfade; entrada e saída do episódio com fade de 1 s. Volume base 0,35, que cai para 0,12 sob narração com rampas de 250 ms. O volume por quadro é uma função pura em `compartilhado/video/calculos.ts`, a partir dos intervalos da trilha `narracao`. O loudnorm final (-14 LUFS) continua.
Descartado: sidechain no ffmpeg depois do render (dois caminhos de mixagem e sem preview no player).

### D5. Efeitos sonoros pelo formato
Colunas `cenas.efeito_en`, `efeito_pt`, `assinatura_efeito`. `estilo_cena.efeitos`: `nenhum` não pede efeito e grava nulo; `poucos` limita a `teto(0,2, total)`; `frequentes`, sem teto (só cenas com som claro). Job `gerar_efeito(projeto, ordem)`: MMAudio com pesos fp16 executado em bf16, 25 passos, cfg 4,5, negativo "speech, voice, music", duração = min(duração da cena, 8 s). Nas cenas `video_ia` com vídeo, os quadros guiam o som (o job espera o vídeo); nas demais, só o texto. Saída `cena_N/efeito.flac`, na trilha `efeitos` no início da cena, volume 0,6 e sem ducking.
Descartado: efeito em toda cena (custo de GPU).

### D6. Kits ausentes
Gerar imagem continua exigindo o kit `imagem` (FLUX.2 klein 4B, 422). Sem o kit `video_ia`, ou com falta de memória, a cena `video_ia` é desenhada como `imagem` e o estado da cena mostra "vídeo IA: caiu para imagem" com o motivo (nenhum job de vídeo, sem 422). Sem o kit `base`, música e efeitos não são enfileirados; o episódio é montável sem eles e a tela avisa qual kit instalar. Sem opção de desligar a queda.

### D7. Fim do Ken Burns em ffmpeg
Saem o job `render_video`, o `backend/midia/job_video_ken_burns.ts` e a parte ffmpeg de `backend/midia/ken_burns.ts`; `escolher_movimento` (usado pela montagem) vai para `backend/linha_do_tempo/movimento_imagem.ts`. A imagem é animada só no Remotion, como já é hoje. A rota de vídeos pendentes passa a valer só para cenas `video_ia`.

### D8. Linha do tempo v2
`versao: 2` (a v1 é recusada). Trilhas: `narracao`, `cenas`, `legenda`, `musica`, `efeitos`. O visual da cena ganha `{ tipo: 'grafico', grafico, entrada_s }`. A raiz ganha `marca` (`MarcaCanal` com `logo_url?`), que alimenta gráficos e legenda. Montagem continua pura em `montar_linha_do_tempo.ts`.

### D9. Visual e vídeo IA
Todos os visuais geram a imagem com o FLUX.2 klein 4B (motor único, change `referencias-visuais`); `backend/modelos/visuais.ts` troca `modo_video` por `video_ia: boolean` (`realista`, `animacao_3d` e `personalizado`: sim; `desenho_2d` e `livro_ilustrado`: não). Os kits do visual incluem `base` sempre e `video_ia` só quando permitido. A faixa de duração vem do visual: 3 a 6 s com vídeo IA, 3 a 12 s (pedindo de 4 a 12) sem. Saem do projeto `modo_video`, `modelo_movimento` e `fallback_ken_burns`, e o "Avançado" da aba Configurações (que só tinha o modo de vídeo).

### D10. Ordem na geração do episódio
Por cena: voz; imagem (`imagem` e `video_ia`, com as referências da D13); vídeo depois da imagem e, se a voz da cena estiver na fila, depois dela (`video_ia`, regra de `enfileirar_video_apos_voz` mantida: voz cancelada não encadeia o vídeo); efeito (sem esperar, exceto `video_ia`, que espera o vídeo e, por ele, a voz). Por episódio: música depois da última voz. `render_imagem`, `render_referencia`, `render_capa`, `render_movimento`, `gerar_musica` e `gerar_efeito` ficam no grupo do ComfyUI (qualquer placa, pelo tempo estimado); `gerar_musica` e `gerar_efeito` entram no mesmo conjunto `NOMES_GRUPO_COMFYUI` de `backend/fila/agendador_gpu.ts`. A montagem da linha do tempo continua por pedido do usuário.

### D11. Banco
Migração nova numerada depois da última em `banco/migrations/` no momento do apply (a última hoje é a `008_referencias_visuais.sql`, então seria a `009_`; outra change pode tomar o número): marca `-- gangoy:sem-fk`, recria só `projetos` sem as três colunas, a partir do esquema em vigor depois da última migração, acrescenta com `ALTER TABLE ... ADD COLUMN` as colunas de `cenas` e `episodios.musica` (sem recriar `cenas`), preserva os dados. `personagens` (com `referencia_rodada`, `referencia_indice`, `referencia_assinatura` e `referencia_aprovada_em`) e `candidatas_referencia` não são recriadas nem tocadas: com as chaves desligadas, o `DROP` de `projetos` não dispara o `ON DELETE CASCADE`, e a tabela nova mantém os mesmos `id`. O teste confere `PRAGMA foreign_key_check` vazio depois da migração. Cenas existentes ficam `imagem`; linhas do tempo v1 gravadas são apagadas (ver Open Questions).

### D12. Contato com a referencias-visuais (arquivada)
A geração da imagem da cena (prompt, presentes, referências) não muda aqui. A `referencias-visuais` não alterou `plano_midia_cena.ts`; mudou por dentro `prompt_da_cena` (devolve `referencias` e `sem_referencia`), `enfileirar_imagem_cena`, `job_render_imagem` (recebe a lista de referências nos parâmetros e envia as imagens) e `assinatura_imagem` (positivo, negativo, seed, `MOTOR_IMAGEM` e `[assinatura, aprovada_em]` de cada referência), e acrescentou `referencias` e `sem_referencia` ao estado de render. As tarefas [ref-visuais] (3.3, 3.4 e 6.1) devem manter isso: o job de imagem das cenas `imagem` e `video_ia` continua levando as referências e gravando a mesma assinatura; o plano por tipo só decide quem recebe imagem. O delta de `visual-projeto` "Visuais do projeto" parte do texto atual (FLUX.2 klein 4B, cenário do kit `imagem` a completar) e só acrescenta `video_ia` e o kit `base`.

### D13. Referências por tipo de cena
Só a imagem do ComfyUI consulta referências. Cena `imagem` e cena `video_ia` (a imagem que vira o vídeo, e a mesma imagem quando cai para imagem) consultam até 4, na ordem da spec `referencias-visuais`; o vídeo IA parte dessa imagem e não recebe referências próprias. Cena `grafico` não consulta: o estado de render traz `referencias` e `sem_referencia` vazios, o card não mostra a área de referências, e aprovar ou trocar a referência de uma ficha presente nela não a desatualiza. Trocar o tipo de volta para `imagem` ou `video_ia` volta a consultar, pelo estado atual (nada é guardado na cena). Uma imagem antiga de uma cena que virou `grafico` fica no disco e é ignorada, como já é a mídia nas trocas de tipo (D1).
Descartado: mostrar as referências no card do gráfico como aviso (o gráfico não usa imagem).

## Riscos
- O prompt do vídeo IA (`enfileirar_video_cena`) é montado a partir do `positivo` de `prompt_da_cena`, que agora abre com a legenda "Reference images: ..." quando a cena tem referências; o Wan não recebe essas imagens. Mitigação: na tarefa 3.3, montar o prompt do vídeo sem a legenda (decidido, ver Open Questions, item 5).
- JSON maior para o LLM local → mais falhas de validação. Mitigação: campos novos opcionais com correção no servidor (D1, D3, D5) e um exemplo por tipo no prompt.
- O ACE-Step pode variar o volume entre blocos → o crossfade e o loudnorm final suavizam.
- O vídeo como guia do MMAudio depende de um nó que carregue o vídeo em quadros; se o core não tiver, o efeito da cena `video_ia` fica só pelo texto (verificar no fixture de `object_info` na tarefa do grafo).

## Decisões fixadas ao escrever as specs
- Editar o tipo à mão recusa `video_ia` (400) num visual sem vídeo IA.
- Trocar para um visual sem vídeo IA não reescreve o `tipo`; essas cenas são desenhadas como imagem.
- Painel de música: blocos, estado, player e "Gerar de novo" por bloco; o clima não se edita nesta change.
- Cena `grafico` não consulta referências nem mostra a área de referências no card (D13).
- O vídeo de uma cena `video_ia` continua esperando a voz da mesma cena na fila (D10).
- Depois do arquivamento, ajustar à mão o Purpose de `video-por-cena` e de `movimento-ia`, que ainda citam Ken Burns em ffmpeg.

## Open Questions

**Decididas pelo usuário em 2026-12-11:** valem as recomendações de cada item abaixo: (1) uma faixa por bloco de escrita; (2) tetos cortados no servidor e `poucos` = 1 efeito a cada 5 cenas; (3) cenas existentes viram `imagem` e as linhas do tempo v1 são apagadas; (4) implementar depois da referencias-visuais.
1. **Faixas de música por episódio.** (a) uma por bloco de escrita, 2 a 8 por episódio (D3); (b) agrupar os blocos em 2-3 faixas por clima parecido; (c) uma faixa só. Recomendo (a): sai direto do job de bloco, sem chamada extra ao LLM, e o crossfade cobre as trocas.
2. **Tetos pelo `estilo_cena`.** (a) `teto(p, total)` com mínimo 1 quando `p > 0` e `poucos` = 1 a cada 5 cenas (D1, D5); (b) tratar as proporções só como pedido no prompt, sem corte no servidor. Recomendo (a): o LLM local exagera, e o teto é testável.
3. **Cenas e linhas do tempo existentes na migração.** Cenas: (a) todas `imagem`; (b) `video_ia` nas séries que estavam em `movimento`. Linhas do tempo v1: (a) apagar e montar de novo; (b) converter para v2. Recomendo (a) nos dois: o app ainda está em reconstrução, e montar de novo é um clique.
4. **Ordem com referencias-visuais.** (a) implementar depois da referencias-visuais, como está no roteiro; (b) antes, deixando 3.2, 3.3 e 6.1 para conferir depois. Recomendo (a): evita refazer o plano de mídia da cena duas vezes. A `referencias-visuais` foi arquivada em 2026-12-11, e esta change foi alinhada a ela (D12, D13).

**Confirmado pelo usuário (alinhamento de 2026-12-11):**
5. **Prompt do vídeo IA sem a legenda das referências.** Decidido: o prompt do `render_movimento` sai sem a legenda "Reference images: ..." (tarefa 3.3), porque o Wan recebe só a imagem da cena; o prompt da imagem não muda. A assinatura do vídeo usa o `prompt_movimento`, a imagem e a duração, então nenhum vídeo fica desatualizado.
