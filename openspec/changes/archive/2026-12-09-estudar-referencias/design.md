# Design

## Context

O app já tem Python embutido com `pip --target`, faster-whisper (no site da voz local, CPU int8), ffmpeg, cliente do Ollama sem imagens e uma fila de jobs com retomada manual (`retomar_job`). O yt-dlp atual exige, para o YouTube, um runtime de JavaScript (Deno é o padrão; Node 22+ só com `--js-runtimes node`) e os scripts EJS.

## Decisions

- **D1 · Download num site próprio.** `yt-dlp` e `yt-dlp-ejs` fixados em `ferramentas/download/requisitos.txt`, instalados por `pip --no-deps --target ferramentas/download/site`, e o `deno.exe` baixado para `ferramentas/download/`. Chamada: `python -m yt_dlp --ignore-config --no-cookies --js-runtimes deno:<caminho> --ffmpeg-location <ffmpeg do app>`. *Descartado:* pôr no site da voz local (prende o download à instalação de vários GB da voz); usar o Electron como Node (versão do Node incerta); exigir Node instalado pelo usuário.
- **D2 · Listagem rápida.** `--flat-playlist -J <canal>/videos` (a aba `/videos` já exclui shorts; lives e itens sem duração são filtrados). Se a listagem rápida não trouxer `view_count` ou data, o app completa só esses campos com `--skip-download -J` por vídeo, até 60 vídeos. A seleção 3+2 é uma função pura testável.
- **D3 · Download leve.** `-f "bv*[height<=720]+ba/b[height<=720]"`, mesclado pelo ffmpeg do app. Recusa do YouTube (bot, 403, idade) vira "O YouTube recusou o download. Tente mais tarde ou envie o arquivo do vídeo." Sem login e sem cookies em nenhum caso.
- **D4 · Fala com tempos.** `transcrever.py` ganha o modo `--segmentos` com idioma automático, que devolve `{ texto, idioma, segmentos: [{ inicio, fim, texto }] }`; o modo atual não muda. O tempo limite passa a `max(2 min, 1,5 × duração do áudio)`. Gancho, primeira virada e estrutura são lidos pelo LLM a partir dos segmentos com tempo, e marcados na ficha como descritos.
- **D5 · Visual em lotes.** Quadro no meio de cada plano; acima de 40 planos, 40 amostrados por igual. Lotes de 4 imagens em base64 por pedido (`images` em `MensagemChat`) e um pedido final só de texto para consolidar o estilo. O modelo é a config `ollama_modelo_visao`; vazia, o primeiro modelo instalado cuja capacidade inclua `vision`. Sem modelo com visão, o job falha com mensagem clara.
- **D6 · Som medido, sem IA.** `ebur128` dá o LUFS integrado; `silencedetect` (-35 dB, 0,5 s) dá os silêncios; a presença de trilha é o percentual do tempo fora da fala (segmentos do whisper) com volume acima de -45 LUFS momentâneo.
- **D7 · stderr do ffmpeg.** `executar_ffmpeg` ganha `ao_stderr_linha`, porque `scene`, `ebur128` e `silencedetect` escrevem no stderr. Os parsers são funções puras testadas com texto de exemplo.
- **D8 · Dados.** Migração `039`: `referencias` (tipo canal|video|arquivo, url, nome, idioma, estado, `ficha_canal` JSON) e `referencias_videos` (id do YouTube, título, duração, views, data, selecionado, estado, `ficha` JSON). Quadros em `<workspace>/referencias/<id>/quadros/<video>/NN.jpg`, servidos por uma rota estática. Contratos em `compartilhado/contratos/referencias.ts`.
- **D9 · Jobs.** `estudar_video` (um por vídeo, fila compartilhada sem GPU fixa, como os jobs de LLM; o Ollama gerencia a própria VRAM) apaga `tmp/` num `finally` e regrava a ficha pelo id do vídeo, então a retomada não duplica. O último `estudar_video` de um canal enfileira `resumir_canal`.
- **D10 · Arquivo local.** Corpo cru com limite de 4 GB (mesmo padrão da voz clonada), gravado em `tmp/` e estudado pelo mesmo job, sem o passo de download.

- **D11 · Modelo de texto sem projeto.** A ficha não pertence a um projeto, então o modelo de texto vem da config `ollama_modelo_texto`; vazia, do `modelo` do projeto atualizado mais recentemente; sem projeto, do próprio modelo de visão. Vídeo sem áudio ou sem transcritor não derruba o job: som e fala ficam nulos.

## Medição (09/12/2026, RTX 5070 Ti)

Canal real com 264 vídeos: listagem e pré-seleção corretas (60 vídeos datados, 4 no último ano). Cinco vídeos de 6 a 13 min levaram de 2,6 a 4,6 min cada (cerca de 20 min no total) e o `resumir_canal`, cerca de 10 s. Os títulos estavam em inglês, mas o áudio foi detectado como `pt`: o idioma da ficha vem da fala, não do título.

## Riscos

- Termos do YouTube: o usuário aceitou o risco. Mitigação: sem conta, ritmo de um download por vez e nada republicado.
- O YouTube muda com frequência e quebra o yt-dlp: a versão fixada se atualiza pelo instalador, e o arquivo local continua como saída.
