# Proposal

## Why

Para definir os formatos do canal dark, o app precisa aprender como canais de referência fazem os vídeos (ritmo, montagem, fala, visual e som). Hoje isso depende de o usuário assistir e descrever tudo à mão. O usuário decidiu que o próprio app deve assistir aos vídeos e assumiu o risco dos termos do YouTube.

## What Changes

- Tela nova **"Referências"** no rail: o usuário cola o link de um canal ou vídeo do YouTube, ou envia um arquivo de vídeo local. Vídeo avulso conta como um canal de 1 vídeo.
- O app lista os vídeos do canal com `yt-dlp` (sem login nem cookies) e pré-seleciona 5: os 3 com mais views acima da média no último ano e os 2 mais recentes, sem shorts. O usuário edita a seleção antes de começar.
- Um job `estudar_video` por vídeo, na fila e retomável: baixa para uma pasta temporária e mede **montagem** (cortes por ffmpeg), **fala** (whisper com tempos), **visual** (quadros descritos por um modelo do Ollama com visão) e **som** (loudness e silêncio). No fim, apaga vídeo e áudio, guarda até 12 quadros pequenos e grava a **ficha do vídeo**.
- Um job `resumir_canal` junta as fichas na **ficha do canal**: o que se repete vira padrão. Canais em português ou inglês; fichas sempre em pt-BR.
- `yt-dlp` entra na lista fixada de pacotes do Python embutido. O transcritor ganha um modo com segmentos e tempos. O serviço do Ollama passa a enviar imagens.

**Fora do escopo:** descoberta de canais pela IA, temas, YouTube Data API, ranking, triagem "é dark?" e o modal de credenciais (change `descobrir-canais`); transformar fichas em formato de vídeo (change `formatos-de-video`); shorts; coleta automática ou periódica; login ou cookies do YouTube.

## Capabilities

### New Capabilities
- `estudo-referencias`: estudo local de canais e vídeos de referência, com download temporário, análise em quatro eixos, fichas de vídeo e de canal, e a tela "Referências".

### Modified Capabilities

## Impact

- Backend: novos módulos de estudo, rotas `/api/referencias`, jobs `estudar_video` e `resumir_canal` em `manipuladores_jobs.ts`, migração `039`.
- `servico_ollama.ts` (campo `images`), `transcritor.ts` e `ferramentas/tts/transcrever.py` (modo segmentos), `ferramentas/tts/voz_local_requisitos.txt` (`yt-dlp`).
- Frontend: `api.ts`, rail, rota e tela `referencias.vue`.
- Disco: pasta `referencias/` no workspace; vídeos temporários apagados no fim de cada job.
