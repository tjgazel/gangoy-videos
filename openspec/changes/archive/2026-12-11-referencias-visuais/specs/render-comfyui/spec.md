## MODIFIED Requirements

### Requirement: Workflow de imagem válido para o ComfyUI core
O grafo de imagem SHALL ser um só para toda imagem do app, com o FLUX.2 klein 4B fp8 e só classes de nó do ComfyUI core (`UNETLoader`, `CLIPLoader` com o tipo `flux2`, `VAELoader`, `CLIPTextEncode`, `ConditioningZeroOut`, `EmptyFlux2LatentImage`, `Flux2Scheduler`, `KSamplerSelect`, `RandomNoise`, `CFGGuider`, `SamplerCustomAdvanced`, `VAEDecode` e `SaveImage`; com referências, também `LoadImage`, `ImageScaleToTotalPixels`, `VAEEncode` e `ReferenceLatent`), com 4 passos e cfg 1, no tamanho pedido, com todas as entradas obrigatórias de cada classe preenchidas e cada ligação apontando para um nó existente e uma saída de tipo compatível. O grafo SHALL aceitar de 0 a 4 imagens de referência, cada uma reduzida a 1 megapixel e ligada em cadeia ao positivo e ao negativo zerado. O grafo SHALL NOT usar nenhum arquivo do Z-Image.

#### Scenario: Grafo confere com o esquema mínimo (teste automatizado)
- **WHEN** o grafo é montado sem referência, com 1 e com 4 referências para uma cena de projeto 720p e validado contra o esquema mínimo de nós versionado nos testes
- **THEN** a validação não aponta classe desconhecida, entrada obrigatória faltando nem ligação de tipo incompatível, o `UNETLoader` aponta para o arquivo do FLUX.2 klein do catálogo, há um `LoadImage` por referência (nenhum sem referência) e o latente vem em 1280x720

#### Scenario: Imagem real gerada pelo ComfyUI (verificação na tela)
- **WHEN** o usuário renderiza 2 cenas de um projeto de teste com o kit `imagem` instalado e o ComfyUI real ativo
- **THEN** as duas imagens aparecem no storyboard e os PNGs existem em `cena_<n>/imagem.png`

### Requirement: Renderização de imagem por cena com o kit Imagem
O sistema SHALL enviar um job `render_imagem` à fila para cada cena, passando o prompt
positivo e negativo montados para a cena, o seed inteiro, a resolução do projeto e as referências que a cena consulta. Antes de
enviar, SHALL conferir que o kit `imagem` (FLUX.2 klein 4B) está instalado no ComfyUI local. O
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

## ADDED Requirements

### Requirement: Imagem da cena com referências
Quando a cena tem ao menos uma referência a consultar (spec `referencias-visuais`), o job `render_imagem` SHALL enviar as imagens de referência ao ComfyUI e gerar a cena com elas, na resolução do projeto e com o mesmo seed da regra atual, gravando o PNG no mesmo `cena_<ordem>/imagem.png`. Cena sem referência a consultar SHALL ser gerada pelo mesmo grafo, só com o texto e sem envio de imagem.

#### Scenario: Cena com referência envia as imagens (teste automatizado)
- **WHEN** o job de imagem roda para uma cena em que a "Ana" tem referência aprovada, com o ComfyUI falso
- **THEN** o ComfyUI falso recebe o upload de `referencia.png` da Ana e um grafo com um `LoadImage`, e o PNG é salvo em `cena_<ordem>/imagem.png`

#### Scenario: Cena sem referência (teste automatizado)
- **WHEN** o job de imagem roda para uma cena sem nenhuma referência aprovada
- **THEN** o grafo enviado é o do FLUX.2 klein sem `LoadImage`, e nenhuma imagem é enviada

#### Scenario: Referência apagada do disco (teste automatizado)
- **WHEN** o job de imagem roda e o arquivo de uma referência usada não existe mais
- **THEN** o job falha com mensagem em pt-BR citando a ficha e a sugestão de aprovar a referência de novo

#### Scenario: Imagem real com referência (verificação na tela)
- **WHEN** o usuário gera, com o ComfyUI real, uma cena com um personagem e um cenário de referência aprovada
- **THEN** a imagem aparece no card da cena com o personagem e o lugar das referências

### Requirement: Legenda das referências no prompt
Com referências, o prompt positivo SHALL começar por uma frase em inglês que diz, na ordem das imagens enviadas, o que é cada uma (personagem, objeto ou lugar) e o nome da ficha, seguida do prompt montado pela regra atual (com as fichas em inglês e o texto de estilo). O limite de tamanho do positivo SHALL continuar valendo, sem cortar a legenda. Sem referência, o positivo SHALL ser o da regra atual, sem legenda.

#### Scenario: Legenda na ordem das imagens (teste automatizado)
- **WHEN** a cena consulta as referências da personagem "Ana" e do cenário "Cabana", nessa ordem
- **THEN** o positivo começa citando a imagem 1 como a personagem Ana e a imagem 2 como o lugar Cabana, e depois traz o `prompt_visual` e as fichas

#### Scenario: Sem referência, sem legenda (teste automatizado)
- **WHEN** a cena não tem nenhuma referência a consultar
- **THEN** o positivo é igual ao montado antes desta change
