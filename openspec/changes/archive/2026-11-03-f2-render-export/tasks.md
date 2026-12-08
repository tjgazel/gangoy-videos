# Tasks

## 1. Fundação — alias e ranges

- [x] 1.1 Adicionar coluna `alias` (migration 006) + função `gerar_alias(title, existentes)` em `projetos.ts` + teste cobrindo "Alias gerado pelo título" e "Colisão de alias" (specs: `projetos` — Alias).
  Arquivos: `banco/migrations/006_alias.sql` (novo), `backend/modulos/projetos.ts`, `testes/projetos_alias.test.ts` (novo)

- [x] 1.2 Atualizar ranges no `esquema_projeto` (`duracao_cena_s`: 3-6, `num_cenas`: 1-120) + teste cobrindo rejeição de valores fora do range (design D-7).
  Arquivos: `backend/contratos/esquema_projeto.ts`, `testes/contratos_f1.test.ts` (ou arquivo equivalente)

## 2. Serviço ComfyUI

- [x] 2.1 Criar `servico_comfyui.ts` com `verificar_saude()`, `enviar_prompt(workflow)→prompt_id`, `aguardar(prompt_id)→resultado` e `listar_loras()` + teste com fake em `localhost:8188` cobrindo "ComfyUI ausente" e "ComfyUI presente" (spec: `render-comfyui` — Detecção).
  Arquivos: `backend/modulos/servico_comfyui.ts` (novo), `testes/servico_comfyui.test.ts` (novo)

- [x] 2.2 Criar `workflow_comfyui.ts` com `montar_workflow_imagem({prompt, seed, lora, resolucao})` e `montar_workflow_video({imagem, duracao_s, lora})` + teste validando a estrutura JSON retornada (design D-2).
  Arquivos: `backend/modulos/workflow_comfyui.ts` (novo), `testes/workflow_comfyui.test.ts` (novo)

## 3. Jobs de renderização

- [x] 3.1 Criar `job_render_imagem.ts` (submete workflow à ComfyUI, aguarda, salva PNG em `projetos/<alias>/cena_<ordem>/imagem.png`) e registra o job `render_imagem` em `fila_jobs.ts` + teste cobrindo "Renderização bem-sucedida" e "ComfyUI indisponível" (spec: `render-comfyui` — Imagem).
  Arquivos: `backend/modulos/job_render_imagem.ts` (novo), `backend/modulos/fila_jobs.ts`, `testes/job_render_imagem.test.ts` (novo)

- [x] 3.2 Criar `job_render_video.ts` (requer `imagem.png` presente, submete workflow img2vid à ComfyUI, salva MP4 em `projetos/<alias>/cena_<ordem>/video.mp4`) e registra o job `render_video` em `fila_jobs.ts` + teste cobrindo "Vídeo bem-sucedido" e "Vídeo sem imagem anterior" (spec: `render-comfyui` — Vídeo).
  Arquivos: `backend/modulos/job_render_video.ts` (novo), `backend/modulos/fila_jobs.ts`, `testes/job_render_video.test.ts` (novo)

- [x] 3.3 Criar `job_exportar.ts` (verifica todos os `video.mp4` presentes, chama ffmpeg via Python embutido, salva `projetos/<alias>/video_final.mp4`) e registra o job `exportar` em `fila_jobs.ts` + teste cobrindo "Exportação com todos os clipes" e "Cena sem vídeo" (spec: `export-video`).
  Arquivos: `backend/modulos/job_exportar.ts` (novo), `backend/modulos/fila_jobs.ts`, `testes/job_exportar.test.ts` (novo)

## 4. API e Ferramentas

- [x] 4.1 Adicionar ComfyUI ao painel Ferramentas (`ferramentas.ts`) com detecção via `verificar_saude()` + teste cobrindo "ComfyUI no painel" (spec: `ferramentas-ollama` — painel).
  Arquivos: `backend/modulos/ferramentas.ts`, `testes/ferramentas.test.ts` (ou equivalente)

- [x] 4.2 Adicionar rotas `POST /api/render/:id`, `POST /api/render/:id/cena/:ordem`, `GET /api/loras`, `POST /api/exportar/:id` em `servidor.ts` + teste E2E das rotas (specs: `render-comfyui` + `export-video` + `telas-projeto`).
  Arquivos: `backend/servidor.ts`, `testes/servidor_f2.test.ts` (novo)

## 5. Frontend

- [x] 5.1 Criar `render_projeto.vue` com lista de LoRAs (nome + descrição em pt-BR), seletor de duração (3-6 s), total estimado, botão "Renderizar tudo" e progresso por cena via SSE + rotas em `router.ts` e métodos em `api.ts` + `vue-tsc` limpo (spec: `telas-projeto` — Tela Render, "Seleção" + "Progresso por cena").
  Arquivos: `frontend/src/telas/render_projeto.vue` (novo), `frontend/src/api.ts` (métodos F2 + `ErroApi`), `frontend/src/router.ts` (`/projetos/:id/render`)

- [x] 5.2 Adicionar botão "Renderizar" e "Exportar MP4" em `detalhe_projeto.vue`, com desabilitação quando há cenas sem `video.mp4` + `vue-tsc` limpo (spec: `telas-projeto` — "Exportar MP4 final").
  Arquivos: `frontend/src/telas/detalhe_projeto.vue` (botões + exibição de caminho/tamanho), `backend/servidor.ts` (`GET /api/projetos/:id/estado-render`), `frontend/src/api.ts` (`obter_estado_render`), `testes/servidor_f2.test.ts` (2 testes do estado)

## 6. Verificação

- [x] 6.1 Suíte completa: `npm test` sem falhas + `tsc` e `vue-tsc` exit 0. Conferir manual: cada cenário marcado "verificação na tela" nas specs abre sem erro na UI (ComfyUI fake com `GANGOY_FAKE_GPS=1`).
  131/131 testes, typechecks exit 0. Os 6 cenários confirmados na tela: seleção de estilo/duração (LoRAs com descrição, slider 3-6 s, total estimado), progresso por cena em tempo real (pendente → gerando → concluída), exportação com path + tamanho do `video_final.mp4`, loading do botão durante o job, e painel Ferramentas com ffmpeg/Ollama/ComfyUI ok. Corrigido na verificação: `:icon="mdiCheckCircle"` em 2 telas e slot `#item` para exibir a descrição das LoRAs no `v-select`.
