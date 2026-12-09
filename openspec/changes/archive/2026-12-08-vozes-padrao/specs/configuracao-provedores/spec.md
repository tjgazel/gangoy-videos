## MODIFIED Requirements

### Requirement: Página Configurações
O app SHALL ter uma página "Configurações", aberta pelo rail, com as seções "Plataformas de publicação" e "Pasta de trabalho". Cada serviço externo SHALL aparecer como um cartão com nome, estado ("Configurado", "Não configurado" ou "Usando variável de ambiente") e os seus campos. Hoje o único cartão é o do YouTube.

#### Scenario: Seções e cartões (teste automatizado)
- **WHEN** a página Configurações é montada com o backend simulado e nada salvo
- **THEN** mostra as duas seções e o cartão YouTube "Não configurado", sem cartão ElevenLabs

#### Scenario: Navegação real (verificação na tela)
- **WHEN** o usuário clica em Configurações no rail do app rodando
- **THEN** a página abre com o cartão YouTube e a pasta de trabalho atual

### Requirement: Credenciais cifradas e nunca devolvidas
O backend SHALL guardar no banco do app os campos secretos de cada provedor (hoje, o Client Secret do YouTube) cifrados com a proteção de dados do usuário do Windows, nunca em texto puro.
- Nenhuma resposta da API SHALL conter o valor de um campo secreto. O backend SHALL devolver só se ele está preenchido e os seus quatro últimos caracteres.
- Campos não secretos SHALL ser guardados e devolvidos sem cifra.
- A migration 038 SHALL apagar as linhas do ElevenLabs, com a chave cifrada, a cota, o preço e o câmbio.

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

#### Scenario: Chave antiga do ElevenLabs apagada (teste automatizado)
- **WHEN** a migration 038 roda num banco com a chave do ElevenLabs salva
- **THEN** a tabela `provedores` não tem mais linha `elevenlabs`, e as linhas do YouTube seguem iguais

#### Scenario: Falha de cifra (teste automatizado)
- **WHEN** a cifra do Windows falha ao salvar
- **THEN** o backend responde com erro em pt-BR, não grava nada e não registra o segredo em log

## REMOVED Requirements

### Requirement: Origem única das configurações do ElevenLabs
**Reason**: O ElevenLabs sai do sistema.
**Migration**: Nenhuma. A variável `ELEVENLABS_API_KEY` deixa de ser lida.

### Requirement: Testar conexão do ElevenLabs
**Reason**: O ElevenLabs sai do sistema.
**Migration**: A rota `POST /api/provedores/elevenlabs/testar` deixa de existir.
