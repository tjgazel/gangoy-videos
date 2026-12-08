# Spec Delta

## Purpose
Catálogo dos pesos de modelo que o render precisa (checkpoints SDXL), com detecção do que já
está instalado no ComfyUI local e instalação pela tela, com progresso ao vivo.

## ADDED Requirements

### Requirement: Catálogo de modelos com estado de instalação
`GET /api/modelos/catalogo` SHALL devolver a lista de modelos conhecidos, cada um com `id`,
`nome`, `tipo` (`checkpoint`), `arquivo`, `tamanho_bytes`, `url` e `estado`
(`instalado` | `ausente` | `baixando`). Um modelo SHALL ser `instalado` quando o arquivo
existir na pasta de destino do ComfyUI com o tamanho do catálogo. O catálogo SHALL conter
pelo menos um checkpoint SDXL.

#### Scenario: Checkpoint ausente (teste automatizado)
- **WHEN** a pasta `models/checkpoints` do ComfyUI não tem o arquivo do catálogo
- **THEN** o item vem com `estado: "ausente"`

#### Scenario: Checkpoint instalado (teste automatizado)
- **WHEN** o arquivo existe no destino com o tamanho do catálogo
- **THEN** o item vem com `estado: "instalado"`

#### Scenario: Arquivo parcial não conta (teste automatizado)
- **WHEN** existe só o arquivo temporário de download, ou o arquivo tem tamanho diferente
- **THEN** o item vem com `estado: "ausente"`

### Requirement: Instalação de modelo com progresso
`POST /api/modelos/:id/instalar` SHALL iniciar o download em segundo plano e responder
`202 { id, estado: "baixando" }`. O progresso SHALL ir pelo SSE como evento
`modelo_progresso` com `{ id, fase, bytes, total }`, e o evento final SHALL ter `fase`
`concluido` ou `erro` (com `erro` e `sugestao` em pt-BR). O arquivo SHALL ser gravado em
temporário e só renomeado depois de conferidos o tamanho e o sha256 do catálogo.

#### Scenario: Download bem-sucedido (teste automatizado)
- **WHEN** o modelo é instalado a partir de um servidor HTTP fake local
- **THEN** o arquivo final existe no destino, há eventos `modelo_progresso` com `bytes`
  crescentes e o último tem `fase: "concluido"`

#### Scenario: Hash divergente (teste automatizado)
- **WHEN** o conteúdo baixado não confere com o sha256 do catálogo
- **THEN** o temporário é apagado, nenhum arquivo final é criado e o evento final tem
  `fase: "erro"` com mensagem em pt-BR

#### Scenario: Falha de rede (teste automatizado)
- **WHEN** o servidor fake responde HTTP 500
- **THEN** o evento final tem `fase: "erro"` e o estado volta a `ausente`

### Requirement: Instalação idempotente
Modelo já instalado SHALL responder `200` sem baixar de novo; id desconhecido SHALL
responder `404`; um segundo pedido durante o download SHALL responder `202` sem abrir outro
download.

#### Scenario: Pedido repetido durante o download (teste automatizado)
- **WHEN** dois pedidos de instalação do mesmo modelo chegam antes do fim do download
- **THEN** os dois recebem `202` e o servidor fake recebe uma única requisição

#### Scenario: Já instalado e id desconhecido (teste automatizado)
- **WHEN** o pedido é para um modelo já instalado ou para um id fora do catálogo
- **THEN** a resposta é `200` sem download, ou `404` com mensagem em pt-BR

### Requirement: Seção Modelos na tela Sistema
A tela Sistema SHALL ter a seção "Modelos" listando o catálogo com nome, tamanho legível,
estado (`chip_status`) e o botão "Instalar" nos ausentes. Durante o download SHALL mostrar
barra de progresso com porcentagem e bytes; ao concluir, o item SHALL passar a
"instalado" sem recarregar a página; no erro, SHALL mostrar a mensagem e a sugestão.

#### Scenario: Instalar pela tela (teste automatizado)
- **WHEN** o componente recebe eventos `modelo_progresso` simulados após o clique em "Instalar"
- **THEN** a barra mostra a porcentagem e, no evento `concluido`, o chip vira "instalado"

#### Scenario: Download real visível (verificação na tela)
- **WHEN** o usuário clica "Instalar" no checkpoint SDXL em Sistema › Modelos
- **THEN** a barra avança com bytes reais e, no fim, o item aparece como instalado
