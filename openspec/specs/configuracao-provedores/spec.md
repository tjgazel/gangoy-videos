# configuracao-provedores Specification

## Purpose
Página Configurações do app: cadastro dos serviços externos (provedores de voz e IA, plataformas de publicação), com credenciais cifradas pela DPAPI do Windows, mascaradas na tela, teste de conexão e resolução única banco → ambiente → padrão.

## Requirements

### Requirement: Página Configurações
O app SHALL ter uma página "Configurações", aberta pelo rail, com as seções "Plataformas de publicação" e "Pasta de trabalho". Cada serviço externo SHALL aparecer como um cartão com nome, estado ("Configurado", "Não configurado" ou "Usando variável de ambiente") e os seus campos. Hoje o único cartão é o do YouTube.

#### Scenario: Seções e cartões (teste automatizado)
- **WHEN** a página Configurações é montada com o backend simulado e nada salvo
- **THEN** mostra as duas seções e o cartão YouTube "Não configurado", sem cartão ElevenLabs

#### Scenario: Navegação real (verificação na tela)
- **WHEN** o usuário clica em Configurações no rail do app rodando
- **THEN** a página abre com o cartão YouTube e a pasta de trabalho atual

### Requirement: Credenciais OAuth do YouTube
O cartão do YouTube SHALL guardar o Client ID (não secreto) e o Client Secret (secreto) de um app OAuth do Google Cloud, com as mesmas regras de cifra e máscara, e SHALL mostrar o estado "Conta não conectada", já que a conexão da conta fica para uma change futura.

#### Scenario: Salvar credenciais do YouTube (teste automatizado)
- **WHEN** Client ID e Client Secret são salvos
- **THEN** a resposta traz o Client ID inteiro, o Client Secret só com o final e o estado "Conta não conectada"

### Requirement: Segredos de provedor cifrados e mascarados
O backend SHALL guardar no banco do app os campos secretos de cada provedor (hoje, o Client Secret do YouTube) cifrados com a proteção de dados do usuário do Windows, nunca em texto puro.
- Nenhuma resposta da API SHALL conter o valor de um campo secreto. O backend SHALL devolver só se ele está preenchido e os seus quatro últimos caracteres.
- Campos não secretos SHALL ser guardados e devolvidos sem cifra.

#### Scenario: Banco sem texto puro (teste automatizado)
- **WHEN** o Client Secret `segredo_123456abcd` é salvo pelo endpoint do YouTube
- **THEN** a linha no banco não contém `segredo_123456abcd`, e decifrar o valor guardado devolve o segredo original

#### Scenario: Resposta mascarada (teste automatizado)
- **WHEN** `GET` dos provedores é chamado depois de salvar o segredo
- **THEN** o YouTube aparece com `configurado: true` e o final `abcd`, e o corpo não contém o segredo inteiro

#### Scenario: Campo secreto em branco não apaga (teste automatizado)
- **WHEN** o cartão do YouTube é salvo com o Client Secret em branco e o Client ID alterado
- **THEN** o Client ID muda e o segredo guardado continua o mesmo

#### Scenario: Remover credencial (teste automatizado)
- **WHEN** o usuário remove o Client Secret do YouTube
- **THEN** o campo deixa de estar configurado

#### Scenario: Falha de cifra (teste automatizado)
- **WHEN** a cifra do Windows falha ao salvar
- **THEN** o backend responde com erro em pt-BR, não grava nada e não registra o segredo em log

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
