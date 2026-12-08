# Spec Delta

## MODIFIED Requirements

### Requirement: Renderização de imagem por cena
O sistema SHALL enviar um job `render_imagem` à fila para cada cena, passando o prompt
positivo e negativo montados para a cena, o seed inteiro, o estilo (LoRA), a resolução e o
checkpoint do projeto. Antes de enviar, SHALL conferir que o checkpoint (e o LoRA, quando
houver) está instalado no ComfyUI local. O job SHALL gravar o PNG em
`projetos/<alias>/cena_<ordem>/imagem.png`.

#### Scenario: Renderização de imagem bem-sucedida (F2, teste automatizado)
- **WHEN** um job `render_imagem` é executado com parâmetros válidos e o ComfyUI responde
- **THEN** o PNG é salvo em `projetos/<alias>/cena_<ordem>/imagem.png`

#### Scenario: ComfyUI indisponível (F2, teste automatizado)
- **WHEN** um job `render_imagem` é executado e o ComfyUI não responde
- **THEN** o job falha com mensagem em pt-BR e o status na fila é "erro"

#### Scenario: Checkpoint não instalado (teste automatizado)
- **WHEN** o render de uma cena é pedido e o checkpoint do projeto não está na pasta de
  checkpoints do ComfyUI
- **THEN** a resposta é um erro com mensagem em pt-BR e `sugestao` "instale em Sistema ›
  Modelos", e nenhum prompt é enviado ao ComfyUI

#### Scenario: Workflow usa o checkpoint do projeto (teste automatizado)
- **WHEN** o projeto tem `checkpoint` `sd_xl_base_1.0.safetensors`
- **THEN** o grafo enviado ao ComfyUI fake tem esse valor em `ckpt_name`

## ADDED Requirements

### Requirement: Prompt composto por cena
O prompt de cada cena SHALL ser montado a partir da descrição da cena, das fichas visuais
dos personagens presentes, do estilo do projeto e da resolução, e SHALL ter prompt positivo,
prompt negativo fixo não vazio e largura e altura compatíveis com SDXL. Um personagem SHALL
ser presente quando for o `falante` da cena ou quando o nome aparecer como palavra inteira
na descrição ou na fala, sem diferenciar maiúsculas nem acentos.

#### Scenario: Ficha visual entra no prompt (teste automatizado)
- **WHEN** a cena cita "Ana" e o projeto tem a personagem Ana com ficha "cabelo ruivo, casaco verde"
- **THEN** o prompt positivo contém "Ana" e "cabelo ruivo, casaco verde", e não contém a
  ficha de personagens ausentes

#### Scenario: Nome como parte de outra palavra (teste automatizado)
- **WHEN** a personagem se chama "Ana" e a cena diz "banana"
- **THEN** Ana não é considerada presente

### Requirement: Seed inteiro determinístico por cena
O seed enviado ao ComfyUI SHALL ser inteiro entre 0 e 2^48−1 e determinístico. Com
personagem presente, SHALL vir do seed do personagem principal (o `falante`, ou o primeiro
presente pela ordem de criação); sem personagem, do seed da cena.

#### Scenario: Seed estável e do personagem (teste automatizado)
- **WHEN** o montador é chamado duas vezes com a mesma cena em que Ana fala
- **THEN** os dois seeds são iguais, são inteiros seguros e iguais à conversão do seed de Ana

#### Scenario: Cena sem personagem (teste automatizado)
- **WHEN** nenhum personagem está presente na cena
- **THEN** o seed é a conversão do seed da cena

### Requirement: Workflow de imagem válido para o ComfyUI core
O grafo de imagem SHALL usar só classes de nó do ComfyUI core (`CheckpointLoaderSimple`,
`EmptyLatentImage`, `CLIPTextEncode`, `KSampler`, `VAEDecode`, `SaveImage` e, com estilo,
`LoraLoader`), com todas as entradas obrigatórias de cada classe preenchidas e cada ligação
apontando para um nó existente e uma saída de tipo compatível.

#### Scenario: Grafo confere com o esquema mínimo (teste automatizado)
- **WHEN** o grafo é montado com e sem LoRA e validado contra o esquema mínimo de nós
  versionado nos testes
- **THEN** a validação não aponta classe desconhecida, entrada obrigatória faltando nem
  ligação de tipo incompatível (por exemplo, `SaveImage` recebendo `LATENT`)

#### Scenario: Imagem real gerada pelo ComfyUI (verificação na tela)
- **WHEN** o usuário renderiza 2 cenas de um projeto de teste com o ComfyUI real em
  `localhost:8188` e o checkpoint SDXL instalado
- **THEN** as duas imagens aparecem no storyboard e os PNGs existem em `cena_<n>/imagem.png`
