## MODIFIED Requirements

### Requirement: Composição do servidor por DepsServidor
`criar_servidor` SHALL aceitar um único objeto `DepsServidor` (caminho do banco, porta, fonte de recursos, URLs do Ollama e do ComfyUI, ffmpeg, ponte de voz, barramento de eventos, relógio, manipuladores de job, configuração central e segurança com token e origens permitidas, todos opcionais exceto o banco). Sem `seguranca`, o servidor SHALL NOT checar token nem origem (uso exclusivo de testes); o boot real SHALL sempre passar `seguranca`. A chamada posicional antiga SHALL continuar aceita por um adaptador enquanto houver teste que a use.

#### Scenario: Objeto e posicional equivalentes (teste automatizado)
- **WHEN** o servidor é criado com `criar_servidor({ caminho_banco, porta: 0 })` e com `criar_servidor(caminho_banco, 0)`
- **THEN** as duas instâncias respondem `GET /status` com 200

#### Scenario: Barramento injetado (teste automatizado)
- **WHEN** o servidor é criado com um barramento falso e um job é enfileirado
- **THEN** o barramento falso recebe `job_atualizado`

#### Scenario: Segurança injetada (teste automatizado)
- **WHEN** o servidor é criado com `seguranca: { token: 'abc', origens: ['http://localhost:5173'] }`
- **THEN** `GET /status` sem token responde 401 e com `X-Gangoy-Token: abc` responde 200
