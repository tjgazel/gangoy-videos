# Proposal

## Why

Hoje o episódio nasce na ordem roteiro → cenas com duração estimada → imagens → voz encaixada depois, e o export junta clipes com corte seco, legenda só em faixa `mov_text`/`.srt` com tempo dividido pelo tamanho do texto e sem normalização de volume. Nos canais de referência quem manda no ritmo é a narração: os cortes caem na fala. Sem uma linha do tempo única, cada melhoria de edição (música, gráficos na fala, transições) vira remendo solto.

## What Changes

- A narração passa a ser a base do episódio: a fala de cada cena (VoxCPM, voz por personagem, como hoje) ganha **tempo por palavra** pelo whisper, alinhado ao texto do roteiro.
- Nova **linha do tempo** do episódio: um JSON versionado, com trilhas tipadas (`narracao`, `cenas`, `legenda`), montado a partir da narração (cada cena começa e termina pela fala) e guardado no banco como fonte de verdade da edição; o usuário ajusta os cortes entre cenas e o estilo da legenda.
- **Render final com Remotion**: composição React que lê a linha do tempo, com Ken Burns e vídeo de movimento por cena, legenda **queimada palavra a palavra** no estilo do canal (fonte e cores da Identidade) e volume normalizado em cerca de -14 LUFS (`loudnorm`, ffmpeg).
- **BREAKING** O job `exportar` deixa de costurar clipes com o concat do ffmpeg: passa a renderizar a linha do tempo. Some a faixa `mov_text`; `.srt`, `.vtt` e `.m4a` continuam, com tempos da fala real.
- Nova tela **Estúdio do episódio**: player (Remotion Player) no centro, linha do tempo embaixo com as trilhas narração | cenas | legenda e inspector da cena selecionada, evoluindo a tela atual do episódio.
- Dados de teste antigos podem ser recriados (o usuário aceitou); episódios sem linha do tempo pedem "Montar linha do tempo".

Fora do escopo (changes seguintes): tipos de cena e motion graphics programáticos, modelos novos (Z-Image, Wan 14B…), música, SFX e ducking, transições `xfade` além do corte, pacote de publicação, shorts verticais, publicação, esteira, Descobrir e treinador. A linha do tempo já nasce versionada e com trilhas tipadas para recebê-los sem refazer.

## Capabilities

### New Capabilities
- `narracao-episodio`: tempo por palavra da fala de cada cena (whisper), alinhamento ao texto do roteiro e sequência da narração do episódio.
- `linha-do-tempo`: JSON versionado da edição do episódio (trilhas tipadas), montagem a partir da narração, ajustes do usuário, persistência, estado desatualizado e API.
- `render-remotion`: composição Remotion da linha do tempo, render local (navegador headless, bundle pronto), legenda queimada palavra a palavra no estilo do canal e normalização de volume.
- `estudio-episodio`: tela Estúdio do episódio (player, linha do tempo com trilhas, inspector da cena).

### Modified Capabilities
- `export-video`: o export passa a renderizar a linha do tempo com Remotion; pré-condições, progresso, legenda/áudio separados e estado do final mudam; sai a lista do concat.
- `tela-episodio`: "Assistir episódio" e "Vídeo final do episódio" passam a usar o player da linha do tempo e o render novo.
- `edicao-cena`: a prévia do episódio traz as legendas pelo tempo real das palavras.

## Impact

- Backend: `backend/voz/` (transcritor com palavras, alinhamento), nova pasta `backend/linha_do_tempo/`, `backend/montagem/` (export por render), `backend/fila/` (jobs novos), `backend/ferramentas/` (navegador do render), migração `banco/migrations/042_*`.
- Ferramentas: `ferramentas/tts/transcrever.py` (modo com palavras).
- Contratos: `compartilhado/contratos/linha_do_tempo.ts`.
- Nova pasta `video/` com as composições Remotion, usada pelo Player no renderer e pelo bundle do render.
- Frontend: `frontend/src/telas/projeto/editar_episodio.tsx`, `frontend/src/componentes/episodio/` (estúdio).
- Dependências: `remotion`, `@remotion/player`, `@remotion/renderer`, `@remotion/bundler` (build); compositor nativo fora do `asar`; Chrome Headless Shell baixado pelo painel Ferramentas. Licença Remotion gratuita para indivíduos e empresas de até 3 pessoas.
