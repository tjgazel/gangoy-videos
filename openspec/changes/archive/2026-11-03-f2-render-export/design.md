# Design

## Context

F0 entrega: SQLite, workspace, fila de jobs (GPU scheduler), SSE, painel Ferramentas.
F1 entrega: CRUD projetos, personagens, enredo (Ollama), telas básicas.
`esquema_entrada_imagem.ts` (F0 T-13) é o placeholder do contrato imagem→vídeo.

## Goals / Non-Goals

**Goals:**
- Renderizar imagem + vídeo por cena via ComfyUI local, cada cena como job na fila
- Exportar MP4 final via ffmpeg (Python embutido)
- Alias automático do projeto para uso como nome de pasta no workspace
- Painel Ferramentas inclui ComfyUI como item detectável

**Non-Goals:**
- Upload/streaming, voz TTS, treino de LoRA, seleção manual de workflow
- Modificações na F0 (fila-jobs, scheduler GPU)

## Decisions

### D-1: API ComfyUI via REST nativa
**Decisão**: Usar `POST /prompt` e `GET /history/{id}` diretamente.

| Alternativa | Descartada porque |
|---|---|
| Cliente Python/Node dedicado | Mais dependência; `servico_ollama.ts` já estabelece o padrão REST |
| Workflow JSON estático em config | Rígido; impede parametrizar seed, LoRA, resolução por cena |

**Consequência**: novo módulo `servico_comfyui.ts` no padrão de `servico_ollama.ts`,
com função `enviar_prompt(workflow: Record<string, unknown>): string` que retorna
o `prompt_id` do ComfyUI, e `aguardar(prompt_id): Promise<HistoricoComfyUI>`.

### D-2: Workflow JSON montado dinamicamente pelo app
**Decisão**: O app constrói o JSON do workflow em cada job, com template por tipo
(`imagem` text2img e `video` img2vid) e parâmetros interpolados (prompt, seed,
LoRA, duração, resolução).

**Racional**: cada cena tem seed diferente (DT-3 F1) e o usuário pode trocar LoRA
ou duração a qualquer momento sem recriar o projeto.

**Estrutura**: `montar_workflow_imagem({prompt, seed, lora, resolucao})` e
`montar_workflow_video({imagem, duracao_s, lora})` em `workflow_comfyui.ts`.

### D-3: Alias — função pura, coluna UNIQUE no SQLite
**Decisão**: `gerar_alias(titulo, aliases_existentes): string`
- `normalize('NFD')` → remove acentos → minúsculo → espaços para hífens → remove `[^a-z0-9-]`
- Se já existe no banco: acrescenta `-2`, `-3`, …
- Migration 006: `ALTER TABLE projetos ADD COLUMN alias TEXT UNIQUE`

### D-4: Dependência render_video → render_imagem no nível do app
**Decisão**: Quando o job `render_imagem` conclui, o backend submete o
`render_video` correspondente. A fila F0 não precisa de suporte a dependência.

**Racional**: F0 define "1 job por GPU, série". A ordem de submissão já
garante a sequência. Adicionar dependência na F0 mudaria specs existentes.

### D-5: Python embutido só no job `exportar`
**Decisão**: `exportar` usa `python -c "import subprocess; subprocess.run(['ffmpeg', ...])"`
ou `ffmpeg.exe` diretamente via `execFile` do Node. O `esquema_entrada_imagem.ts`
continua válido como contrato, mas o job `exportar` constrói a lista de clipes
no backend e chama ffmpeg com `concat`.

### D-6: Detecção de LoRAs via `GET /api/object_info`
**Decisão**: O backend chama `GET localhost:8188/api/object_info/LoadLoRA` (ou
equivalente) para listar os LoRAs disponíveis. Para cada LoRA retornado, o app
tem uma tabela local de descrições (chave = nome do arquivo, valor = descrição
em pt-BR). LoRAs sem descrição na tabela mostram apenas o nome do arquivo.

### D-7: Ranges atualizados no zod
- `duracao_cena_s`: `z.number().int().min(3).max(6).default(5)`
- `num_cenas`: `z.number().int().min(1).max(120).default(5)`

## Risks / Trade-offs

| Risco | Mitigação |
|---|---|
| ComfyUI muda o formato do workflow sem aviso | Template versionado; teste com ComfyUI fake em CI |
| `GET /api/object_info` retorna estrutura diferente por versão | Parser defensivo: retorna lista vazia em erro, sem 500 |
| Job `render_video` depende de `imagem.png` em disco | Validação na fila: se não existe, job falha com mensagem clara |
| ffmpeg não está na PATH na máquina do usuário | Painel Ferramentas já detecta ffmpeg (F0); UI bloqueia "Exportar" se ausente |
| 120 cenas × 6 s = job muito longo | Progresso via SSE já cobre; usuário pode cancelar (F0) |

## Open Questions
- Formato exato do workflow JSON por modelo (Wan2.1, SVD, Flux) — definir em
  `workflow_comfyui.ts` no apply, testando contra ComfyUI fake (mesmo padrão
  que a F1 usou para Ollama fake).
