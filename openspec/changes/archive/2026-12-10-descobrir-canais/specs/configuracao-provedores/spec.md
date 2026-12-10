## ADDED Requirements

### Requirement: API key do YouTube
O cartão do YouTube SHALL ter o campo secreto "API key", usado só para leitura de dados públicos pelo radar de nichos, separado visualmente das credenciais OAuth e com as mesmas regras de cifra, máscara, remoção e variável de ambiente (`YOUTUBE_API_KEY`). O estado do cartão SHALL dizer, em separado, se a API key e se as credenciais OAuth estão configuradas.

#### Scenario: Salvar a API key (teste automatizado)
- **WHEN** a API key `AIzaTeste_1234567890wxyz` é salva pelo endpoint do YouTube
- **THEN** a resposta traz o campo configurado com o final `wxyz`, o corpo não contém a chave inteira e a linha no banco não a contém em texto puro

#### Scenario: Chave pela variável de ambiente (teste automatizado)
- **WHEN** não há chave salva e `YOUTUBE_API_KEY` está definida
- **THEN** o campo aparece configurado com a origem "ambiente"

### Requirement: Teste da API key
`POST /api/provedores/youtube/testar` SHALL fazer uma chamada de leitura à YouTube Data API com a chave resolvida e responder se ela funciona, com mensagem em pt-BR para chave ausente (409), chave recusada, API não ativada no projeto e cota esgotada. A chave SHALL NOT aparecer em resposta nem em log.

#### Scenario: Chave válida (teste automatizado)
- **WHEN** a API simulada responde 200 ao teste
- **THEN** a resposta é `{ ok: true }` e o consumo do dia sobe conforme o custo da chamada

#### Scenario: Chave recusada (teste automatizado)
- **WHEN** a API simulada responde 400 com o motivo de chave inválida
- **THEN** a resposta é `{ ok: false }` com "A chave foi recusada pelo YouTube." e uma sugestão que cita o modal das credenciais

#### Scenario: Sem chave (teste automatizado)
- **WHEN** o teste é pedido sem chave salva nem variável de ambiente
- **THEN** a resposta é 409 com "Cadastre a API key do YouTube em Configurações."

### Requirement: Modal das credenciais
O cartão do YouTube SHALL ter o botão "Como conseguir as credenciais", que abre um modal com os passos numerados para criar o projeto no Google Cloud, ativar a YouTube Data API v3, criar a API key restrita a essa API e criar o cliente OAuth, dizendo qual credencial serve para quê. Os links do modal SHALL abrir no navegador padrão do sistema, nunca dentro do app.

#### Scenario: Conteúdo do modal (teste automatizado)
- **WHEN** o usuário clica em "Como conseguir as credenciais"
- **THEN** o modal mostra as quatro etapas e cada link tem endereço `https://` do Google e abre em janela externa

#### Scenario: Link no navegador (verificação na tela)
- **WHEN** o usuário clica no link do Google Cloud Console no app rodando
- **THEN** a página abre no navegador padrão e o app continua na tela Configurações
