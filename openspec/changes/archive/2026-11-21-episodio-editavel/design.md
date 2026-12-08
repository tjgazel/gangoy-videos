## Context

As cenas só são gravadas pelo enredo (DELETE + INSERT); não há rota de edição (`GET /api/projetos/:id/cenas` em `servidor.ts` é a única). Já existem a imagem, o vídeo e a voz de uma cena (`POST /api/render/:id/cena/:ordem`, `.../video`, `POST /api/voz/:id` com `{ cenas: [n] }`). A mídia fica em `cena_<ordem>/` (`imagem.png`, `audio.wav`, `video.mp4`, `completo.mp4`). A voz se resolve em `resolver_voz` (`modulos/voz.ts`) e o prompt da imagem em `prompt_da_cena` (`modulos/prompt_cena.ts`). A exportação junta os `completo.mp4` com o concat demuxer e já sonda durações (`sondar_duracao`). Não existe legenda nem noção de "desatualizado".

## Decisions

**D1 · Migration 023.** `cenas` ganha `assinatura_voz`, `assinatura_imagem` e `assinatura_video` (TEXT, nulas). Tabela nova `sugestoes_cena (projeto_id, ordem, alvo, conteudo JSON, criado_em, PRIMARY KEY (projeto_id, ordem, alvo))`, com `ON DELETE CASCADE` no projeto; gerar o enredo de novo apaga as sugestões das cenas apagadas.

**D2 · Assinatura em vez de data.** Um módulo novo, `assinatura_cena.ts`, calcula `sha256` das mesmas entradas que o job usa: voz = texto falado + voz resolvida; imagem = positivo + negativo + seed + checkpoint (saída de `prompt_da_cena`); vídeo = assinatura da imagem + duração + modo e modelo de vídeo. O job grava a assinatura ao concluir; o estado recalcula e compara. Mudar a ficha de um personagem muda o positivo das cenas onde ele está, então elas ficam desatualizadas sem código extra. Descartado comparar `mtime` com uma data de edição: não pega ficha, voz nem checkpoint, e o relógio do disco engana. Assinatura nula conta como em dia, para não acusar tudo nos projetos antigos.

**D3 · Edição sem apagar mídia.** O `PATCH` só muda o banco; a mídia velha fica até ser gerada de novo, marcada como desatualizada. Isso deixa o usuário editar várias cenas e gerar tudo de uma vez.

**D4 · Reescrita como job com sugestão.** A chamada ao Ollama passa pela fila (job `reescrever_cena`, prioridade interativa), como o enredo, para respeitar o uso da GPU. O resultado vai para `sugestoes_cena` e só vira cena quando o usuário aceita (o "Usar" chama o `PATCH`). O prompt da imagem recebe a cena, o `prompt_visual` atual e as fichas dos presentes, e devolve `prompt_visual` (em inglês) e, opcional, `ficha: { nome, descricao_visual }`; o servidor troca o nome pelo id e descarta a ficha de quem não está presente. Aceitar a ficha usa o `PATCH /api/personagens/:id` que já existe.

**D5 · Vídeo depois da imagem.** O manipulador `render_imagem` já encadeia o vídeo da cena ao concluir com sucesso (`manipuladores_jobs.ts`, com `enfileirar_video_cena`); a geração do pendente só enfileira a imagem e deixa o vídeo para esse encadeamento. Descartado enfileirar imagem e vídeo juntos: em GPUs diferentes, o vídeo poderia começar antes da imagem existir.

**D6 · Legenda pelo tempo real.** No job de exportação, depois de montar os `completo.mp4`, o início de cada cena é a soma das durações sondadas dos clipes anteriores; a fala ocupa o tempo do `audio.wav` (limitado ao clipe). Uma função pura `montar_legendas(cenas)` quebra o texto em blocos de até 2 linhas de 42 caracteres (por frase, depois por palavra) e divide o tempo pelo número de caracteres; `para_srt` e `para_vtt` formatam. O ffmpeg do final recebe o `.srt` como segunda entrada (`-c:s mov_text -metadata:s:s:0 language=por`), e um segundo comando extrai o áudio (`-vn -c:a copy` para `.m4a`). Descartado queimar a legenda na imagem: impede a tradução automática e não se desliga.

**D7 · Uso das vozes.** `GET /vozes/uso` cruza as cenas (falante e episódio), a voz resolvida de cada dono e a existência de `audio.wav`. O job de voz grava em `cenas.voz_audio` (migration 024) a voz usada, e o alerta compara a voz escolhida com essas vozes; sem esse dado (áudio antigo), compara com a voz que o dono tinha quando a tela abriu. Descartado comparar só com a voz atual: as telas salvam a troca na hora, e o alerta sumiria logo depois. A tela usa o mesmo dado para o marcador "usada por" e o alerta; no editor do episódio `n`, o alerta considera só episódios diferentes de `n`.

**D8 · Tela do episódio.** Rota filha `episodios/:n` do projeto, com o componente `editar_episodio.vue` e o card `card_cena_edicao.vue`. Os estados vêm de `obter_estado_voz` e `obter_estado_render` (com `desatualizada`) e os jobs ativos da store da fila, como nas etapas atuais.

**D9 · Lore.** A ideia é `projetos.descricao`, gravada pelo `PUT /api/projetos/:id` existente; o Roteiro chama `gerar_enredo` depois de confirmar. Nada muda no backend.

## Risks / Trade-offs

- A divisão da legenda pelo tamanho do texto é uma aproximação: frases faladas em ritmos diferentes podem adiantar ou atrasar um pouco. O ajuste manual fica para depois, se for preciso.
- A assinatura de imagem depende de `prompt_da_cena`: mudar esse montador (por exemplo na `qualidade-video`) marca todas as imagens como desatualizadas. É o comportamento esperado, mas pode assustar; a tela mostra o total antes de gerar.
- O alerta de continuidade se baseia na existência do áudio, não no vídeo publicado: um áudio gerado e descartado conta como voz usada.
