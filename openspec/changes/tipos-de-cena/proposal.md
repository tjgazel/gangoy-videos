# Proposal: tipos-de-cena

## Why
Hoje todo episódio é uma sequência de imagens com o mesmo tratamento (Ken Burns ou vídeo IA para o projeto inteiro), sem gráficos, música nem efeitos sonoros. O app idealizado alterna tipos de cena (gráfico com a identidade do canal, imagem animada, vídeo IA só nos momentos-chave) e tem trilha sonora própria, tudo local. Os motores e os kits já estão prontos (change kits-e-motores); falta usá-los no episódio.

## What Changes
- **Tipo por cena:** cada cena passa a ter `tipo` = `grafico`, `imagem` (animada com Ken Burns no Remotion) ou `video_ia` (Wan 2.2 14B). A IA escolhe o tipo ao escrever as cenas; o usuário troca na tela do episódio. **BREAKING:** saem do projeto `modo_video`, `modelo_movimento` e `fallback_ken_burns`; o vídeo IA sem kit ou sem memória cai sempre para imagem animada.
- **Gráficos programáticos** desenhados no Remotion com cor, fonte e logo do canal: cartela de título/capítulo, destaque de número/data (entra na palavra falada), citação/manchete e item de lista/Top N. Cena de gráfico não gera imagem.
- **Música por bloco:** a IA divide o episódio em 2-3 blocos (abertura, meio, final) com o clima de cada um; o ACE-Step 1.5 gera uma faixa por bloco, com transição entre elas e volume que abaixa sozinho sob a narração (ducking).
- **Efeitos sonoros** só nas cenas que pedirem: a IA descreve o som; o MMAudio (bf16) gera o efeito, guiado pelo vídeo nas cenas de vídeo IA.
- **Linha do tempo versão 2** com as trilhas `musica` e `efeitos` e o visual `grafico`. **BREAKING:** a versão 1 deixa de ser aceita.
- **Remove** o Ken Burns em ffmpeg (`render_video`, `video.mp4` de cena de imagem): a imagem é animada só no Remotion.

Fora do escopo: transições entre cenas, mapas e infográficos, formatos e pacote de publicação (ponto 4 do roteiro), upscale SeedVR2, música com letra, sincronia labial, shorts.

## Capabilities

### New Capabilities
- `graficos-cena`: modelos de gráfico programático, seus campos e o desenho no Remotion com a identidade do canal.
- `trilha-sonora`: blocos de música do episódio, efeitos sonoros por cena, jobs do ACE-Step e do MMAudio, mixagem e ducking.

### Modified Capabilities
- `enredo-cenas`: o LLM devolve `tipo`, campos de gráfico, efeito sonoro e blocos de música.
- `edicao-cena`: tipo editável por cena; assinaturas de efeito e música.
- `linha-do-tempo`: versão 2 com trilhas `musica` e `efeitos` e visual `grafico`.
- `render-remotion`: desenha gráficos e mistura música e efeitos com ducking.
- `video-por-cena`: vídeo IA só para cenas `video_ia`; sai o Ken Burns em ffmpeg.
- `movimento-ia`: o job vale por cena e sempre cai para imagem animada.
- `projetos`: saem `modo_video`, `modelo_movimento` e `fallback_ken_burns`.
- `visual-projeto`: o visual diz se permite vídeo IA, em vez de fixar o modo de vídeo.
- `tela-episodio`: seletor de tipo, editor de gráfico, efeito sonoro e painel de música.

## Impact
- Banco (`001_esquema.sql` reescrita): colunas novas em `cenas` e `episodios`; colunas removidas em `projetos`. Banco de teste recriado.
- Backend: `backend/roteiro` (esquema e prompts do LLM), `backend/midia` (plano de mídia por tipo, jobs novos `gerar_musica` e `gerar_efeito`), `backend/comfyui` (grafos ACE-Step e MMAudio), `backend/linha_do_tempo`, `backend/fila/manipuladores_jobs.ts`.
- Contratos: `linha_do_tempo.ts` (v2), `cena.ts`, `projeto.ts`, `episodio`.
- Remotion (`compartilhado/video/`): componentes de gráfico e áudio.
- Frontend: tela do episódio e configurações da série.
- Exige o kit `base` (ACE-Step, MMAudio) instalado para música e efeitos.
