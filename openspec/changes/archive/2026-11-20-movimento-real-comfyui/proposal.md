# Proposal

## Why

O vídeo de cada cena hoje é só Ken Burns (zoom/pan do ffmpeg sobre a imagem); o modo
"Movimento (IA)" aparece desabilitado com "em breve" desde a change `video-ken-burns`, e o
workflow img2vid antigo foi removido por ser inválido no ComfyUI real. Com o ComfyUI e os pesos
de imagem já instalados pela tela, falta o passo que dá movimento de verdade às cenas
(change 9 do roadmap `docs/003-reanalise/roadmap.md`).

## What Changes

- Modo de vídeo por projeto passa a ter três escolhas na tela: **Ken Burns**, **LTX-Video**
  (leve, ~2B) e **Wan 2.2 5B** (TI2V, melhor qualidade, mais pesado). No banco, `modo_video`
  continua `ken_burns` | `movimento` e a coluna nova `modelo_movimento` (`ltx` | `wan`) diz qual
  modelo usar; o projeto ganha também `fallback_ken_burns` (padrão ligado).
- Job novo `render_movimento` (mesma referência `video:<projeto_id>:cena_<n>`): envia a imagem da
  cena ao ComfyUI, roda o workflow img2vid só com nós nativos do ComfyUI, baixa o clipe e o
  converte com o ffmpeg do app para `video.mp4` na resolução e na duração da cena.
- Pacotes de pesos de movimento instaláveis pela tela (arquivos, tamanho total e o que falta
  mostrados antes do clique), reusando o download com `.part`, sha256 e progresso SSE.
- Checagem antes do envio: pesos instalados, nós nativos presentes no ComfyUI e VRAM livre na GPU
  do ComfyUI; faltando VRAM, erro pt-BR com sugestão ou, com o fallback ligado, clipe Ken Burns.
- GPU do ComfyUI configurável (`Config.gpu_comfyui`, padrão `0`) e usada pelo auto-início e pela
  fila (imagem e movimento no mesmo worker).
- Tela: seletor de modo com os três itens no Render e no wizard (passo Técnica), chip de estado
  dos pesos com botão "Instalar pesos (X GB)", progresso % por cena e player do clipe (já existe).

## Capabilities

### New Capabilities
- `movimento-ia`: geração do clipe da cena por img2vid no ComfyUI (LTX-Video e Wan 2.2 5B),
  pacotes de pesos de movimento, checagens de pesos, nós e VRAM, e fallback para Ken Burns.

### Modified Capabilities
- `projetos`: `modo_video` + `modelo_movimento` + `fallback_ken_burns` no contrato.
- `video-por-cena`: o modo movimento deixa de responder "em breve"; pendentes valem para os dois.
- `render-comfyui`: o vídeo por cena escolhe Ken Burns ou movimento real e encadeia nos dois modos.
- `modelos-peso`: catálogo com tipos `diffusion_model`, `text_encoder` e `vae` e pastas próprias.
- `fila-jobs`: `render_imagem` e `render_movimento` vão para a GPU do ComfyUI.
- `auto-abrir-comfyui`: o auto-início lança o ComfyUI na GPU configurada.
- `telas-projeto`: seletor com três modos, estado dos pesos e instalação pela etapa Render.

## Impact

- Backend: `job_video_ken_burns.ts`, `enfileirar_video.ts`, `manipuladores_jobs.ts`,
  `agendador_gpu.ts`, `servico_comfyui.ts`, `workflow_comfyui.ts`, `catalogo_modelos.ts`,
  `rotas/render.ts`, `rotas/modelos.ts`, `projetos.ts`, `config.ts`, `servidor.ts`; módulos novos
  `workflow_movimento.ts`, `job_movimento.ts`, `pacotes_movimento.ts`,
  `conversao_movimento.ts` e a rota nova `rotas/movimento.ts`.
- Banco: migration `014_modelo_movimento.sql`.
- Contratos: `compartilhado/contratos/projeto.ts`, `modelos.ts`, `backend/contratos/esquema_projeto.ts`.
- Frontend: `etapa_render.vue`, `passo_tecnica.vue`, `novo_projeto.vue`, `secao_modelos.vue`, `api.ts`;
  novos `componentes/pacote_movimento.vue` e `modo_video.ts`.
- Disco: LTX ~16 GB e Wan ~18 GB em `ferramentas/comfyui/models/` (só por clique do usuário).

## Fora do escopo

- Nós customizados do ComfyUI (VideoHelperSuite, ComfyUI-LTXVideo etc.): só nós nativos.
- Wan 2.2 14B, LTX-2, áudio gerado pelo modelo, primeiro/último quadro e LoRA de movimento.
- Escolher a GPU do ComfyUI pela tela (fica no `Config`/ambiente) e rodar dois ComfyUI.
- Encerrar, baixar ou trocar modelos do Ollama.
- Progresso real por passo via WebSocket do ComfyUI (segue o progresso estimado por tempo).
