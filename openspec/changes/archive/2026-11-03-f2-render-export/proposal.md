# Proposal

## Why

A F1 entregou a história: projeto, personagens, enredo e cenas. O usuário agora precisa
ver o projeto ganhar vida — uma imagem por cena e um vídeo curto, depois um MP4 final
para exportar. ComfyUI local fornece os dois; ffmpeg junta. Sem upload, sem edição manual.

## What Changes

- **Renderizar imagem por cena**: ComfyUI local (`localhost:8188`) recebe prompt (do
  enredo), seed, estilo (LoRA) e parâmetros de resolução, devolve PNG no workspace
- **Renderizar vídeo por cena**: ComfyUI recebe a imagem gerada + parâmetros de
  movimento (3-6 s), devolve MP4 curto por cena
- **Exportar MP4 único**: ffmpeg via Python embutido junta todos os clipes na ordem
  das cenas, salva no workspace
- **Alias do projeto**: campo novo, derivado automaticamente do título (minúsculo,
  sem acento, hífens), usado como nome da pasta `projetos/<alias>/`
- **Range de duração**: `duracao_cena_s` passa de 3-30 s para **3-6 s**;
  `num_cenas` passa de 1-30 para **1-120** (suporta episódio de até ~12 min)
- **Painel Ferramentas**: ComfyUI entra como item detectável (status presente/ausente)
- **Tela Render**: seleção de estilo (LoRA detectado) e duração com explicação em
  pt-BR; progresso por cena via SSE

**Fora do escopo**: upload para streaming, voz TTS, edição manual de clipes,
treino de LoRA.

## Capabilities

### New Capabilities

- `render-comfyui`: Geração de imagem e vídeo por cena via ComfyUI local, cada cena
  como job na fila (reaproveita F0), status via SSE, arquivos salvos no workspace
- `export-video`: Stitch de todos os clipes em um único MP4 via ffmpeg (Python
  embutido), como job na fila

### Modified Capabilities

- `projetos`: Adiciona campo `alias`; range `duracao_cena_s` 3-30 s → 3-6 s;
  range `num_cenas` 1-30 → 1-120
- `ferramentas-ollama`: Adiciona ComfyUI ao painel como ferramenta detectável
- `telas-projeto`: Adiciona tela "Render" com estilo (LoRA), duração e progresso

## Impact

| Área | O que muda |
|---|---|
| Backend | `render_comfyui.ts`, `export_video.ts` (novos); migration 006 (`alias`); contratos ComfyUI |
| Frontend | `render_projeto.vue` (nova); `novo_projeto.vue` (range + alias); `detalhe_projeto.vue` (botão Render) |
| Workspace | Subpasta `projetos/<alias>/cena_<ordem>/{imagem.png, video.mp4}` |
| Fila de jobs | Novos tipos `render_imagem` e `render_video`; não muda o scheduler da F0 |
| Ferramentas | ComfyUI detectado em `:8188/health` no painel Ferramentas |
