# Design

## Context

- **Catálogo:** `backend/modulos/catalogo_modelos.ts` tem o `CATALOGO` com `id`, `nome`, `tipo` (`checkpoint`, `diffusion_model`, `text_encoder`, `vae`), `arquivo`, `url`, `tamanho_bytes` e `pacote` (pesos de vídeo). O estado é `instalado` quando o arquivo está na pasta do tipo com o tamanho exato.
- **Lista de checkpoints na Configurações:** sai do catálogo, só com os instalados que não são de vídeo. A lista de estilos sai do ComfyUI (`listar_loras`, via `LoadLoRA`), então mostra qualquer LoRA que esteja na pasta `models/loras`.
- **Estilo no prompt:** `prompt_cena.ts` só repassa o LoRA para o workflow (`lora`); o prompt positivo não muda.
- **Workflow de imagem:** 25 passos, cfg 6,5 e `dpmpp_2m`.
- **Duração do episódio:** `max_min_episodio` (3 a 10) já é aceito no PUT do projeto e define os momentos do plano, a divisão do documento em episódios e o tempo de cada bloco de cenas.

## Decisions

**D1 · Itens novos do catálogo.** Todos conferidos na API do Hugging Face: arquivo na raiz do repositório, tamanho em bytes, licença e sem acesso restrito.

| id | tipo | arquivo | bytes | licença | gatilho |
|---|---|---|---|---|---|
| `realvisxl_v5` | checkpoint | `RealVisXL_V5.0_fp16.safetensors` (SG161222/RealVisXL_V5.0) | 6938065488 | openrail++ | — |
| `juggernaut_xl_v9` | checkpoint | `Juggernaut-XL_v9_RunDiffusionPhoto_v2.safetensors` (RunDiffusion/Juggernaut-XL-v9) | 7105348188 | creativeml-openrail-m | — |
| `animagine_xl_4` | checkpoint | `animagine-xl-4.0-opt.safetensors` (cagliostrolab/animagine-xl-4.0) | 6938350040 | openrail++ | — |
| `lora_render_3d` | lora | `3d_render_style_xl.safetensors` (goofyai/3d_render_style_xl) | 85450700 | apache-2.0 | `3d style, 3d render` |
| `lora_aquarela` | lora | `watercolor_v1_sdxl.safetensors` (ostris/watercolor_style_lora_sdxl) | 11860808 | apache-2.0 | `watercolor painting` |
| `lora_pixel_art` | lora | `pixel-art-xl.safetensors` (nerijs/pixel-art-xl) | 170543052 | creativeml-openrail-m | `pixel art` |
| `lora_papercut` | lora | `papercut.safetensors` (TheLastBen/Papercut_SDXL) | 340786114 | creativeml-openrail-m | `papercut` |
| `lora_giz_de_cera` | lora | `crayons_v1_sdxl.safetensors` (ostris/crayon_style_lora_sdxl) | 48101644 | apache-2.0 | `crayon drawing` |

A URL é `https://huggingface.co/<repo>/resolve/main/<arquivo>`. O SDXL Base ganha descrição e licença (openrail++).

- **Descartados:**
  - DreamShaper XL: só tem o formato diffusers, sem um arquivo único que o ComfyUI carregue como checkpoint;
  - "toy face": licença "other";
  - versões fp32 e "turbo": o dobro do tamanho, ou outros passos e cfg.
- **Gatilhos de aquarela e giz de cera:** esses repositórios não declaram um gatilho. Usamos a descrição do estilo em inglês, que funciona como gatilho fraco; a conferência na tela diz se basta.

**D2 · Campos do catálogo.** `descricao` (pt-BR, uma ou duas frases sobre o efeito visual), `licenca` e `gatilho` (só LoRA). O tipo `lora` tem a pasta `loras`. `checkpoint_padrao` e a lista de checkpoints ignoram as LoRAs.

**D3 · Descrição na tela.**
- A Configurações já lê o catálogo para os checkpoints; o estilo cruza o nome do arquivo vindo do ComfyUI com o `arquivo` do catálogo.
- Fora do catálogo, mostra "LoRA adicionada por você, sem descrição".
- O texto fica no `hint` persistente do `v-select`, para não ocupar outra linha quando vazio.

**D4 · Gatilho no prompt.**
- `prompt_da_cena` já recebe o `estilo` (arquivo da LoRA); busca o gatilho no catálogo pelo arquivo e o põe no começo do positivo.
- Como o gatilho entra no positivo, a assinatura da imagem já o considera, e trocar o estilo marca as imagens como desatualizadas.
- Os gatilhos são em inglês, então a barreira de português não reclama.

**D5 · Duração editável.**
- O campo vai para a aba Configurações (`v-select` de 3 a 10) e entra no mesmo `atualizar_projeto`.
- Com documento e valor diferente, o "Salvar" abre o mesmo diálogo da ideia nova, com o texto da divisão em episódios, e gera o enredo depois.
- Sem documento, só grava e mostra o aviso.
- **Descartado:** refazer só a divisão do documento, sem o plano. Os episódios novos precisam de títulos, resumos e personagens, que vêm do plano.

**D6 · Seção Modelos agrupada.** `secao_modelos.vue` agrupa por tipo: checkpoint que não é de vídeo → "Checkpoints de imagem"; `lora` → "Estilos". Os arquivos com `pacote` continuam fora dos grupos, porque a seção "Pesos de movimento" já os instala juntos; um grupo "Vídeo" duplicaria essa seção (descoberto na aplicação). A descrição vai abaixo do nome.

## Risks / Trade-offs

- **Parâmetros por checkpoint:** cada checkpoint tem passos e cfg recomendados diferentes. Animagine XL e Juggernaut costumam pedir cfg menor que 6,5. A conferência na tela compara as imagens; ajustar por checkpoint fica fora do escopo.
- **Animagine XL e o resto do prompt:** ele foi treinado com tags de anime ("1girl, ..."). Com o nosso prompt descritivo o resultado pode ser mais fraco; a descrição avisa isso.
- **Downloads grandes:** cerca de 7 GB por checkpoint. Só com o clique do usuário; na verificação, só com a autorização dele.
