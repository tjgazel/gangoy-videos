# seguranca-local Specification

## Purpose
Impedir que sites abertos no navegador ou outros clientes sem a sessão do app chamem a API local, exigindo token de sessão e origem conhecida.

## Requirements

### Requirement: Token de sessão obrigatório
Quando a segurança estiver ativa, a API SHALL exigir em toda requisição, exceto o preflight `OPTIONS`, o header `X-Gangoy-Token` igual ao token da execução, comparado em tempo constante. Sem token ou com token errado, a API SHALL responder 401 no formato de erro padronizado, com mensagem em pt-BR, sem executar a rota.

#### Scenario: Sem token (teste automatizado)
- **WHEN** `GET /api/projetos` chega sem o header `X-Gangoy-Token`
- **THEN** a resposta é 401 em JSON com mensagem em pt-BR e nenhuma rota é executada

#### Scenario: Token errado (teste automatizado)
- **WHEN** `DELETE /api/projetos/<id>` chega com um token diferente do da execução
- **THEN** a resposta é 401 e o projeto continua no banco

#### Scenario: Token certo (teste automatizado)
- **WHEN** `GET /api/projetos` chega com o token da execução
- **THEN** a resposta é 200 com a lista de projetos

### Requirement: Token na query só para eventos e mídia
A API SHALL aceitar o token no parâmetro de query `t` somente em `GET /api/eventos` e `GET /api/midia/*`. Em qualquer outra rota ou método, o token na query SHALL ser ignorado.

#### Scenario: Stream de eventos com token na query (teste automatizado)
- **WHEN** `GET /api/eventos?t=<token>` é aberto sem header
- **THEN** a stream SSE é aceita (200, `text/event-stream`)

#### Scenario: Mídia com token na query (teste automatizado)
- **WHEN** `GET /api/midia/<id>/cena_1/imagem.png?t=<token>` é pedido sem header
- **THEN** o arquivo é servido

#### Scenario: Query não vale em outra rota (teste automatizado)
- **WHEN** `POST /api/ferramentas/ffmpeg/instalar?t=<token>` chega sem header
- **THEN** a resposta é 401 e nada é instalado

### Requirement: Origem restrita
A API SHALL recusar com 403, antes de checar o token, toda requisição cujo header `Origin` não esteja na lista de origens permitidas (em dev, o dev server do renderer; no app empacotado, `app://gangoy`). Para origem permitida, SHALL devolver `Access-Control-Allow-Origin` com a própria origem e `Vary: Origin`, e SHALL NOT devolver `*`. Requisição sem `Origin` segue para a checagem do token.

#### Scenario: Site externo (teste automatizado)
- **WHEN** uma requisição chega com `Origin: https://exemplo.com`, mesmo com token certo
- **THEN** a resposta é 403 e não traz `Access-Control-Allow-Origin`

#### Scenario: Preflight do renderer (teste automatizado)
- **WHEN** `OPTIONS /api/projetos` chega com `Origin: http://localhost:5173`
- **THEN** a resposta é 204 com `Access-Control-Allow-Origin: http://localhost:5173` e `X-Gangoy-Token` entre os headers permitidos

#### Scenario: Site externo no navegador do usuário (verificação na tela)
- **WHEN** com o app aberto, o usuário roda `fetch('http://127.0.0.1:8787/api/projetos')` no console de um site qualquer no navegador
- **THEN** a chamada falha e a API não executa a rota

### Requirement: Boot real sempre com token
O início real da API SHALL sempre ativar a segurança: usa o token recebido do ambiente ou, sem ele, gera um token aleatório de 32 bytes e o imprime no console. O token SHALL mudar a cada execução.

#### Scenario: Sem token no ambiente (teste automatizado)
- **WHEN** o servidor é iniciado pelo caminho de boot real sem `GANGOY_TOKEN`
- **THEN** uma requisição sem token recebe 401 e o token gerado tem 64 caracteres hexadecimais

#### Scenario: Token do ambiente (teste automatizado)
- **WHEN** o servidor é iniciado com `GANGOY_TOKEN` definido
- **THEN** só esse token é aceito

### Requirement: Token entregue ao renderer
O renderer SHALL obter o token sem acesso ao Node: no Electron, pela ponte do preload; no dev server aberto em navegador, por uma meta tag injetada só pelo dev server. O build de produção do renderer SHALL NOT conter token.

#### Scenario: Ponte do Electron (teste automatizado)
- **WHEN** a ponte expõe `token` e o cliente pede o token
- **THEN** o cliente usa o token da ponte

#### Scenario: Meta tag em dev (teste automatizado)
- **WHEN** não há ponte e o documento tem `<meta name="gangoy-token" content="X">`
- **THEN** o cliente usa `X`

#### Scenario: Build sem token (teste automatizado)
- **WHEN** o plugin da meta tag é aplicado no modo build
- **THEN** o `index.html` gerado não tem a meta tag

#### Scenario: Fluxo de dev intacto (verificação na tela)
- **WHEN** o usuário roda `npm run dev` e usa o app (lista de projetos, imagens das cenas, dock de jobs ao vivo)
- **THEN** tudo funciona como antes, sem erro 401 no console
