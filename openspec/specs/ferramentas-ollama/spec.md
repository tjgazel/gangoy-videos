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

### Requirement: Listagem de modelos instalados
`GET /api/modelos` SHALL devolver os modelos Ollama instalados, e SHALL responder 200 com lista vazia quando o Ollama estiver ausente ou mudo, nunca 500.

#### Scenario: Ollama ausente (F1 DT-9, teste automatizado)
- **WHEN** `GET /api/modelos` é chamado sem Ollama respondendo
- **THEN** a resposta é 200 com lista vazia

### Requirement: Modelos Ollama para o seletor
`GET /api/ollama/modelos` SHALL devolver `{ modelos: [{ nome, tamanho_bytes }] }` com os modelos instalados no Ollama, ordenados por nome. Com o Ollama sem responder, SHALL responder 503 no formato de erro padrão, com `erro` e `sugestao` em pt-BR orientando a ligar o Ollama. Ollama ligado sem modelos SHALL responder 200 com lista vazia.

#### Scenario: Ollama com modelos (teste automatizado)
- **WHEN** um Ollama fake devolve dois modelos em `/api/tags`
- **THEN** a resposta é 200 com os dois nomes, em ordem alfabética

#### Scenario: Ollama desligado (teste automatizado)
- **WHEN** a rota é chamada sem Ollama respondendo
- **THEN** a resposta é 503 com `erro` e `sugestao` em pt-BR
