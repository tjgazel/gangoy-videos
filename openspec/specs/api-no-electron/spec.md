# api-no-electron Specification

## Purpose
Fazer o app empacotado subir, usar e encerrar a própria API local, sem terminal nem `npm run dev`.

## Requirements

### Requirement: API iniciada pelo Electron no app empacotado
No app empacotado (ou com `GANGOY_SUBIR_API=1`), o processo principal SHALL iniciar a API num processo filho com um token novo, a raiz do app, a pasta das migrations, o workspace padrão e as origens permitidas, e SHALL abrir a janela só depois de a API avisar que está pronta. Em desenvolvimento sem essa variável, o processo principal SHALL NOT iniciar a API (o `npm run dev` continua subindo-a). O renderer empacotado SHALL ser carregado pela origem `app://gangoy`.

#### Scenario: API pronta (teste automatizado)
- **WHEN** o processo filho falso envia `{ tipo: 'pronta' }`
- **THEN** a subida resolve e a janela pode ser criada

#### Scenario: Falha no boot da API (teste automatizado)
- **WHEN** o processo filho falso envia `{ tipo: 'erro', mensagem: 'Porta 8787 em uso...' }` ou não responde em 20 s
- **THEN** a subida rejeita com mensagem em pt-BR, que o main mostra num diálogo antes de sair

#### Scenario: Protocolo do app não sai da pasta (teste automatizado)
- **WHEN** o protocolo `app://gangoy` recebe `/../../package.json`
- **THEN** o pedido é recusado e só arquivos dentro da pasta do renderer são servidos

#### Scenario: App empacotado sem terminal (verificação na tela)
- **WHEN** o usuário abre o app empacotado, sem `npm run dev:api` rodando
- **THEN** a lista de projetos carrega e um projeto novo pode ser criado

### Requirement: Encerramento da API ao fechar o app
Ao fechar o app, o processo principal SHALL pedir à API que pare (jobs interrompidos e banco fechado), esperar até 10 s e, se ela não sair, encerrá-la à força. Nenhum processo da API SHALL ficar ouvindo na porta depois que o app fecha.

#### Scenario: Parada limpa (teste automatizado)
- **WHEN** o app fecha e o processo filho falso responde ao pedido de parada saindo
- **THEN** o main não chama `kill` e termina a saída

#### Scenario: API travada (teste automatizado)
- **WHEN** o processo filho falso não sai em 10 s
- **THEN** o main chama `kill` e termina a saída

#### Scenario: Nada fica para trás (verificação na tela)
- **WHEN** o usuário fecha o app empacotado
- **THEN** `netstat -ano | findstr 8787` não mostra nada ouvindo
