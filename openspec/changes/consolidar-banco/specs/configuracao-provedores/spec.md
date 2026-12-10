## ADDED Requirements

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

## REMOVED Requirements

### Requirement: Credenciais cifradas e nunca devolvidas
**Reason**: O texto citava migrações antigas, que deixam de existir com o esquema único `001_esquema.sql`; o comportamento continua no requisito "Segredos de provedor cifrados e mascarados".
**Migration**: Nenhuma; um banco das migrações antigas é guardado ao lado e trocado por um novo (requisito "Banco antigo guardado" de `esquema-banco`).
