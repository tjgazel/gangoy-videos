# Design

## Contexto medido (testes de 09–10/12/2026)

Máquina: GPU 0 RTX 5070 Ti 16 GB (PCIe x16), GPU 1 RTX 5060 Ti 16 GB (PCIe x4), 64 GB de RAM. Tempos (GPU 0 / GPU 1): Z-Image Turbo bf16 1280x720 7 / 15 s; Wan 2.2 14B + lightx2v 4 passos 832x480 81 quadros 75 / 139 s (RAM do sistema até 47 GB); ACE-Step 60 s 8–12 s; MMAudio bf16 5 s de vídeo 12 s; SeedVR2 3B 50 s. Tudo coube em 16 GB. Resultados completos em `testes-vram.md`, nesta pasta.

## Decisões

### D1. Kit é uma lista de ids do catálogo, não um pacote novo
`backend/modelos/kits.ts` define `KITS: Kit[]` com `{ id, nome, descricao, modelos: string[] (ids do CATALOGO), nos: NoCustomizado[] }`. O estado do kit é derivado de `estado_modelo` de cada id (já existente) mais a presença da pasta do nó. Um arquivo compartilhado é só o mesmo id em dois kits; não há contagem de referências gravada.
*Alternativa descartada:* tabela no banco com o que está instalado. O disco já é a fonte da verdade (tamanho igual ao catálogo) e o banco poderia divergir.

### D2. Catálogo novo substitui o antigo
O `CATALOGO` passa a ter só os arquivos dos 4 kits (ids estáveis, `sha256` e `tamanho_bytes` do Hugging Face). O tipo do item ganha `'clip_vision' | 'mmaudio'` só se necessário; os arquivos do MMAudio vão para `models/mmaudio` (pasta exigida pelo nó). `PASTA_POR_TIPO` ganha `mmaudio`. Saem SDXL, RealVis, Juggernaut, Animagine, LoRAs SDXL, LTX, T5, Wan 5B e `wan2.2_vae`, mais `pacotes_movimento.ts`, as rotas `/api/movimento/pacotes*`, a configuração `movimento_ltx_resolucao` e o `seletor_resolucao_ltx.tsx`. Arquivos antigos no disco ficam onde estão (fora do escopo apagá-los).

### D3. Nó customizado: clone fixo e pip com restrição do torch
`NoCustomizado = { nome, repo, commit, pasta }`. Instalar: `git clone` + `git checkout <commit>` em `ferramentas/comfyui/custom_nodes/<pasta>`; depois `python -m pip install -r requirements.txt -c <arquivo de restrição>`, com o arquivo de restrição gerado na hora contendo `torch==<versão instalada>` (lida com `python -c "import torch;print(torch.__version__)"`). O executor de comandos é injetável para teste. MMAudio: `kijai/ComfyUI-MMAudio` no commit `8eaeb72` (o testado). O BigVGAN que o nó baixa sozinho na 1ª execução fica fora do kit (o nó cuida disso); o design da `tipos-de-cena` revê se vale pré-baixar.
*Alternativa descartada:* `pip install` sem restrição — pode trocar o torch e quebrar o ComfyUI (o `torchaudio` do Foley mostrou o risco).

### D4. Z-Image em bf16 e estilo por texto
Grafo do template oficial `image_z_image_turbo`: `UNETLoader(z_image_turbo_bf16)` → `ModelSamplingAuraFlow(shift 3)` → `KSampler(8 passos, cfg 1, res_multistep, simple)`; `CLIPLoader(qwen_3_4b, tipo lumina2)`; positivo em `CLIPTextEncode`, negativo por `ConditioningZeroOut` (com cfg 1 o negativo não tem efeito; o texto negativo continua montado para a assinatura, sem mudar o requisito "Prompt composto por cena"); `EmptySD3LatentImage` na resolução do projeto. O texto de estilo de cada visual fica em `visuais.ts` (`estilo_prompt`). Os campos `checkpoint` e `estilo` do projeto passam a guardar o arquivo do Z-Image e `null`; `modelo_movimento` fica `wan` (o valor passa a significar o 14B).
*Alternativa descartada:* nvfp4 (5 s, menos VRAM). A comparação visual mostrou perda de detalhe e artefatos; o bf16 custa 2 s por imagem e roda em qualquer placa, sem regra especial para RTX 50.

### D5. Wan 2.2 14B em dois estágios com 4 passos
Grafo do template `video_wan2_2_14B_i2v` com as LoRAs lightx2v: dois `UNETLoader` (alto e baixo) → `LoraLoaderModelOnly` cada → `ModelSamplingSD3(shift 5)`; `WanImageToVideo(832x480, length, start_image)`; `KSamplerAdvanced` 1 (add_noise, passos 0–2 de 4, cfg 1, euler, simple, retorna com ruído) e 2 (passos 2–4); `VAEDecode` → `SaveWEBM` (mantém a conversão ffmpeg atual para mp4). Quadros: `min(81, 4k+1 ≥ duração × 16)`; a conversão estica até a duração da cena. Mínimo de VRAM livre: 12 GB (pico medido 13,5 GB com offload). A faixa de duração do modo `movimento` continua 3–6 s.
*Alternativa descartada:* 720p direto (280 s por cena e 52 GB de RAM) e HunyuanVideo 1.5 (163 s). Upscale com SeedVR2 fica para a `tipos-de-cena`.

### D6. Uma instância por placa, porta pelo índice da placa
`gpus_comfyui` (config do banco, JSON) substitui `gpu_comfyui`; a env `GANGOY_GPU_COMFYUI` continua com precedência. Porta = 8188 + índice da placa (decidido em 10/12 no apply: pela posição, desligar a GPU 0 mudaria a porta da GPU 1). Mudar a lista pelo `PUT` sobe ou encerra só a instância da placa que entrou ou saiu. `config.url_comfyui` dá lugar a `url_da_placa(gpu)`. O auto-início percorre a lista em série (evita duas cargas de Python ao mesmo tempo) e registra um PID por porta (`processo_comfyui.ts` vira um mapa). Instalar nó reinicia só as instâncias com PID registrado.
*Alternativas descartadas:* `MultiGPU_WorkUnits` nativo (mais lento nesta máquina e travou com o Wan 480p); DisTorch/ComfyUI-MultiGPU (só memória, repositório arquivado); Raylight (exige NCCL, ausente no Windows).

### D7. Grupo `comfyui` puxado pela placa livre
Na fila, `render_imagem` e `render_movimento` entram com `gpu = 'comfyui'` (valor do grupo). O executor cria um worker por placa da lista (e mantém os das outras chaves, como a voz). O worker da placa P, quando livre, busca o próximo pendente com `gpu = P` ou `gpu = 'comfyui'`; para um job do grupo, calcula o fim estimado em P (agora + média de P) e em cada outra placa ocupada Q (início do job atual de Q + média dele em Q + média do job candidato em Q); se alguma Q terminar antes, P não o pega (e tenta o próximo pendente que só ela pode rodar). Ao pegar, grava `gpu = P` no mesmo `UPDATE` que marca `executando`. As médias vêm de `finalizado_em − início` dos últimos 20 `concluido` por `(nome, gpu)`; isso exige gravar o início (`iniciado_em`), via migração `002_jobs_iniciado_em.sql`. Uma reavaliação ocorre a cada fim de job (o worker que esperava é acordado).
*Alternativa descartada:* decidir a placa ao enfileirar (divisão fixa 2:1). Não se adapta a filas mistas nem a placas ocupadas por voz; a regra de puxar com estimativa dá a proporção sozinha.

### D8. Manipuladores recebem a URL da placa
O apoio do manipulador (`ApoioJob`, em `ciclo_job.ts`) ganha `url_comfyui` resolvida a partir da placa gravada no job; `job_render_imagem.ts` e `job_movimento.ts` deixam de usar a URL global. A VRAM checada é a da placa do job.

### D9. Telas
Modelos: `secao_kits.tsx` com `card_kit.tsx` (estado, tamanho, faltam, visuais, Instalar/Completar/Remover com confirmação, lista recolhida de arquivos usando o `item_modelo` atual). Sistema: sai `<SecaoModelos/>`; `seletor_gpu_comfyui.tsx` vira `placas_comfyui.tsx` (linha por GPU com chave, porta, estado e médias de `GET /api/recursos/placas`). `cards_visual.tsx` passa a instalar o kit que falta (`instalar_kit`).

## Riscos
- **RAM:** dois Wan 14B ao mesmo tempo chegam a ~47 GB; com o Ollama carregado pode faltar. Mitigação: o Ollama já não roda junto com o ComfyUI (spec `auto-abrir-comfyui`); se faltar, o job falha e o fallback Ken Burns atual entra.
- **Placa mais lenta pegando o último job:** coberto pela regra de espera do D7.
- **Ollama e a 2ª placa:** se o Ollama estiver usando a GPU 1, a instância dela continua ociosa em VRAM (`--cache-none`); nada muda em relação a hoje.
- **Download grande:** ~78 GB para imagem + vídeo + base; o usuário instala por kit e vê o tamanho antes.

## Migração
Projetos existentes com visual antigo continuam com os mesmos ids de visual; o primeiro save grava os campos novos. Não há dado a migrar além da coluna `jobs.iniciado_em` (nula nos jobs antigos, que não entram nas médias).

## Medição real (tarefa 5.1, 10/12)
Episódio curto de 2 cenas (720p, visual `realista`, 5 s por cena), com as duas placas ligadas (8188 e 8189):
- Imagem (Z-Image Turbo, 1280x720): 15,0 s na placa 0 (5070 Ti) e 18,7 s na placa 1 (5060 Ti), em paralelo.
- Vídeo de IA (Wan 2.2 14B, 4 passos, esticado para 5 s a 24 fps): 90,9 s na placa 0 e 145,5 s na placa 1, em paralelo.
- Total do pedido até o último vídeo: 164,2 s. Cada placa puxou o job seguinte da fila do grupo `comfyui`.
- Fechar a API (`parar()`) deixou 8188, 8189 e 8787 livres.
- Achados corrigidos na verificação: o render recusava o Z-Image porque procurava em `checkpoints` (tarefas 4.5 e 4.6), e a imagem saía em 1344x768 (bucket do SDXL); agora sai na resolução do projeto (1280x720; 1920x1088 no 1080p).
