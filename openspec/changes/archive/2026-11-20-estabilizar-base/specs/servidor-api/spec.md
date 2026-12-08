## ADDED Requirements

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
