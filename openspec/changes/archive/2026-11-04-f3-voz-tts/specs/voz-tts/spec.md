# Spec Delta

## Purpose
Motor de voz Kokoro-TTS local (pt-BR) com instalação idempotente, síntese de
áudio por cena como job na fila e resolução de voz por modo do projeto e
falante da cena.

## ADDED Requirements

### Requirement: Kokoro-TTS como ferramenta instalável
O painel Ferramentas SHALL listar o Kokoro-TTS com status presente/ausente e ação idempotente que instala o pacote no Python embutido e os pesos do modelo (detectar → baixar/verificar → reportar). A ação repetida em sistema já instalado SHALL ser no-op. Uma falha SHALL exibir mensagem em pt-BR.

#### Scenario: Kokoro-TTS ausente (F3, teste automatizado)
- **WHEN** o painel verifica o Kokoro-TTS sem pacote nem pesos instalados
- **THEN** o status é "ausente" com mensagem em pt-BR indicando como o app instala

#### Scenario: Instalação idempotente (F3, teste automatizado)
- **WHEN** a ação de instalar é acionada e depois acionada de novo
- **THEN** a segunda vez é no-op e o status é "presente"

#### Scenario: Falha de instalação (F3, teste automatizado)
- **WHEN** a instalação falha (ex.: sem rede no download dos pesos)
- **THEN** o status é "ausente" com mensagem em pt-BR descrevendo a falha

### Requirement: Lista de vozes disponíveis
`GET /api/vozes` SHALL devolver as vozes pt-BR expostas pelo motor (id + nome
amigável). Com o motor ausente a resposta SHALL ser 200 com lista vazia,
nunca 500. A escolha de voz é livre; a lista é informativa (padrão DT-7).

#### Scenario: Vozes com motor presente (F3, teste automatizado)
- **WHEN** `GET /api/vozes` é chamado com o motor respondendo
- **THEN** a resposta lista vozes pt-BR com id e nome

#### Scenario: Vozes com motor ausente (F3, teste automatizado)
- **WHEN** `GET /api/vozes` é chamado sem o motor instalado
- **THEN** a resposta é 200 com lista vazia

### Requirement: Síntese de voz por cena
O sistema SHALL enfileirar um job `sintetizar_voz` por cena, que sintetiza o
texto falado da cena e salva o áudio em `projetos/<alias>/cena_<ordem>/audio.wav`.
Cena sem `texto_fala` (enredo anterior à F3) SHALL usar a `descricao` como texto.

#### Scenario: Síntese bem-sucedida (F3, teste automatizado)
- **WHEN** um job `sintetizar_voz` é executado com motor, voz e texto válidos
- **THEN** o áudio é salvo em `projetos/<alias>/cena_<ordem>/audio.wav`

#### Scenario: Motor ausente (F3, teste automatizado)
- **WHEN** um job `sintetizar_voz` é executado sem o Kokoro-TTS instalado
- **THEN** o job falha com `mensagem` e `sugestao` em pt-BR orientando a instalação

### Requirement: Resolução de voz por projeto e cena
A voz usada na síntese SHALL ser a do narrador quando o modo do projeto for
"narrado" ou o falante da cena for "narrador"; quando o modo for
"personagens" e o falante for um personagem existente, a voz desse personagem
(personagem sem voz usa a voz do narrador); falante desconhecido usa a voz do
narrador.

#### Scenario: Resolução de voz (F3, teste automatizado)
- **WHEN** o modo é "personagens" e a cena tem falante "Ana" (voz `pm_alex`)
- **THEN** a voz usada é `pm_alex`; com falante "narrador" ou modo "narrado", a voz do narrador; personagem sem voz usa a voz do narrador

### Requirement: Síntese de todas as vozes do projeto
`POST /api/voz/:id` SHALL enfileirar um job `sintetizar_voz` por cena do projeto e `GET /api/voz/:id/estado` SHALL devolver o status por cena (pendente, executando, concluido, erro), atualizado via SSE `job_atualizado`.

#### Scenario: Todas as cenas enfileiradas (F3, teste automatizado)
- **WHEN** `POST /api/voz/:id` é chamado num projeto com N cenas
- **THEN** N jobs `sintetizar_voz` ficam na fila e o estado por cena reflete o status de cada job

#### Scenario: Projeto sem cenas (F3, teste automatizado)
- **WHEN** `POST /api/voz/:id` é chamado num projeto sem enredo gerado
- **THEN** a resposta é erro com mensagem em pt-BR orientando gerar o enredo
