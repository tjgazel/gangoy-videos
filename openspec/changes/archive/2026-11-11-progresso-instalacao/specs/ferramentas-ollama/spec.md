# Spec Delta

## ADDED Requirements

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
