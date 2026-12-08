# Design

## Context

Ver proposal.md (Why). Estado que molda a solução:
- `workflow_comfyui.ts:39-95` fixa `sdxl_base_10.safetensors`, não tem `VAEDecode`
  (`SaveImage` recebe o `LATENT` do KSampler) e o `LoraLoader` usa `name` em vez de
  `lora_name` (`ferramentas/comfyui/nodes.py:726`). O grafo nunca rodaria no ComfyUI real.
- O render só passa `cenas.descricao` (`servidor.ts:425-449` antes da change 3); o seed vem de
  `seed_cena` (`servidor.ts:380`, 12 hex → inteiro).
- `cenas` tem `descricao`, `texto_fala`, `falante` e `seed`; não há lista de personagens por
  cena. `personagens` tem `nome`, `descricao_visual`, `seed` (hex 64).
- `instalar_ferramentas.ts` já tem `baixar(url, destino, aoBaixar)` em stream
  (`baixar_real`, linhas 204-238, timeout fixo de 30 min) e o padrão de evento SSE
  `ferramenta_progresso` (`servidor.ts:206-227`).
- ComfyUI instalado em `ferramentas/comfyui/` com `models/checkpoints/` vazio.
- `projetos/<alias>/cena_N` é montado à mão em 6 lugares: `job_render_imagem.ts:117`,
  `job_render_video.ts:74`, `job_sintetizar_voz.ts:96`, `job_exportar.ts:69`, e as rotas de
  estado de render e de voz em `servidor.ts` (`:555`, `:663`; podem ter mudado de arquivo na
  change 3; localizar com `grep -rn "'projetos'" backend`).
- Pressupõe as changes 1–3 (contratos em `compartilhado/contratos`, `ErroOperacional`,
  `ExecutorJobs.executar_como_job`, render `202` com `referencia` `imagem:<id>:cena_<n>`,
  `progresso_job.vue`, `stores/projeto_atual.ts`, tela Sistema).

## Goals / Non-Goals

**Goals:** um grafo SDXL que o ComfyUI real aceita; pesos instaláveis pela tela; prompt e
seed que carregam a identidade dos personagens; mídia servida com segurança; ver a imagem.

**Non-Goals:** download retomável (Range no Hugging Face), escolha de sampler/steps pela tela,
tradução do prompt, qualquer workflow de vídeo.

## Decisões

**D1. Catálogo estático em código.** `catalogo_modelos.ts` exporta `CATALOGO` com um item:
`sdxl_base_1_0`, arquivo `sd_xl_base_1.0.safetensors`, URL
`https://huggingface.co/stabilityai/stable-diffusion-xl-base-1.0/resolve/main/sd_xl_base_1.0.safetensors`,
`tamanho_bytes` 6938078334 e `sha256`
`31e35c80fc4829d14f90153f4c74cd59c90b779f6afe05a74cd6120b893f7e5b` (repositório público, sem
login). A tarefa 1.1 confere tamanho e hash com `curl -sI` (cabeçalhos `x-linked-size` e
`x-linked-etag`) antes de gravar. Destino: `<raiz>/ferramentas/comfyui/models/checkpoints`,
com `raiz` e `catalogo` injetáveis para teste. Descartados: Juggernaut/RealVis via Civitai
(exige token), SDXL Turbo (qualidade menor em 1 passo, prompt negativo ignorado).

**D2. Download fora do executor de GPU.** O download não é job do `ExecutorJobs`: ocuparia
a vaga única de GPU por meia hora e `referencia` só aceita `voz|imagem|video|export`. Um
`Map<id, Promise>` em memória garante um download por modelo. Fluxo: checar espaço livre
(`fs.statfs`, exige tamanho + 1 GB) → `baixar` para `<arquivo>.part` → fase `verificando`
(sha256 em stream do arquivo) → `rename`. Reusa `baixar` de `instalar_ferramentas.ts`, com um
4º parâmetro opcional `{ timeout_ms }` (os 30 min fixos não bastam para 7 GB; modelos usam
6 h). Evento SSE `modelo_progresso { id, fase, bytes?, total?, erro?, sugestao? }`, com
`fase` em `baixando|verificando|concluido|erro`, limitado a 1 evento a cada 500 ms na fase
`baixando` (o de ferramentas emite por chunk). O POST responde `202` na hora (o de
ferramentas segura o request até o fim, inviável para 7 GB).

**D3. Checkpoint do projeto.** Migration `010_checkpoint.sql`: `ALTER TABLE projetos ADD
COLUMN checkpoint TEXT` (nulo). Na criação, o servidor grava o primeiro checkpoint
instalado; nulo é resolvido no envio. Validação síncrona na rota de render, antes do `202`:
checkpoint ausente → `ErroOperacional` (422) com `sugestao: "instale em Sistema › Modelos"`;
estilo/LoRA ausente em `models/loras` → `ErroOperacional` com sugestão de copiar o arquivo
para lá. Uma função `resolver_pesos_render(projeto, deps)` concentra as duas regras.

**D4. Personagens presentes (decisão local).** Presente = `falante` igual ao nome, ou nome
como palavra inteira na `descricao` ou no `texto_fala`, após normalizar (NFD sem acentos,
minúsculas) e casar com `(^|[^a-z0-9])nome([^a-z0-9]|$)`. Descartados: lista explícita por
cena (exige migration fora da faixa 010 e edição na tela, change 7) e perguntar ao LLM
(lento, não determinístico).

**D5. Prompt.** Positivo: `<descrição>. <Nome>: <ficha>; <Nome>: <ficha>. cinematic still,
detailed, high quality, consistent character design`, truncado em 1200 caracteres cortando
fichas pelo fim (o `CLIPTextEncode` do ComfyUI divide em blocos de 77 tokens, então não há
corte rígido). Negativo fixo: `blurry, lowres, deformed, bad anatomy, extra limbs, text,
watermark, logo, jpeg artifacts`. O estilo entra só como LoRA (é nome de arquivo).
`prompt_cena.ts` é puro: recebe `{ cena, personagens, estilo, resolucao }`, devolve
`{ positivo, negativo, seed, largura, altura, lora, presentes }`.

**D6. Seed inteiro.** `seed_de_hex(hex) = parseInt(hex.slice(0, 12), 16)` (48 bits, inteiro
seguro, mesma regra do `seed_cena` atual, então cenas sem personagem mantêm o seed de hoje).
Com personagem: seed do principal (`falante`, senão o primeiro presente por `criado_em`), o
que repete o ruído inicial do personagem entre cenas. Cena sem seed: hex de
`sha256(projeto_id + ":cena:" + ordem)` (regra DT-3).

**D7. Resolução SDXL.** `720p` e `1080p` geram latente 1344×768 (bucket 16:9 nativo do SDXL,
~1 MP). 1920×1080 direto duplica personagens e dobra a VRAM; o ajuste final para a
resolução do projeto fica no ffmpeg da change 5.

**D8. Grafo e esquema.** Nós: `10` CheckpointLoaderSimple(`ckpt_name`), `5` EmptyLatentImage,
`6`/`7` CLIPTextEncode, `8` KSampler (steps 25, cfg 6.5, `dpmpp_2m`, `karras`), `12`
VAEDecode(`samples` ← 8, `vae` ← 10.2), `9` SaveImage(`images` ← 12), `11` LoraLoader
(`lora_name`) opcional. Fixture `testes/fixtures/comfyui_nos_core.json` com, por classe,
entradas obrigatórias → tipo e lista de tipos de saída, escrita a partir de
`ferramentas/comfyui/nodes.py`; um validador de teste confere classes, entradas e tipos das
ligações. A tarefa de verificação real compara a fixture com `GET /object_info`.

**D9. Rota de mídia.** Express 5: `*caminho` chega como array de segmentos. Rejeitar (400)
segmento vazio, `.`, `..`, com `\`, `:` ou `\0`; juntar, resolver com `path.resolve` e exigir
prefixo `pasta_projeto + path.sep`; checar extensão (415); `res.sendFile` com `root` na
pasta do projeto e `dotfiles: 'deny'` (o `send` já trata `Range`, `206` e `416`).
Descartado: implementar Range à mão.

**D10. Estado de imagem por cena.** A resposta de estado de render ganha, por cena,
`imagem_atualizada_em: number | null` (`mtimeMs`), mantendo `imagem: boolean`. O frontend
monta `previa_midia` com `caminho = "cena_<n>/imagem.png"` e `?v=<imagem_atualizada_em>`; ao
receber `job_atualizado` concluído com `referencia` `imagem:<id>:cena_<n>`,
`projeto_atual` recarrega o estado.

**D11. Só imagem nesta change.** O render (tudo ou uma cena) enfileira só o job `imagem`.
Se a change 3 encadear vídeo depois da imagem, o encadeamento fica desligado até a change 5,
pois o workflow de vídeo atual é inválido e marcaria a cena como erro.

**D12. Frontend de modelos.** `stores/fila.ts` (única conexão SSE) passa a guardar
`progresso_modelos: Record<id, ModeloProgresso>`; `componentes/secao_modelos.vue` lê o
catálogo por `api.ts` e o progresso pela store.

**Evolução possível (fora do escopo):** LoRA treinada por personagem a partir das primeiras
imagens aprovadas; IP-Adapter/FaceID com a imagem de referência do personagem; tradução da
ficha e da descrição para inglês pelo Ollama na geração do enredo; download retomável.

## Risks / Trade-offs

- [Prompt em pt-BR rende pior no CLIP do SDXL] → aceito nesta change; tradução registrada
  como evolução.
- [GPU ocupada pelo modelo do Ollama] → a verificação real roda `ollama ps` e
  `ollama stop <modelo>` antes; o ComfyUI usa `--lowvram` sozinho quando falta VRAM.
- [Download de 7 GB interrompido] → `.part` apagado na falha; o usuário clica de novo
  (sem retomada).
- [Seed igual entre cenas do mesmo personagem repete composição] → aceito; é o preço da
  consistência sem LoRA de personagem.
- [Hash do catálogo desatualizado se o repositório mudar] → conferido na tarefa 1.1 e no
  teste real.

## Migration Plan

`010` só adiciona coluna nula; rollback é ignorar a coluna. Projetos antigos resolvem o
checkpoint no envio.
