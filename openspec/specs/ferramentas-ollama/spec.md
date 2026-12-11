# ferramentas-ollama Specification

## Purpose
Painel de ferramentas (ffmpeg, Ollama, Python embutido) com ações idempotentes e serviço Ollama com keep_alive por request.

## Requirements

### Requirement: Painel de ferramentas idempotente
O painel Ferramentas SHALL listar ffmpeg, Ollama, Python embutido e ComfyUI, cada um com chip de status. O ffmpeg, o Python embutido e o ComfyUI SHALL ter botão "Instalar" que baixa e instala a ferramenta em `ferramentas/` (D-4/D-8), de forma idempotente. O Ollama SHALL ter apenas botão "Verificar" e nunca ser instalado pelo app (D-6). Uma falha de instalação ou de rede SHALL exibir mensagem em pt-BR. A instalação do ComfyUI SHALL deixar o repo importável pelo Python embutido: o caminho do repo em `ferramentas/comfyui/` entra no `pythonXX._pth` do Python embutido, para que o `main.py` encontre o pacote `comfy` (o build embeddable resolve o `sys.path` só pelo `_pth`, relativo à pasta do Python, e bloqueia `PYTHONPATH`). O chip do ComfyUI SHALL refletir o status de **instalação** (repo presente em `ferramentas/comfyui/` + dependências ok), e não o de execução; o estado de execução ("ativo em 127.0.0.1:8188" ou "pronto para iniciar no boot") SHALL ser reportado à parte no card da ferramenta.

#### Scenario: Kokoro fora do painel (teste automatizado)
- **WHEN** o painel Ferramentas é renderizado
- **THEN** não há item Kokoro-TTS, e o backend recusa `instalar` para `kokoro` com 400

#### Scenario: Status e ações por ferramenta (C-5, teste automatizado e verificação na tela)
- **WHEN** o usuário abre a tela Ferramentas e aciona verificar/instalar mais de uma vez
- **THEN** cada item mostra seu status, a ação é idempotente, ffmpeg/Python/ComfyUI instalam de verdade em `ferramentas/` e o Ollama só é verificado; uma falha mostra mensagem em pt-BR

#### Scenario: Instalar ffmpeg e Python embutido (teste automatizado)
- **WHEN** o usuário aciona "Instalar" no ffmpeg ou no Python embutido com a ferramenta ausente em `ferramentas/`
- **THEN** o app baixa e extrai (ffmpeg em `ferramentas/ffmpeg/bin/ffmpeg.exe`; Python em `ferramentas/python/python.exe` com pip habilitado) e o chip fica `ok`; repetir a ação com a ferramenta presente é um no-op que devolve `ok`

#### Scenario: Instalar o ComfyUI (teste automatizado)
- **WHEN** o usuário aciona "Instalar" no ComfyUI ausente
- **THEN** o app baixa o repo para `ferramentas/comfyui/`, instala as dependências no Python embutido E garante que o caminho do repo está no `pythonXX._pth` do Python embutido; a verificação de presença passa a responder; a ação é idempotente se o repo já está presente (sem duplicar a entrada no `_pth`)

#### Scenario: Repo importável no Python embutido (teste automatizado)
- **WHEN** a instalação do ComfyUI conclui e o Python embutido roda `main.py` a partir de `ferramentas/comfyui/`
- **THEN** o `import comfy` resolve (o repo está no `sys.path` via `_pth`), sem depender de `PYTHONPATH` nem do cwd

#### Scenario: Instalação sem Python embutido (teste automatizado)
- **WHEN** o usuário aciona "Instalar" no ComfyUI e o Python embutido ainda não foi instalado
- **THEN** a garantia do `_pth` é omitida sem falhar a instalação; o passo de pip já devolve a mensagem em pt-BR sobre instalar o Python antes

#### Scenario: ComfyUI instalado mas não ativo (teste automatizado)
- **WHEN** o repo está presente com as dependências ok e `127.0.0.1:8188` não responde
- **THEN** o chip do ComfyUI fica `ok` (instalação íntegra) com o estado de execução "pronto para iniciar no boot", e o botão "Instalar" permanece um no-op

#### Scenario: ComfyUI ausente só quando repo ou dependências faltam (teste automatizado)
- **WHEN** o repo em `ferramentas/comfyui/` não existe ou as dependências não passam no probe
- **THEN** o chip fica `ausente` com o botão "Instalar" como caminho, independentemente de responder ou não em :8188

#### Scenario: Ollama só verifica, nunca instala (C-5, teste automatizado e verificação na tela)
- **WHEN** o painel é renderizado ou o backend recebe `instalar` para o Ollama
- **THEN** o Ollama mostra apenas "Verificar" (sem "Instalar") e a ação `instalar` devolve o estado de verificação com a mensagem D-6, sem baixar nada

#### Scenario: Falha de download em pt-BR (teste automatizado)
- **WHEN** a instalação de uma ferramenta falha no download ou na extração (URL indisponível, rede fora)
- **THEN** o chip fica `falha` e a mensagem explica o problema em pt-BR, sem quebrar o app

### Requirement: Progresso da instalação ao vivo
Durante a execução de "Instalar" em ffmpeg, Python embutido ou ComfyUI, o painel Ferramentas SHALL exibir o progresso no card da ferramenta: barra determinística com percentual e contador de MB na fase de download, e barra indeterminística com o rótulo da fase nas fases de extração e de pip. O progresso SHALL chegar pela stream SSE (evento `ferramenta_progresso`) e o POST de instalar continua respondendo apenas no fim.

#### Scenario: Download com percentual reportado (teste automatizado)
- **WHEN** `instalar_ffmpeg` roda com um `baixar` que reporta 50 de 100 bytes e um callback de progresso
- **THEN** o callback recebe a fase `baixando` com `bytes=50` e `total=100`

#### Scenario: Download indeterminístico sem total (teste automatizado)
- **WHEN** `baixar` reporta bytes sem `Content-Length` (chunked)
- **THEN** o callback recebe `baixando` sem `total`, e a barra da tela fica indeterminística (só contador de MB)

#### Scenario: Fases de extração e pip indeterminísticas (teste automatizado)
- **WHEN** o zip termina de baixar e a extração começa, e depois o pip roda (ComfyUI)
- **THEN** o callback recebe as fases `extraindo` e `pip` sem percentual

#### Scenario: Evento de progresso no SSE (teste automatizado)
- **WHEN** `instalar_ferramenta` roda com um emissor de eventos e um `baixar` que reporta progresso
- **THEN** o emissor recebe `ferramenta_progresso` com `{ nome, fase:'baixando', bytes, total }` e o POST só responde ao fim da instalação

#### Scenario: Barra na tela real (verificação na tela)
- **WHEN** o usuário aciona "Instalar" no ffmpeg e o download se refaz (zip re-baixado sobre a instalação existente)
- **THEN** o card mostra barra determinística avançando com o contador de MB; na fase de pip do ComfyUI a barra fica indeterminística com o rótulo "Instalando dependências (pip)…"

### Requirement: Serviço Ollama com keep_alive por request
O serviço Ollama SHALL listar os modelos instalados e SHALL enviar `keep_alive` por request: `0` quando há conflito de GPU com outro job, sem forçar `0` quando não há conflito. O app SHALL NOT usar variável de ambiente para isso.

#### Scenario: Listagem e política keep_alive (C-12, teste automatizado)
- **WHEN** o serviço consulta um servidor Ollama fake
- **THEN** lista os modelos; com contexto de conflito na mesma GPU a request carrega `keep_alive: 0`, e sem conflito não força `0`

### Requirement: Modelos Ollama para o seletor
`GET /api/ollama/modelos` SHALL devolver `{ modelos, escolhido, escolhido_instalado, sugerido, vram_total_gb }`. `modelos` SHALL trazer só os modelos instalados no Ollama que têm a capacidade `vision`, cada um com `nome`, `tamanho_bytes` e `cabe_na_vram`, ordenados por nome. `cabe_na_vram` SHALL ser `true` quando o tamanho do modelo mais 1,5 GB de folga é menor ou igual à VRAM total da maior placa, `false` quando passa disso e `null` quando o tamanho ou a VRAM não são conhecidos. `escolhido` SHALL ser o modelo de IA do sistema gravado (ou `null`) e `escolhido_instalado` SHALL dizer se ele está em `modelos`. `sugerido` SHALL ser o menor modelo da lista com `cabe_na_vram` diferente de `false`, ou `null` quando nenhum serve. Com o Ollama sem responder, SHALL responder 503 no formato de erro padrão, com `erro` e `sugestao` em pt-BR orientando a ligar o Ollama. Ollama ligado sem modelos com visão SHALL responder 200 com lista vazia e `sugerido` nulo.

#### Scenario: Ollama com modelos (teste automatizado)
- **WHEN** um Ollama fake devolve três modelos em `/api/tags` e só dois deles têm `vision` em `/api/show`
- **THEN** a resposta é 200 com os dois nomes, em ordem alfabética, cada um com `tamanho_bytes`

#### Scenario: Aviso de VRAM e sugestão (teste automatizado)
- **WHEN** a maior placa tem 16 GB e os modelos com visão instalados têm 6 GB, 9 GB e 20 GB
- **THEN** os dois primeiros vêm com `cabe_na_vram` verdadeiro, o de 20 GB com falso, e `sugerido` é o de 6 GB

#### Scenario: Sem placa detectada (teste automatizado)
- **WHEN** a lista de placas vem vazia
- **THEN** todos os modelos vêm com `cabe_na_vram` nulo e `sugerido` é o menor modelo com visão

#### Scenario: Escolhido que saiu do Ollama (teste automatizado)
- **WHEN** o modelo de IA do sistema gravado não está mais entre os instalados
- **THEN** a resposta traz `escolhido` com o nome gravado e `escolhido_instalado` falso

#### Scenario: Ollama desligado (teste automatizado)
- **WHEN** a rota é chamada sem Ollama respondendo
- **THEN** a resposta é 503 com `erro` e `sugestao` em pt-BR

### Requirement: Modelo de IA do sistema
O app SHALL ter um único modelo de IA do Ollama, gravado na configuração do sistema. `PUT /api/ollama/modelo` com `{ modelo }` SHALL gravar o modelo quando ele está instalado e tem a capacidade `vision`, e responder com o mesmo corpo de `GET /api/ollama/modelos`. Modelo não instalado ou sem visão SHALL responder 422 com `erro` e `sugestao` em pt-BR, sem mudar o valor gravado. O app SHALL NOT gravar nem trocar o modelo por conta própria: a sugestão só passa a valer quando o usuário salva.

#### Scenario: Gravar o modelo (teste automatizado)
- **WHEN** o cliente envia `PUT /api/ollama/modelo` com um modelo instalado que tem visão
- **THEN** a resposta é 200 com `escolhido` igual ao modelo e `escolhido_instalado` verdadeiro, e a leitura seguinte devolve o mesmo valor

#### Scenario: Modelo sem visão (teste automatizado)
- **WHEN** o cliente envia um modelo instalado sem `vision`
- **THEN** a resposta é 422 com mensagem em pt-BR e o modelo gravado antes continua

#### Scenario: Nada gravado sem o usuário (teste automatizado)
- **WHEN** um banco novo é aberto e `GET /api/ollama/modelos` é chamado com modelos instalados
- **THEN** `sugerido` vem preenchido e `escolhido` continua nulo

### Requirement: Jobs de IA usam o modelo do sistema
Todo pedido de chat ao Ollama feito pelo app (enredo, plano, cenas, memória do episódio, reescrita de cena, tradução, fatos do documento, estudo de vídeo, ficha do canal, termos, triagem e parecer do radar, geração de formato, geração do pacote do episódio, geração da descrição e das tags, tradução da descrição na prévia de voz) SHALL usar o modelo de IA do sistema, lido no começo de cada job. O app SHALL NOT escolher outro modelo por série, por tipo de job nem por regra de reserva.

#### Scenario: Enredo com o modelo do sistema (teste automatizado)
- **WHEN** o modelo do sistema é `modelo-a` e o job de enredo de uma série roda com o Ollama simulado
- **THEN** todos os pedidos de chat do job levam `model` igual a `modelo-a`

#### Scenario: Texto e visão com o mesmo modelo (teste automatizado)
- **WHEN** o job `estudar_video` roda com o modelo do sistema `modelo-a` e o Ollama simulado
- **THEN** o pedido com imagens e o pedido só de texto levam `model` igual a `modelo-a`

#### Scenario: Troca vale no job seguinte (teste automatizado)
- **WHEN** o modelo do sistema muda de `modelo-a` para `modelo-b` entre dois jobs de tradução
- **THEN** o primeiro pede `modelo-a` e o segundo pede `modelo-b`

#### Scenario: Formato com o modelo do sistema (teste automatizado)
- **WHEN** o job `gerar_formato` roda com o modelo do sistema `modelo-a` e, depois, sem modelo gravado
- **THEN** no primeiro caso o pedido e a nova tentativa levam `model` igual a `modelo-a`; no segundo o job termina em erro com "Nenhum modelo de IA foi escolhido.", sem pedido ao Ollama e sem gravar formato

#### Scenario: Pacote com o modelo do sistema (teste automatizado)
- **WHEN** os jobs `gerar_pacote` e `gerar_descricao` rodam com o modelo do sistema `modelo-a` e, depois, sem modelo gravado
- **THEN** no primeiro caso todos os pedidos levam `model` igual a `modelo-a`; no segundo cada job termina em erro com "Nenhum modelo de IA foi escolhido.", sem pedido ao Ollama e sem alterar o pacote

### Requirement: Erro sem modelo escolhido
Sem modelo de IA do sistema gravado, todo job de IA SHALL terminar em erro, antes de chamar o Ollama, com a mensagem "Nenhum modelo de IA foi escolhido." e a sugestão "Escolha o modelo de IA em Sistema.". A prévia de voz com descrição em português SHALL responder 422 com a mesma mensagem e sugestão.

#### Scenario: Job sem modelo (teste automatizado)
- **WHEN** um job de enredo, um de triagem do radar e um de estudo de vídeo rodam sem modelo gravado
- **THEN** cada um termina em erro com a mensagem e a sugestão acima, e o Ollama simulado não recebe nenhum pedido

#### Scenario: Prévia de voz sem modelo (teste automatizado)
- **WHEN** a prévia de uma voz desenhada recebe uma descrição em português sem modelo gravado
- **THEN** a resposta é 422 com a mesma mensagem e sugestão

### Requirement: Seção Modelo de IA na tela Sistema
A tela Sistema SHALL ter a seção "Modelo de IA", com um seletor dos modelos com visão instalados, cada opção com o nome e o tamanho, e o botão "Salvar". Sem modelo gravado, o seletor SHALL vir com o sugerido e o texto "Sugestão: confirme em Salvar", e nada SHALL ser gravado antes do clique.

#### Scenario: Sugestão na primeira vez (teste automatizado)
- **WHEN** a seção abre com `escolhido` nulo e `sugerido` preenchido
- **THEN** o seletor mostra o sugerido com o texto de sugestão, e nada é gravado até o clique em "Salvar"

#### Scenario: Salvar o modelo (teste automatizado)
- **WHEN** o usuário escolhe um modelo e clica em "Salvar"
- **THEN** o modelo é gravado pela API e o texto de sugestão some

#### Scenario: Escolher na tela real (verificação na tela)
- **WHEN** o usuário abre Sistema no app com o Ollama ligado, confirma a sugestão e recarrega a tela
- **THEN** a lista mostra só modelos com visão, com o tamanho, e o modelo salvo continua escolhido depois de recarregar

### Requirement: Avisos da seção Modelo de IA
Um modelo com `cabe_na_vram` falso SHALL aparecer com o aviso de que não cabe na memória de vídeo da placa, e o usuário SHALL poder salvá-lo mesmo assim. Modelo gravado que não está mais instalado SHALL mostrar um aviso pedindo outra escolha. Sem modelo com visão instalado, a seção SHALL dizer isso e como instalar um, sem o "Salvar"; com o Ollama desligado, SHALL mostrar a mensagem, a sugestão e "Tentar de novo".

#### Scenario: Aviso de VRAM (teste automatizado)
- **WHEN** o usuário escolhe um modelo com `cabe_na_vram` falso
- **THEN** a seção mostra o aviso de que o modelo não cabe na memória de vídeo e o "Salvar" continua habilitado

#### Scenario: Modelo gravado desinstalado (teste automatizado)
- **WHEN** a seção abre com `escolhido_instalado` falso
- **THEN** mostra o aviso de que o modelo gravado não está mais instalado e pede outra escolha

#### Scenario: Sem modelo com visão (teste automatizado)
- **WHEN** a lista vem vazia
- **THEN** a seção mostra a mensagem de que nenhum modelo com visão está instalado e não mostra o "Salvar"

#### Scenario: Ollama desligado na seção (teste automatizado)
- **WHEN** a lista responde 503
- **THEN** a seção mostra a mensagem, a sugestão e o botão "Tentar de novo"

### Requirement: Link para Sistema no erro de modelo
Onde o app mostra a sugestão de um erro de job (fila, gaveta de jobs e alertas das telas de roteiro, referências e radar), a sugestão "Escolha o modelo de IA em Sistema." SHALL vir com um link que abre a tela Sistema.

#### Scenario: Link na fila (teste automatizado)
- **WHEN** a fila mostra um job em erro com a sugestão "Escolha o modelo de IA em Sistema."
- **THEN** a linha do job tem um link para `/sistema`; um job com outra sugestão não tem o link

#### Scenario: Do erro à correção (verificação na tela)
- **WHEN** o usuário, sem modelo escolhido, pede um enredo, vê o erro, segue o link, salva o modelo e pede de novo
- **THEN** o primeiro job termina com o erro e o link, e o segundo roda com o modelo salvo
