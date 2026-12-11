# Proposal: tipos-de-cena

## Why
Hoje todo episódio é uma sequência de imagens com o mesmo tratamento (Ken Burns ou vídeo IA para a série inteira), sem gráficos, música nem efeitos sonoros. O formato da série já guarda o estilo de cena (proporção de gráficos e de vídeo IA, gráficos usados, clima da música, efeitos), mas nada o usa. Os motores e os kits já estão prontos (change kits-e-motores); falta usá-los no episódio, guiados pelo formato.

## What Changes
- **Tipo por cena:** cada cena passa a ter `tipo` = `grafico`, `imagem` (animada com Ken Burns no Remotion, como já é hoje) ou `video_ia` (Wan 2.2 14B). A IA escolhe o tipo ao escrever cada bloco, dentro dos tetos do `estilo_cena` do formato e do que o visual permite; o usuário troca na tela do episódio. **BREAKING:** saem do projeto `modo_video`, `modelo_movimento` e `fallback_ken_burns`; o vídeo IA sem kit ou sem memória cai sempre para imagem animada.
- **Gráficos programáticos** desenhados no Remotion com cor, fonte e logo do canal: cartela, número/data (entra na palavra falada), citação/manchete e item de lista/Top N, só os modelos que o formato lista. Cena de gráfico não gera imagem nem consulta as referências visuais das fichas.
- **Música por bloco de escrita:** cada bloco traz o seu clima, guiado pelo `clima_musica` do formato; o ACE-Step 1.5 gera uma faixa por bloco, com crossfade entre elas e ducking sob a narração.
- **Efeitos sonoros** na quantidade que o formato pede (`nenhum`, `poucos`, `frequentes`): a IA descreve o som; o MMAudio gera o efeito, guiado pelo vídeo nas cenas de vídeo IA.
- **Linha do tempo versão 2** com as trilhas `musica` e `efeitos`, o visual `grafico` e a `marca`. **BREAKING:** a versão 1 deixa de ser aceita.
- **Remove** o Ken Burns em ffmpeg (`render_video`, `video.mp4` de cena de imagem).

Fora do escopo: transições entre cenas, mapas e infográficos, referências visuais de personagem e cenário (change `referencias-visuais`), upscale SeedVR2, música com letra, sincronia labial, shorts, edição do clima da música.

## Capabilities

### New Capabilities
- `graficos-cena`: modelos de gráfico programático, seus campos e o desenho no Remotion com a identidade do canal.
- `trilha-sonora`: música por bloco, efeitos sonoros por cena, jobs do ACE-Step e do MMAudio, mixagem e ducking.

### Modified Capabilities
- `formatos-serie`: o `estilo_cena` passa a guiar a geração.
- `enredo-cenas`, `episodios`: tipo, gráfico, efeito e clima na resposta do bloco; faixa de duração pelo visual.
- `edicao-cena`, `tela-episodio`: tipo editável, editor de gráfico, efeito, painel de música; cena de gráfico fora das referências no estado e no card; vídeo IA esperando a voz da cena.
- `linha-do-tempo`, `render-remotion`: versão 2, gráficos, música e efeitos.
- `video-por-cena`, `movimento-ia`, `render-comfyui`, `permissoes-ferramentas`, `pipeline-producao`: vídeo IA só nas cenas `video_ia`; sai o Ken Burns em ffmpeg.
- `instancias-comfyui`: jobs de música e efeito no grupo do ComfyUI (junto de `render_imagem`, `render_referencia`, `render_capa` e `render_movimento`).
- `projetos`, `visual-projeto`, `painel-projeto`, `telas-projeto`, `esquema-banco`: sai o modo de vídeo; o visual diz se permite vídeo IA (imagem sempre pelo FLUX.2 klein 4B).

## Impact
- Banco: migração nova em `banco/migrations/`, depois da `008_referencias_visuais.sql` (recria `projetos`, colunas novas em `cenas` e `episodios`), preservando os dados, inclusive as referências das fichas.
- Backend: `backend/roteiro`, `backend/midia`, `backend/comfyui`, `backend/linha_do_tempo`, `backend/modelos/visuais.ts`, `backend/fila`.
- Contratos: `linha_do_tempo.ts` (v2), `cena.ts`, `projeto.ts`, `grafico.ts` (novo).
- Remotion (`compartilhado/video/`): gráficos e áudio. Frontend: tela do episódio e aba Configurações.
- Exige o kit `base` (ACE-Step, MMAudio) para música e efeitos. Alinhada à change `referencias-visuais`, já arquivada: motor único FLUX.2 klein 4B, referências da cena e assinatura com motor e referências (design D12 e D13).
