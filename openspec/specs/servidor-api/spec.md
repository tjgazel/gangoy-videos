# servidor-api Specification

## Purpose
Boot controlado do servidor da API: porta ocupada vira erro amigável em pt-BR, nunca crash obscuro.

## Requirements

### Requirement: Início controlado com porta em uso
O servidor da API SHALL, quando a porta pedida já estiver em uso por outro processo, falhar o início com erro controlado que identifica a porta em pt-BR, sem `TypeError` nem exceção não tratada.

#### Scenario: Porta 8787 em uso (teste automatizado)
- **WHEN** outro servidor está ouvindo na porta pedida e `iniciar()` é chamado
- **THEN** a promise é rejeitada com mensagem em pt-BR que contém o número da porta, e nenhum `TypeError` é lançado

#### Scenario: Início normal não muda (teste automatizado)
- **WHEN** a porta está livre e `iniciar()` é chamado
- **THEN** o servidor sobe e `instancia.porta` contém a porta efetivamente vinculada

### Requirement: Erro da API sempre em JSON padronizado
Toda resposta de erro da API SHALL ser JSON no formato `{ erro, sugestao?, problemas? }`, com `erro` e `sugestao` em pt-BR. Um erro operacional conhecido SHALL usar o status HTTP que carrega; uma exceção inesperada SHALL virar 500 com mensagem genérica em pt-BR, sem pilha nem HTML. Campos extras de contexto (`faltantes`, `interrompida_na_cena`) SHALL ser preservados.

#### Scenario: Exceção inesperada vira 500 em JSON (teste automatizado)
- **WHEN** uma rota lança uma exceção não prevista
- **THEN** a resposta é 500 com `Content-Type` JSON e corpo `{ erro, sugestao }` em pt-BR, sem HTML nem pilha

#### Scenario: Erro operacional mantém status e sugestão (teste automatizado)
- **WHEN** uma rota lança um erro operacional com status 422, mensagem e sugestão
- **THEN** a resposta é 422 com `{ erro, sugestao }` iguais aos do erro

#### Scenario: Corpo inválido devolve problemas (teste automatizado)
- **WHEN** `POST /api/projetos` recebe um corpo que viola o contrato
- **THEN** a resposta é 400 com `erro` em pt-BR e `problemas` listando o caminho de cada campo inválido

### Requirement: Ferramentas injetáveis no servidor
O servidor SHALL aceitar, na criação, as sondas de ferramentas e as dependências de instalação, usando as reais só quando não forem informadas, para que os testes não dependam das ferramentas instaladas na máquina.

#### Scenario: Painel de ferramentas determinístico (teste automatizado)
- **WHEN** o servidor é criado com sondas falsas e `GET /api/ferramentas` é chamado
- **THEN** a resposta lista as 5 ferramentas com o estado definido pelas sondas falsas, em qualquer máquina e em execuções repetidas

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
