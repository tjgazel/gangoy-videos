# render-comfyui Specification

## Purpose
Geração de imagens (Z-Image Turbo) e vídeos por cena via ComfyUI local, cada cena como job na
fila com status via SSE e arquivos gravados no workspace.

## Requirements

### Requirement: Detecção do ComfyUI
O sistema SHALL detectar, para cada placa da lista do ComfyUI, se a instância responde na porta dela (8188, 8189…) e SHALL reportar por placa o status "presente" ou "ausente"; o ComfyUI conta como presente quando ao menos uma instância responde. A instalação do ComfyUI em `ferramentas/comfyui/` é feita pelo app, pelo botão "Instalar" do painel Ferramentas, conforme a spec `ferramentas-ollama`; o início automático no carregamento é governado pela spec `auto-abrir-comfyui`.

#### Scenario: ComfyUI ausente (F2, teste automatizado)
- **WHEN** o sistema verifica a saúde das instâncias e nenhuma porta responde
- **THEN** o status retornado é "ausente" em todas as placas e no geral

#### Scenario: ComfyUI presente (F2, teste automatizado)
- **WHEN** a lista é `["0","1"]`, a porta 8188 responde e a 8189 não
- **THEN** a placa `0` vem "presente", a `1` vem "ausente" e o geral vem "presente"

### Requirement: Renderização de vídeo por cena
O sistema SHALL enfileirar o vídeo de cada cena somente após o `render_imagem` da mesma cena
concluir, escolhendo o job pelo `modo_video` do projeto: `ken_burns` enfileira `render_video`
(clipe ffmpeg, spec `video-por-cena`) e `movimento` enfileira `render_movimento` (img2vid no
ComfyUI, spec `movimento-ia`). Os dois SHALL gravar o MP4 em
`projetos/<alias>/cena_<ordem>/video.mp4`.

#### Scenario: Renderização de vídeo bem-sucedida (F2, teste automatizado)
- **WHEN** um job `render_video` é executado no modo `ken_burns` com `imagem.png` já presente no workspace
- **THEN** o MP4 é salvo em `projetos/<alias>/cena_<ordem>/video.mp4`

#### Scenario: Vídeo sem imagem anterior (F2, teste automatizado)
- **WHEN** um job `render_video` é executado mas `imagem.png` não existe
- **THEN** o job falha com mensagem em pt-BR indicando que a imagem deve ser gerada primeiro

#### Scenario: Imagem concluída encadeia o vídeo (teste automatizado)
- **WHEN** o render de uma cena (`POST /api/render/:id/cena/:ordem`) é pedido e o job de imagem conclui com sucesso
- **THEN** o job de vídeo da mesma cena é enfileirado com referência `video:<projeto_id>:cena_<ordem>`,
  `render_video` no modo `ken_burns` e `render_movimento` no modo `movimento`

#### Scenario: Nenhum workflow de vídeo do ComfyUI ativo (teste automatizado)
- **WHEN** um job de vídeo é executado no modo `ken_burns`
- **THEN** nenhum prompt é enviado ao ComfyUI

### Requirement: Progresso de renderização por cena
O sistema SHALL reportar o progresso via SSE indicando o status por cena ("pendente", "executando", "concluido", "erro", "interrompido"), a porcentagem (0–100) e a etapa de cada job `render_imagem` e `render_video`. O progresso SHALL vir do polling de `/history` do ComfyUI, estimado pelo tempo decorrido sobre uma duração esperada por tipo de job e limitado a 90 % até o ComfyUI concluir. Ao cancelar, o job SHALL pedir `POST /interrupt` ao ComfyUI.

#### Scenario: Progresso estimado com ComfyUI falso (teste automatizado)
- **WHEN** o ComfyUI falso demora três polls para concluir um `render_imagem`
- **THEN** o job reporta etapas "Na fila do ComfyUI" e "Gerando imagem" com progresso crescente e menor ou igual a 90 antes de concluir com 100

#### Scenario: Cancelar render interrompe o ComfyUI (teste automatizado)
- **WHEN** um `render_imagem` em execução é cancelado
- **THEN** o ComfyUI falso recebe `POST /interrupt` e o job termina `interrompido`

#### Scenario: Progresso visível em tempo real (F2, verificação na tela)
- **WHEN** o usuário clica em "Gerar cena" em cenas do episódio
- **THEN** cada cena mostra o status, a porcentagem e a etapa em tempo real

### Requirement: Prompt composto por cena
O prompt de cada cena SHALL ser montado do `prompt_visual` (em inglês), das fichas em inglês (`descricao_visual_en`) dos personagens e objetos presentes e do cenário da cena, nessa ordem, terminando com o texto de estilo do visual do projeto, com positivo e negativo fixo não vazio que inclui "floating objects", na resolução do projeto (1280x720; 1920x1088 no 1080p). A descrição e o lado em português não entram. Sem `presentes` gravado, um personagem é presente quando é o falante ou o nome aparece como palavra inteira na descrição ou na fala, sem diferenciar maiúsculas nem acentos.

#### Scenario: Ficha visual entra no prompt (teste automatizado)
- **WHEN** a cena cita "Ana" e o projeto tem a personagem Ana com `descricao_visual_en` "red hair, green coat" e `descricao_visual` "cabelo ruivo"
- **THEN** o prompt positivo contém "Ana" e "red hair, green coat", e não contém "cabelo ruivo" nem a
  ficha de personagens ausentes

#### Scenario: Nome como parte de outra palavra (teste automatizado)
- **WHEN** a personagem se chama "Ana" e a cena diz "banana"
- **THEN** Ana não é considerada presente

#### Scenario: Sem fallback para a descrição (teste automatizado)
- **WHEN** a cena tem `prompt_visual` vazio e a descrição "Lia corre na praia"
- **THEN** o positivo não contém "Lia corre na praia"

#### Scenario: Objeto e cenário no prompt (teste automatizado)
- **WHEN** a cena tem `presentes` ["Léo", "Ovo"] e `cenario` "Cabana do Léo", com as três fichas em inglês
- **THEN** o positivo contém as fichas do Léo, do Ovo e da Cabana, nessa ordem, e o negativo contém "floating objects"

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
O grafo de imagem SHALL usar o Z-Image Turbo bf16 só com classes de nó do ComfyUI core (`UNETLoader`, `CLIPLoader`, `VAELoader`, `ModelSamplingAuraFlow`, `CLIPTextEncode`, `ConditioningZeroOut`, `EmptySD3LatentImage`, `KSampler`, `VAEDecode` e `SaveImage`), com 8 passos e cfg 1, na resolução do projeto, com todas as entradas obrigatórias de cada classe preenchidas e cada ligação apontando para um nó existente e uma saída de tipo compatível.

#### Scenario: Grafo confere com o esquema mínimo (teste automatizado)
- **WHEN** o grafo é montado para uma cena de projeto 720p e validado contra o esquema mínimo de nós versionado nos testes
- **THEN** a validação não aponta classe desconhecida, entrada obrigatória faltando nem ligação de tipo incompatível, e o latente vem em 1280x720

#### Scenario: Imagem real gerada pelo ComfyUI (verificação na tela)
- **WHEN** o usuário renderiza 2 cenas de um projeto de teste com o kit `imagem` instalado e o ComfyUI real ativo
- **THEN** as duas imagens aparecem no storyboard e os PNGs existem em `cena_<n>/imagem.png`

### Requirement: Presentes gravados na imagem
Quando a cena tem `presentes` gravado, o prompt da imagem SHALL usar as fichas desses personagens e SHALL NOT procurar nomes no texto. Com `presentes` nulo, SHALL manter a regra do falante mais os nomes citados no texto.

#### Scenario: Personagem sem o nome no texto (teste automatizado)
- **WHEN** a cena diz "a menina corre pelo campo" e tem `presentes: ["Bia"]`
- **THEN** o prompt contém a ficha da Bia

### Requirement: Variação nas partes de uma fala dividida
Cada cena SHALL ter `variacao` (0 por padrão). As partes de uma fala dividida SHALL receber 0, 1, 2… O seed SHALL ser `(seed_base + variacao × 7919) mod 2^48`, e o prompt SHALL ganhar o enquadramento da lista fixa do design (D4), conforme a `variacao`. Com `variacao` 0, o resultado SHALL ser igual ao de hoje.

#### Scenario: Partes com imagens diferentes (teste automatizado)
- **WHEN** duas cenas com o mesmo prompt e o mesmo personagem têm `variacao` 0 e 1
- **THEN** os seeds são diferentes, o prompt da segunda contém "close-up shot" e o da primeira não muda

### Requirement: Renderização de imagem por cena com o kit Imagem
O sistema SHALL enviar um job `render_imagem` à fila para cada cena, passando o prompt
positivo e negativo montados para a cena, o seed inteiro e a resolução do projeto. Antes de
enviar, SHALL conferir que o kit `imagem` (Z-Image Turbo) está instalado no ComfyUI local. O
job SHALL gravar o PNG em `projetos/<alias>/cena_<ordem>/imagem.png`.

#### Scenario: Renderização de imagem bem-sucedida (F2, teste automatizado)
- **WHEN** um job `render_imagem` é executado com parâmetros válidos e o ComfyUI responde
- **THEN** o PNG é salvo em `projetos/<alias>/cena_<ordem>/imagem.png`

#### Scenario: ComfyUI indisponível (F2, teste automatizado)
- **WHEN** um job `render_imagem` é executado e o ComfyUI não responde
- **THEN** o job falha com mensagem em pt-BR e o status na fila é "erro"

#### Scenario: Kit de imagem não instalado (teste automatizado)
- **WHEN** o render de uma cena é pedido e falta algum arquivo do kit `imagem`
- **THEN** a resposta é 422 com mensagem em pt-BR citando o kit "Imagem" e `sugestao` de
  instalá-lo pela tela Modelos, e nenhum prompt é enviado ao ComfyUI

### Requirement: Estilo do visual no prompt
O prompt positivo da imagem SHALL terminar com o texto de estilo do visual do projeto (por exemplo, o de `desenho_2d` pede traço de desenho animado 2D e cores vivas). Projeto `personalizado` ou sem visual SHALL não ganhar texto de estilo. O texto de estilo SHALL entrar na assinatura da imagem pelo próprio prompt positivo.

#### Scenario: Estilo do visual (teste automatizado)
- **WHEN** o projeto usa o visual `desenho_2d` e a cena tem o `prompt_visual` "girl on the beach"
- **THEN** o prompt positivo contém "girl on the beach" e termina com o texto de estilo de `desenho_2d`

#### Scenario: Troca de visual invalida a imagem (teste automatizado)
- **WHEN** o visual do projeto muda de `desenho_2d` para `realista`
- **THEN** a assinatura da imagem das cenas muda e elas aparecem como desatualizadas
