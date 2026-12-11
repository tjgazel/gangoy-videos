# Design: referencias-visuais

## Contexto
A imagem da cena sai de `backend/midia/prompt_cena.ts` (positivo = `prompt_visual` + fichas em inglês dos presentes + cenário + estilo do visual; seed do personagem principal) e do grafo text2img do Z-Image Turbo em `backend/comfyui/workflow_comfyui.ts`, pelo job `render_imagem` (grupo do ComfyUI, uma instância por placa). O fundo da capa (`backend/pacote/job_capa.ts`) usa o mesmo grafo. As fichas ficam na tabela `personagens` (`tipo` = `personagem` | `objeto` | `cenario`, `descricao_visual_en`, `seed`); a cena guarda `presentes` e `cenario`. A assinatura da imagem é `hash(positivo, negativo, seed)` (`assinatura_cena.ts`). O vídeo IA parte da imagem da cena (`enviar_imagem` + `LoadImage`), então herda o que a imagem tiver.

Conferido no ComfyUI instalado (0.47.0), no Hugging Face e no código em 2026-12-11:
- O Z-Image Turbo não recebe imagem de referência. O core tem `TextEncodeZImageOmni` (experimental), mas a Comfy-Org só publica o Z-Image base e o Turbo: o Z-Image-Edit não tem pesos publicados.
- Os templates oficiais `image_flux2_klein_text_to_image` e `image_flux2_klein_image_edit_4b_distilled` (em `ferramentas/python/Lib/site-packages/comfyui_workflow_templates_json/`) usam só nós do core e o mesmo `qwen_3_4b.safetensors` do kit `imagem` (mesmo sha256), com `CLIPLoader` no tipo `flux2`.
- `black-forest-labs/FLUX.2-klein-4b-fp8`: `flux-2-klein-4b-fp8.safetensors`, 4.070.624.520 bytes, sha256 `97ed34fe…ccb6`, Apache-2.0, sem gate. `Comfy-Org/Flux-2-Klein-4B`: `split_files/vae/flux2-vae.safetensors`, 336.211.292 bytes, sha256 `868fe7b3…e8f3`, Apache-2.0.
- O klein 4B fp8 já foi medido nesta máquina (`openspec/changes/archive/2026-12-10-kits-e-motores/testes-vram.md`, caso 2): 1280x720, 4 passos, 3 s na GPU 0 e 6 s na GPU 1, pico de 12 a 13 GB, sem imagens de referência.
- Onde o Z-Image aparece hoje: `backend/comfyui/workflow_comfyui.ts` (grafo), `backend/modelos/catalogo_modelos.ts` (itens `z_image_turbo_bf16` e `z_image_ae`, nome e descrição do `qwen_3_4b`), `backend/modelos/kits.ts` (kit `imagem`), comentários em `backend/modelos/visuais.ts` e em `backend/midia/` (`assinatura_cena.ts`, `enfileirar_midia.ts`, `prompt_cena.ts`, `rotas_render.ts`), texto de tela em `frontend/src/componentes/serie/nova/passo_tecnica.tsx`, comentário em `avancado_configuracoes.tsx`, `testes/apoio/kit_imagem_fake.ts` e 15 arquivos de teste (`testes/backend/{comfyui,midia,modelos,projetos,roteiro}` e `testes/ui/serie`). Nada em `compartilhado/` nem em `banco/`. Não há escolha de motor no código: o grafo é um só.
- No disco desta máquina: `models/diffusion_models/z_image_turbo_bf16.safetensors` (12.309.866.400 bytes) e `models/vae/ae.safetensors` (335.304.388 bytes), 12,6 GB no total; `qwen_3_4b.safetensors` (8,0 GB) fica.
- `POST /api/kits/:id/remover` (`backend/modelos/rotas_kits.ts`) só apaga arquivos do catálogo que nenhum outro kit usa: depois que o Z-Image sair do catálogo, essa rota não o alcança; e removê-lo antes, pelo kit `imagem` de hoje, apagaria também o `qwen_3_4b`.
- Não existe rota para apagar uma ficha (só a função `excluir_personagem`); os arquivos da ficha somem com a pasta do projeto ao apagar a série.

## Goals / Non-Goals
**Goals:** um motor de imagem só; uma referência aprovada por ficha; cena gerada com as referências; nenhum código nem arquivo do Z-Image sobrando; nada refeito sozinho.
**Non-Goals:** comparar a qualidade com o Z-Image; garantir semelhança por checagem automática; consistência entre séries; mexer no plano de mídia por tipo de cena (fica com a `tipos-de-cena`).

## Decisões

### D1. Motor único: FLUX.2 klein 4B fp8
Toda imagem do app sai do klein 4B destilado (4 passos, cfg 1): candidatas de referência, cenas com ou sem referência e o fundo da capa. Com referências, elas entram como `ReferenceLatent`; sem, o mesmo grafo roda só com o texto. Não há campo nem escolha de motor.
Descartado: FLUX.2 klein 9B (licença FLUX Non-Commercial; canal monetizado é uso comercial); Z-Image-Edit e Z-Image Omni (sem pesos publicados); manter o Z-Image para as cenas sem referência (dois motores no mesmo episódio destoam, e o usuário pediu motor único); Qwen-Image-Edit 2511 (20,5 GB e codificador próprio, apertado em 16 GB); FLUX.3 klein (licença não comercial e repositório com gate); IP-Adapter (pediria nó customizado e CLIP de visão); LoRA por personagem (treino longo por ficha); só seed e texto (é o que existe e não segura o rosto).

### D2. Kit `imagem` com o klein; sem kit novo
O kit `imagem` (o que todo visual exige e que `garantir_kit_imagem` confere com 422) passa a listar `flux2_klein_4b_fp8` (tipo `diffusion_model`), `qwen_3_4b` (já no catálogo) e `flux2_vae` (tipo `vae`). Os itens `z_image_turbo_bf16` e `z_image_ae` saem do catálogo; o `qwen_3_4b` ganha nome e descrição sem citar o Z-Image (a URL do arquivo continua a do repositório de origem, com o mesmo sha256). Quem já tem o kit vê `parcial` e "Completar" (cerca de 4,4 GB). Continuam 4 kits.
Descartado: kit opcional `referencia_visual` (a geração de imagem inteira depende do klein, então o kit não pode ser opcional); trocar o id do kit (mexeria em `visuais.ts`, nas rotas e nas telas sem ganho).

### D3. Candidatas pelo mesmo grafo, 4 por rodada
A referência é gerada pelo klein sem referências (mesmo `montar_workflow_imagem`), 4 candidatas por rodada. Prompt (função pura em `backend/personagens/prompt_referencia.ts`): texto fixo do tipo + `descricao_visual_en` + estilo do visual, negativo padrão. Tamanhos: personagem 832x1216, objeto 1024x1024, cenário 1280x720 (múltiplos de 16). Seed: `(seed_de_hex(ficha.seed) + ((rodada − 1) × 4 + indice) × 7919) mod 2^48`. A assinatura da candidata é `hash(positivo, largura, altura)`.
Descartado: folha com vários ângulos numa imagem só (o modelo de cena copia a folha inteira).

### D4. Dados e arquivos
Colunas novas em `personagens`: `referencia_rodada`, `referencia_indice`, `referencia_assinatura` (a da candidata aprovada) e `referencia_aprovada_em`. Tabela `candidatas_referencia` (`personagem_id`, `indice`, `assinatura`, `seed`, `criada_em`), só com a rodada atual. Arquivos em `projetos/<alias>/fichas/<ficha_id>/candidata_<n>.png` e `referencia.png` (cópia da aprovada, gravada com `gravar_atomico`); `pasta_ficha` entra em `backend/nucleo/caminhos.ts`. A rota de mídia já serve qualquer PNG da pasta do projeto. Migração só com `ALTER TABLE ... ADD COLUMN` e `CREATE TABLE` (sem `-- gangoy:sem-fk`), numerada depois da última no momento do apply (hoje seria a `008_`).
O campo `referencia` da ficha sai só do banco (colunas, candidatas, jobs ativos e visual do projeto), sem ler o disco; a URL leva `?v=` com a data da aprovação ou da candidata.
Descartado: guardar as candidatas num JSON da ficha (quatro jobs em duas placas gravando o mesmo campo).

### D5. Job `render_referencia`
Job novo em `backend/midia/job_render_referencia.ts`, no grupo do ComfyUI, referência `ref_visual:<ficha_id>:<indice>`. O miolo "enviar grafo, esperar, baixar o PNG" sai de `job_render_imagem.ts` para uma função exportada, usada pelos dois jobs. Ao concluir, grava o arquivo e a linha da candidata. Pedir uma rodada apaga as candidatas anteriores (linhas e arquivos), soma 1 em `referencia_rodada` e enfileira os 4 jobs com prioridade interativa.

### D6. Aprovação manual
Aprovar copia a candidata para `referencia.png` e grava índice, assinatura e data. Não há aprovação automática nem escolha pelo modelo de visão nesta change. Referência "desatualizada" = `referencia_assinatura` diferente da assinatura do prompt de candidata de hoje; ela continua valendo até o usuário trocar ou remover.

### D7. Referências da cena
Função pura em `backend/midia/referencias_cena.ts`: das fichas presentes e do cenário da cena, ficam as que têm referência aprovada, na ordem falante → outros personagens (por criação) → cenário → objetos, até `MAX_REFERENCIAS = 4`. `prompt_da_cena` passa a devolver também `referencias` (ficha, nome, tipo, assinatura, data) e `sem_referencia`. Com ao menos uma referência, o positivo ganha na frente a legenda em inglês ("Reference images: image 1 is the character Ana; image 2 is the location Cabana. Keep their appearance exactly as in the references."), fora do corte de `LIMITE_POSITIVO`; as fichas em texto continuam no prompt. Sem referência, o positivo é o de hoje.
Descartado: tirar do texto a ficha de quem tem referência (o texto ajuda quando a referência fica fora do limite e mantém o prompt do vídeo coerente).

### D8. Grafo único
`montar_workflow_imagem` (`backend/comfyui/workflow_comfyui.ts`) troca o grafo do Z-Image pelo do klein, espelhando os templates oficiais, e ganha `referencias` (lista de nomes de arquivo enviados, de 0 a 4): `UNETLoader` (klein) · `CLIPLoader` (`qwen_3_4b`, tipo `flux2`) · `VAELoader` (`flux2-vae`) · `CLIPTextEncode` e `ConditioningZeroOut` (negativo) · por referência `LoadImage` → `ImageScaleToTotalPixels` (1 megapixel) → `VAEEncode` → `ReferenceLatent` em cadeia no positivo e no negativo · `EmptyFlux2LatentImage` no tamanho pedido · `Flux2Scheduler` (4 passos) · `KSamplerSelect` (euler) · `RandomNoise` (seed) · `CFGGuider` (cfg 1) · `SamplerCustomAdvanced` → `VAEDecode` → `SaveImage`. As referências sobem por `enviar_imagem` com o nome `<alias>_ficha_<id>.png`. A fixture `testes/fixtures/comfyui_nos_core.json` ganha esses nós, copiados do `/object_info` real, e perde os que só o grafo antigo usava (`ModelSamplingAuraFlow`, `EmptySD3LatentImage`, `KSampler`), se nenhum outro grafo os usar.
Descartado: arquivo de grafo separado para as cenas com referência (seriam dois grafos do mesmo motor).

### D9. Assinatura e estado
`assinatura_imagem` passa a incluir a constante do motor (`flux2_klein_4b`) e a lista `[assinatura, aprovada_em]` das referências usadas (vazia sem referência); o job recebe essa lista nos parâmetros e grava a mesma assinatura. Consequências: toda imagem de cena gerada pelo Z-Image fica desatualizada depois da atualização (o motor mudou, e a consistência entre cenas pede refazer), e aprovar, trocar ou remover uma referência desatualiza só as cenas afetadas. A assinatura da capa não muda: capas prontas continuam em dia e só a próxima geração do fundo usa o klein. O estado de render da cena ganha `referencias` e `sem_referencia`, calculados do estado atual; nenhuma coluna nova em `cenas`.

### D10. Telas
Área "Referência visual" em componente próprio dentro de `frontend/src/componentes/serie/personagem/`; a etapa Personagens ganha "Gerar as que faltam". No card da cena, as miniaturas ficam num componente novo em `frontend/src/componentes/episodio/`. Sem aviso de kit de referências: sem o kit `imagem` a geração já é recusada com 422, como hoje. Sem pasta nova: não há delta de `estrutura-codigo`.

### D11. Contato com a tipos-de-cena
Esta change não altera `plano_midia_cena.ts`: muda o que `prompt_da_cena`, `enfileirar_imagem_cena`, `job_render_imagem` e `assinatura_imagem` fazem por dentro, e acrescenta campos ao estado de render. Os deltas daqui são ADDED onde a `tipos-de-cena` modifica o mesmo requisito (`edicao-cena` "Assinatura e estado desatualizado", `instancias-comfyui` "Grupo de jobs do ComfyUI", `tela-episodio` "Card de cena simples"). Há uma sobreposição inevitável: esta change modifica `visual-projeto` "Visuais do projeto" (troca do motor), que a `tipos-de-cena` também modifica ainda citando o Z-Image Turbo. O vídeo IA não muda.

## Riscos
- [Perda de qualidade em relação ao Z-Image bf16 (o klein 4B fp8 é menor e destilado em 4 passos)] → aceita pelo usuário em troca de motor único e consistência entre cenas; sem comparação nesta change.
- [Semelhança fraca ou composição copiada da referência do cenário] → tarefa de calibração com o ComfyUI real (legenda, megapixel das referências, limite de 4) antes da verificação na tela.
- [VRAM com 4 referências ou em 1080p acima do medido (12 a 13 GB sem referência, 720p)] → medir na calibração por placa; se passar de 16 GB, baixar o megapixel das referências ou o limite.
- [Séries em produção aparecem com todas as imagens desatualizadas] → esperado (D9); nada é refeito sozinho e a tela já tem "Gerar o pendente".
- [Aprovar uma referência desatualiza muitas cenas de uma vez] → é o comportamento pedido.

## Migration Plan
Migração de banco aditiva. Na atualização, o kit `imagem` aparece `parcial`: até o usuário clicar em "Completar" (cerca de 4,4 GB), a geração de imagem responde 422 citando o kit. Depois de completar, a sessão que implementa apaga do disco os dois arquivos do Z-Image (12,6 GB), uma vez, na tarefa 6.1. Séries existentes ficam sem referência e com as imagens desatualizadas. Rollback: voltar ao commit anterior e reinstalar o kit `imagem` antigo (o Z-Image seria baixado de novo).

## Decididas pelo usuário em 2026-12-11
1. **Motor.** FLUX.2 klein 4B fp8 para toda imagem, sem comparação de qualidade antes (D1). O klein 9B foi descartado pela licença FLUX Non-Commercial; o Z-Image-Edit não tem pesos publicados.
2. **Z-Image fora do app.** Código, specs e arquivos do disco (D2); o `qwen_3_4b` continua.
3. **O que é aprovar.** 4 candidatas por rodada, o usuário escolhe uma, e "Gerar outras" refaz a rodada.
4. **Imagens por ficha.** Uma (corpo inteiro para personagem).
5. **Quais fichas entram agora.** Personagens, cenários e objetos.
6. **Cenas já geradas quando a referência muda.** Ficam desatualizadas; nada é refeito sozinho.
7. **Imagem própria como referência (upload).** Fora desta change.
8. **Gerar episódio sem referência aprovada.** Não bloqueia; o card da cena só avisa.
9. **Arquivos do Z-Image.** Apagados direto na implementação (tarefa 6.1, comando no disco, uma vez), depois de baixar o klein e o `flux2-vae` pela tela Modelos; sem mecanismo de arquivos aposentados nem tela, e o nome do Z-Image não fica em lugar nenhum do código.
10. **Impacto na tipos-de-cena.** Ela é ajustada com `/opsx:update` depois de arquivar esta, com estes pontos: a migração dela passa a ser a seguinte à desta; as tarefas [ref-visuais] 3.3, 3.4 e 6.1 devem manter `referencias` e a lista de assinaturas no job de imagem; cena `grafico` não tem imagem, logo não consulta referência; o delta dela de `instancias-comfyui` pode citar também `render_referencia`; e o delta dela de `visual-projeto` "Visuais do projeto" deve trocar "Z-Image Turbo" por "FLUX.2 klein 4B".

## Open Questions
Nenhuma em aberto. As medidas da calibração (tarefa 6.2) estão abaixo.

### Calibração com o ComfyUI real (tarefa 6.2)
Mesma cena (prompt e seed iguais), 4 passos, referências de 1 MP, `MAX_REFERENCIAS = 4`; tempo de parede da geração (envio até o `/history` concluído) e pico de VRAM da placa inteira (`nvidia-smi`, 200 ms), com aquecimento descartado por placa (0 e 4 referências em 720p). Placa 0 = RTX 5070 Ti (porta 8188, 1,3 GB já usados por outros processos); placa 1 = RTX 5060 Ti (porta 8189).

| Placa | Resolução | Referências | Tempo | Pico de VRAM (de ~16 GB) |
|---|---|---|---|---|
| 0 | 720p (1280x720) | 0 | 2,6 s | 13,4 GB |
| 0 | 720p (1280x720) | 4 | 17,4 s | 15,3 GB |
| 0 | 1080p (1920x1088) | 0 | 4,1 s | 14,0 GB |
| 0 | 1080p (1920x1088) | 4 | 19,5 s | 15,3 GB |
| 1 | 720p (1280x720) | 0 | 5,6 s | 12,3 GB |
| 1 | 720p (1280x720) | 4 | 22,0 s | 15,4 GB |
| 1 | 1080p (1920x1088) | 0 | 9,2 s | 13,0 GB |
| 1 | 1080p (1920x1088) | 4 | 29,2 s | 14,9 GB |

Conclusão: as 8 combinações concluíram sem erro de memória (pico máximo de 15,4 GB, folga estreita com 4 referências, quando o ComfyUI descarrega pesos para caber); com 4 referências o tempo sobe para 17 a 29 s, aceitável com o `ESPERADO_IMAGEM_MS` de 30 s. A cena de 4 referências manteve as aparências (conferida a 720p na placa 0); legenda, megapixel das referências e `MAX_REFERENCIAS` ficam como estão. Imagens em `scratchpad/calib/imagens/`.
