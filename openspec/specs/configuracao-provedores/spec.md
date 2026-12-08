# configuracao-provedores Specification

## Purpose
Página Configurações do app: cadastro dos serviços externos (provedores de voz e IA, plataformas de publicação), com credenciais cifradas pela DPAPI do Windows, mascaradas na tela, teste de conexão e resolução única banco → ambiente → padrão.

## Requirements

### Requirement: Página Configurações
O app SHALL ter uma página "Configurações", aberta pelo rail, com as seções "Provedores de voz e IA", "Plataformas de publicação" e "Pasta de trabalho". Cada serviço externo SHALL aparecer como um cartão com nome, estado ("Configurado", "Não configurado" ou "Usando variável de ambiente") e os seus campos. Nesta change, as seções têm os cartões ElevenLabs (voz) e YouTube (publicação).

#### Scenario: Seções e cartões (teste automatizado)
- **WHEN** a página Configurações é montada com o backend simulado sem nada salvo
- **THEN** mostra as três seções, o cartão ElevenLabs em "Provedores de voz e IA" e o cartão YouTube em "Plataformas de publicação", ambos "Não configurado"

#### Scenario: Navegação real (verificação na tela)
- **WHEN** o usuário clica em Configurações no rail do app rodando
- **THEN** a página abre com os cartões e a pasta de trabalho atual

### Requirement: Credenciais cifradas e nunca devolvidas
O backend SHALL guardar no banco do app os campos secretos de cada provedor (chave da API do ElevenLabs, Client Secret do YouTube) cifrados com a proteção de dados do usuário do Windows, nunca em texto puro. Nenhuma resposta da API SHALL conter o valor de um campo secreto: o backend SHALL devolver apenas se ele está preenchido e os seus quatro últimos caracteres. Campos não secretos (cota, preço do crédito, câmbio, Client ID) SHALL ser guardados e devolvidos sem cifra.

#### Scenario: Banco sem texto puro (teste automatizado)
- **WHEN** a chave `sk_teste_123456abcd` é salva pelo endpoint do ElevenLabs
- **THEN** a linha no banco não contém `sk_teste_123456abcd` e decifrar o valor guardado devolve a chave original

#### Scenario: Resposta mascarada (teste automatizado)
- **WHEN** `GET` dos provedores é chamado depois de salvar a chave
- **THEN** o ElevenLabs aparece com `configurado: true` e final `abcd`, e o corpo da resposta não contém a chave inteira

#### Scenario: Campo secreto em branco não apaga (teste automatizado)
- **WHEN** o cartão é salvo com a chave em branco e a cota alterada
- **THEN** a cota muda e a chave guardada continua a mesma

#### Scenario: Remover credencial (teste automatizado)
- **WHEN** o usuário remove a chave do ElevenLabs
- **THEN** o campo deixa de estar configurado e o backend volta a usar a variável de ambiente, se houver

#### Scenario: Falha de cifra (teste automatizado)
- **WHEN** a cifra do Windows falha ao salvar
- **THEN** o backend responde erro em pt-BR, não grava nada e não registra a chave em log

### Requirement: Origem única das configurações do ElevenLabs
Catálogo de vozes, síntese e cartão de custo SHALL ler a chave, a cota mensal de créditos, o preço do crédito em dólar e o câmbio de uma mesma origem: o valor salvo na página quando houver, senão a variável de ambiente, senão o padrão atual (cota 10000, preço 0, câmbio 1). Uma alteração salva SHALL valer na chamada seguinte, sem reiniciar o app.

#### Scenario: Banco antes do ambiente (teste automatizado)
- **WHEN** há chave no ambiente e outra salva na página
- **THEN** o catálogo e a síntese usam a chave salva

#### Scenario: Ambiente como reserva (teste automatizado)
- **WHEN** não há chave salva e há chave no ambiente
- **THEN** o catálogo usa a chave do ambiente e o cartão mostra "Usando variável de ambiente"

#### Scenario: Cota vale sem reiniciar (teste automatizado)
- **WHEN** a cota é alterada na página e o resumo de custo é pedido em seguida
- **THEN** o resumo já usa a cota nova

### Requirement: Testar conexão do ElevenLabs
O cartão do ElevenLabs SHALL ter o botão "Testar conexão", que tenta listar as vozes com a chave em vigor e mostra "Conexão ok" com a quantidade de vozes, "Chave inválida" (recusa de autenticação) ou "Sem conexão com o ElevenLabs" (falha de rede). O teste SHALL ser feito pelo backend, sem expor a chave ao frontend.

#### Scenario: Resultados do teste (teste automatizado)
- **WHEN** o endpoint de teste é chamado com o cliente do ElevenLabs simulado respondendo vozes, 401 e erro de rede
- **THEN** devolve, respectivamente, ok com a contagem, "Chave inválida" e "Sem conexão com o ElevenLabs"

#### Scenario: Sem chave (teste automatizado)
- **WHEN** o teste é pedido sem chave salva nem no ambiente
- **THEN** responde "Chave não configurada" sem chamar o ElevenLabs

#### Scenario: Chave real (verificação na tela)
- **WHEN** o usuário cola a própria chave no cartão, salva e clica em "Testar conexão"
- **THEN** a tela mostra "Conexão ok", o campo exibe só o final da chave e o catálogo de vozes passa a trazer as vozes do ElevenLabs

### Requirement: Credenciais OAuth do YouTube
O cartão do YouTube SHALL guardar o Client ID (não secreto) e o Client Secret (secreto) de um app OAuth do Google Cloud, com as mesmas regras de cifra e máscara, e SHALL mostrar o estado "Conta não conectada", já que a conexão da conta fica para uma change futura.

#### Scenario: Salvar credenciais do YouTube (teste automatizado)
- **WHEN** Client ID e Client Secret são salvos
- **THEN** a resposta traz o Client ID inteiro, o Client Secret só com o final e o estado "Conta não conectada"
