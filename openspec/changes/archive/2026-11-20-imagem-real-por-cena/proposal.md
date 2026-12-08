# Proposal

## Why

A imagem real de uma cena nunca foi gerada (diagnóstico §1 e §3): o workflow fixa
`sdxl_base_10.safetensors`, ninguém baixa os pesos e o prompt é só `cenas.descricao`, sem a
ficha visual nem o seed dos personagens. Esta é a change 4 do roadmap
(`docs/003-reanalise/roadmap.md`): o usuário passa a ver, na tela, a imagem que o ComfyUI de
verdade gerou para cada cena, com personagens consistentes.

## What Changes

- Catálogo de pesos (checkpoint SDXL do Hugging Face) com detecção do que está instalado,
  download com progresso SSE e seção "Modelos" na tela Sistema
  (`GET /api/modelos/catalogo`, `POST /api/modelos/:id/instalar`).
- Migration `010`: `projetos.checkpoint`; o checkpoint é validado antes de enviar o job e,
  se faltar, o erro sugere "instale em Sistema › Modelos".
- Montador de prompt por cena: personagens presentes (ficha visual), estilo/LoRA, negativo
  fixo e seed inteiro determinístico.
- Workflow SDXL de imagem corrigido: usa o checkpoint do projeto, ganha `VAEDecode` e o
  `LoraLoader` passa a usar `lora_name`. Teste valida o grafo contra um esquema mínimo de
  nós do ComfyUI core.
- Rota `GET /api/midia/:projeto_id/*caminho` (só dentro da pasta do projeto, lista branca
  de extensões, `Range`) e helpers `pasta_projeto`/`pasta_cena` em `caminhos.ts`,
  substituindo os 6 usos espalhados.
- Frontend: `previa_midia.vue`; etapa Render vira storyboard em grade (thumbnail,
  `progresso_job`, "re-gerar esta cena", seletor de checkpoint); etapa Cenas mostra a
  thumbnail no `card_cena`.
- Verificação real contra o ComfyUI em `localhost:8188`, com print do storyboard.

Fora do escopo: vídeo por cena (changes 5 e 9), LoRA treinada por personagem, IP-Adapter
(evoluções registradas no design), edição de personagens e wizard de projeto (change 7),
CORS/token (change 8).

## Capabilities

### New Capabilities
- `modelos-peso`: catálogo de pesos de modelo, detecção de instalados, download com
  progresso e a seção Modelos da tela Sistema.
- `midia-projeto`: entrega segura dos arquivos de mídia do workspace de um projeto ao
  frontend, com prévia de imagem, vídeo e áudio.

### Modified Capabilities
- `render-comfyui`: a imagem por cena passa a usar o checkpoint do projeto e um prompt
  composto (personagens, estilo, negativo, seed inteiro); o workflow é validado contra o
  esquema de nós.
- `projetos`: novo campo `checkpoint` com padrão e validação no envio.
- `telas-projeto`: storyboard na etapa Render e thumbnail na etapa Cenas.

## Impact

- Backend: `backend/modulos/catalogo_modelos.ts` (novo), `prompt_cena.ts` (novo),
  `workflow_comfyui.ts`, `job_render_imagem.ts`, `caminhos.ts`, os 4 jobs e as rotas que
  montam `projetos/<alias>/cena_N`, rota de mídia, migration
  `banco/migrations/010_checkpoint.sql`, contratos em `compartilhado/contratos/`.
- Frontend: `componentes/base/previa_midia.vue`, `telas/projeto/etapa_render.vue`,
  `etapa_cenas.vue`, `card_cena.vue`, tela Sistema, `api.ts`.
- Rede: download de cerca de 7 GB do Hugging Face, só sob ação do usuário.
- Sem dependência npm nova.
