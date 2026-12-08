# Design

## Context

- O vídeo por cena é o job `render_video` (`job_video_ken_burns.ts`): `executores_video` escolhe
  por `modo`, e `movimento` lança "chega em breve"; `garantir_modo_video_disponivel` responde 422
  nas rotas (`rotas/render.ts`). `enfileirar_video_cena` monta os parâmetros; o encadeamento
  imagem → vídeo (`manipuladores_jobs.ts`) só acontece no modo `ken_burns`.
- `projetos.modo_video` tem `CHECK (modo_video IN ('ken_burns','movimento'))` (migration `011`).
  Próxima migration livre: `014` (o roadmap reservou até `013`).
- `servico_comfyui.ts` tem `enviar_prompt`, `aguardar` (polling de `/history`, `POST /interrupt`
  no abort) e `extrair_arquivo` (primeiro item `type: output` de qualquer lista de saída). Não há
  upload de imagem; `aguardar` devolve `status_str: 'error'` sem a mensagem do ComfyUI.
- `catalogo_modelos.ts` já baixa com `.part`, sha256, checagem de disco e SSE `modelo_progresso`,
  mas só conhece `tipo: 'checkpoint'` e a pasta `models/checkpoints`.
- `escolher_gpu` manda `render_imagem` para `"0"` e `render_video` para `compartilhada`. O
  ComfyUI é lançado com `main.py --cache-none`, sem escolher dispositivo (usa o CUDA 0).
- O `object_info` do ComfyUI instalado tem nativos todos os nós necessários: `LTXVImgToVideo`,
  `LTXVConditioning`, `LTXVScheduler`, `Wan22ImageToVideoLatent`, `CLIPLoader` (tipos `ltxv` e
  `wan`), `UNETLoader`, `VAELoader`, `ModelSamplingSD3`, `SamplerCustom`, `KSamplerSelect`,
  `SaveWEBM`, `SaveVideo`, `CreateVideo`. Nenhum nó customizado é preciso.

## Goals / Non-Goals

**Goals:** clipe img2vid real por cena com dois modelos à escolha; o usuário vê antes do clique o
que vai baixar; falta de VRAM nunca trava a fila nem mexe no Ollama; testes só com fakes.

**Non-Goals:** progresso real por passo (WebSocket do ComfyUI); afinar a qualidade dos
parâmetros além dos padrões oficiais (fica para a verificação manual).

## Decisions

**D1. Dados do projeto: coluna nova em vez de ampliar o CHECK.** Migration
`014_modelo_movimento.sql`: `modelo_movimento TEXT NOT NULL DEFAULT 'ltx' CHECK (IN ('ltx','wan'))`
e `fallback_ken_burns INTEGER NOT NULL DEFAULT 1 CHECK (IN (0,1))`. `modo_video` fica
`ken_burns` | `movimento`. Na tela os três itens são `ken_burns`, `ltx` e `wan`, traduzidos para o
par (`modo_video`, `modelo_movimento`). Alternativa descartada: trocar o CHECK de `modo_video` para
`ken_burns|ltx|wan` (SQLite exige recriar a tabela `projetos`, que tem FKs de `cenas` e
`personagens`).

**D2. Job separado `render_movimento`, mesma referência `video:<id>:cena_<n>`.** O nome separado
deixa o agendador mandá-lo para a GPU do ComfyUI sem olhar parâmetros (D9); a referência igual
mantém o store do projeto, o card e o player sem mudança. `enfileirar_video_cena` escolhe o nome
pelo modo; o encadeamento imagem → vídeo passa a valer nos dois modos. `garantir_modo_video_disponivel`
vira a checagem de pesos (D11). Alternativa descartada: um só `render_video` com GPU escolhida
por parâmetro (exigiria mudar a assinatura de `escolher_gpu` e a fila).

**D3. Só nós nativos, conferidos em tempo de execução.** Cada pacote declara a lista de nós
(`nos_exigidos`). Antes do envio, o job pede `GET /object_info/<nó>` para cada um; ausente →
`ErroOperacional` "O ComfyUI instalado não tem o nó X" com sugestão "Atualize o ComfyUI no painel
Ferramentas". Nenhuma instalação de nó customizado nesta change.

**D4. Grafo LTX-Video (img2vid).** `CheckpointLoaderSimple` (`ltxv-2b-0.9.6-distilled-04-25.safetensors`,
traz o VAE) · `CLIPLoader` (`t5xxl_fp8_e4m3fn_scaled.safetensors`, `type: ltxv`) · dois `CLIPTextEncode` ·
`LoadImage` (imagem enviada, D6) · `LTXVImgToVideo` (`width 832`, `height 480`, `length`,
`batch_size 1`, `strength 1`) · `LTXVConditioning` (`frame_rate 24`) · `KSamplerSelect`
(`euler`) · `LTXVScheduler` (`steps 8`, `max_shift 2.05`, `base_shift 0.95`, `stretch true`,
`terminal 0.1`, `latent` do img2vid) · `SamplerCustom` (`cfg 1`, `noise_seed` = seed da cena) ·
`VAEDecode` · `SaveWEBM` (`vp9`, `fps 24`, `crf 16`). Montado em `workflow_movimento.ts`, puro.
Passos e cfg são do modelo distilled (D13); ficam em constantes para a tarefa 5.3 ajustar.

**D5. Grafo Wan 2.2 5B (TI2V).** `UNETLoader` (`wan2.2_ti2v_5B_fp16.safetensors`,
`weight_dtype default`) · `ModelSamplingSD3` (`shift 8`) · `CLIPLoader`
(`umt5_xxl_fp8_e4m3fn_scaled.safetensors`, `type: wan`) · `VAELoader` (`wan2.2_vae.safetensors`) ·
dois `CLIPTextEncode` · `LoadImage` · `Wan22ImageToVideoLatent` (`width 1280`, `height 704`,
`length`, `batch_size 1`, `start_image`) · `KSampler` (`steps 30`, `cfg 5`, `uni_pc`, `simple`,
`denoise 1`) · `VAEDecode` · `SaveWEBM`. Parâmetros dos exemplos oficiais do ComfyUI.

**D6. Imagem enviada por `POST /upload/image`.** Multipart com `image`, `subfolder: gangoy`,
`type: input`, `overwrite: true`, nome `<alias>_cena_<n>.png`; o `LoadImage` usa
`gangoy/<nome>`. Sobrescreve a cada envio (não acumula). Função nova `enviar_imagem` em
`servico_comfyui.ts`. Alternativa descartada: copiar direto para `ferramentas/comfyui/input/`
(acopla ao disco e falha com ComfyUI aberto por fora do app).

**D7. Saída `SaveWEBM` + conversão pelo ffmpeg do app.** O clipe `.webm` vem por `/view` (mesmo
padrão da imagem), vai para um temporário na pasta da cena e o ffmpeg grava `video.mp4` por
`gravar_atomico`: `setpts=<fator>*PTS`, `scale` + `crop` para a resolução do projeto, `fps=24`,
`-t <duração>`, `libx264`, `yuv420p`. Progresso do ffmpeg mapeado em 90–100. Alternativas
descartadas: `SaveVideo` (entrada `format` é combo dinâmico V3, formato pela API não confirmado) e
VideoHelperSuite (nó customizado).

**D8. Quadros e duração.** `fps = 24`; `alvo = ceil(duração × 24)`. LTX: menor `8k+1 ≥ alvo`,
teto 145. Wan: menor `4k+1 ≥ alvo`, teto 121. `fator = duração / (quadros / 24)` só quando > 1
(Wan em cena de 6 s: 1,19); o `-t` corta o excesso. A duração é a do clipe da cena
(`duracao_clipe`, a mesma do Ken Burns).

**D9. GPU do ComfyUI no `Config`.** `gpu_comfyui` (`GANGOY_GPU_COMFYUI`, padrão `"0"`). O
auto-início acrescenta `--cuda-device <n>` e `CUDA_DEVICE_ORDER=PCI_BUS_ID` no ambiente, para o
índice do CUDA bater com o do `nvidia-smi` usado no perfil de recursos. `escolher_gpu` recebe a
GPU do ComfyUI e a usa para `render_imagem` e `render_movimento` (mesmo worker: imagem e
movimento nunca disputam o ComfyUI). ComfyUI aberto por fora do app não é controlado.

**D10. VRAM e fallback.** Mínimos de VRAM livre por pacote: LTX 6 GB, Wan 9 GB (constantes em
`pacotes_movimento.ts`, calibradas na tarefa manual). O job lê a GPU do ComfyUI pelo
`listar_gpus` do perfil. Abaixo do mínimo, ou com erro de memória no histórico (`aguardar` passa
a devolver `mensagem` de `status.messages`/`execution_error`; casa `out of memory` ou
`OutOfMemory`): com `fallback_ken_burns`, chama `executar_video_ken_burns` com os mesmos dados e a
etapa "Ken Burns (sem VRAM)"; sem fallback, erro "Faltou memória de vídeo para o <modelo>" com
sugestão "Use LTX-Video ou Ken Burns, ou espere o Ollama liberar a GPU". Nunca `ollama stop`; o
`--cache-none` já libera a VRAM do ComfyUI entre prompts.

**D11. Pacotes de pesos.** `CATALOGO` ganha `tipo` `diffusion_model` | `text_encoder` | `vae`,
cada um com pasta própria em `models/`, e campo opcional `pacote`. `PACOTES` em
`pacotes_movimento.ts`: `{ id, nome, arquivos (ids do catálogo), vram_min_gb, nos_exigidos }`.
Rotas novas em `rotas/movimento.ts`: `GET /api/movimento/pacotes` e
`POST /api/movimento/pacotes/:id/instalar` (202; baixa em sequência os ausentes com
`instalar_modelo`; pedido repetido não duplica, porque `modelo_baixando` já é por arquivo). As
rotas de vídeo respondem 422 antes do 202 se faltar peso. Arquivos (HEAD do Hugging Face em
2026-11-20, `x-linked-size` e `x-linked-etag`/LFS oid = sha256):

| Pacote | Arquivo (pasta) | Repo | Tamanho |
|---|---|---|---|
| ltx | `ltxv-2b-0.9.6-distilled-04-25.safetensors` (checkpoints) | `Lightricks/LTX-Video` | 6.340.744.028 |
| ltx | `t5xxl_fp8_e4m3fn_scaled.safetensors` (text_encoders) | `comfyanonymous/flux_text_encoders` | 5.157.348.688 |
| wan | `wan2.2_ti2v_5B_fp16.safetensors` (diffusion_models) | `Comfy-Org/Wan-2.2`, `split_files/diffusion_models/` | 9.999.658.848 |
| wan | `wan2.2_vae.safetensors` (vae) | `Comfy-Org/Wan-2.2`, `split_files/vae/` | 1.409.400.960 |
| wan | `umt5_xxl_fp8_e4m3fn_scaled.safetensors` (text_encoders) | `Comfy-Org/Wan-2.1`, `split_files/text_encoders/` | 6.735.906.897 |

sha256: LTX distilled `94891bd4bd08de30d484befbfc54fdcffe6d1596a131baad700b9baa5e1de86b`; t5xxl fp8
`a498f0485dc9536735258018417c3fd7758dc3bccc0a645feaa472b34955557a`; Wan 5B
`456f901338bd9eadbded3828b819109a9b68e8a525ca5cf8d0049a69fcfeca1e`; Wan VAE
`e40321bd36b9709991dae2530eb4ac303dd168276980d3e9bc4b6e2b75fed156`; umt5
`c3355d30191f1f066b26d93fba017ae9809dce6c627dda5f6a66eaa651204f68`. URL:
`https://huggingface.co/<repo>/resolve/main/<caminho>` (os repos antigos `Wan_2.x_ComfyUI_*`
redirecionam para estes). Totais: LTX ~11,5 GB; Wan ~18,1 GB.
Reserva (se o distilled falhar na 5.3): `ltx-video-2b-v0.9.5.safetensors`, 6.340.729.500 bytes,
sha256 `720d15c9f19f7d0f6b2a92bbbc34410e2cfb2f6856a100b38f734fbf973d4adf`, com `steps 30` e `cfg 3`.

**D12. Prompt e progresso.** O prompt positivo e o negativo são os de `montar_prompt_cena`
(extraídos de `rotas/render.ts` para uma função `prompt_da_cena(banco, projeto, ordem)` reusada
pelo enfileiramento), mais o sufixo fixo `"subtle natural motion, gentle camera movement"`.
Progresso: "Enviando imagem" 3 → "Na fila do ComfyUI" 5 → "Gerando movimento" estimado até 85
(`progresso_estimado` com esperado LTX 90 s, Wan 800 s) → "Baixando clipe" 88 → "Convertendo"
90–100. A espera no ComfyUI tem limite por modelo (`LIMITE_MS`: LTX 5 min, Wan 30 min); ao
estourar, o `aguardar` faz `POST /interrupt` para não deixar a GPU ocupada com um resultado
descartado. Valores ajustados pela medição da 5.3 (RTX 5060 Ti 16 GB, cena de 5 s em 720p):
LTX ~20 s e pico de 14,8 GB; Wan ~790 s e pico de 13,9 GB.

**D13. Decisões do usuário (2026-11-20).**
- LTX: usar o **distilled 0.9.6** (8 passos) e o codificador **`t5xxl` fp8** (5,2 GB). Tamanhos e
  sha256 conferidos por HEAD no Hugging Face. Se o distilled não rodar com os nós nativos na 5.3,
  volta para o 0.9.5 (reserva em D11), trocando só a linha do catálogo e as constantes de D4.
- GPU do ComfyUI escolhida **na tela Sistema**: seletor com as GPUs de `/api/recursos`, gravado na
  chave `gpu_comfyui` da tabela `config` (`definir_config`). Precedência: `GANGOY_GPU_COMFYUI` (se
  definida) > `config.gpu_comfyui` > `"0"`; índice inexistente na máquina cai para `"0"` (o
  workspace é portátil). Trocar a GPU com o ComfyUI aberto pelo app mostra "Reinicie o ComfyUI
  para usar a GPU nova" e o botão de reiniciar que o painel já tem.
- `fallback_ken_burns` **ligado por padrão** (como em D1).

## Risks / Trade-offs

- [VRAM real diferente dos mínimos de D10] → constantes num só lugar; a tarefa manual mede e ajusta.
- [Wan 5B lento (minutos por cena)] → progresso estimado e etapa visíveis; LTX como opção leve.
- [GPU "0" do `nvidia-smi` diferente do CUDA 0] → `CUDA_DEVICE_ORDER=PCI_BUS_ID` (D9) e conferência manual.
- [ComfyUI desatualizado sem algum nó] → D3 dá a mensagem e a saída (atualizar pelo painel).
- [Downloads grandes (16–18 GB)] → tamanho e o que falta aparecem antes do clique; checagem de
  disco existente; `.part` + sha256.
- [Duas changes mexem no mesmo requisito] → regra 8b do roadmap antes do `apply`.

## Migration Plan

Migration `014` só acrescenta colunas com default; rollback = reverter a change (as colunas
ficam e são ignoradas). Os pesos ficam em `ferramentas/comfyui/models/` e podem ser apagados à mão.

## Open Questions

- Nenhuma pendente; os mínimos de VRAM (D10) e os parâmetros dos grafos são medidos na 5.3.
