# Proposal

## Why

As chaves e os parâmetros dos serviços externos hoje só entram por variável de ambiente
(`ELEVENLABS_API_KEY`, cota, preço e câmbio). Para trocar uma chave é preciso mexer no
Windows e reiniciar o app, e não há como ver se a chave funciona. As próximas changes
(`vozes-gratis` com Azure e Google, `publicacao-automatica` com o YouTube) vão trazer
mais credenciais. O usuário quer uma página do sistema onde ele adiciona e configura
cada serviço, com tudo salvo no banco do app.

## What Changes

- **Página "Configurações"** no menu principal, ao lado de Projetos, Jobs e Sistema,
  com as seções "Provedores de voz e IA", "Plataformas de publicação" e "Pasta de
  trabalho" (a seção de workspace sai da tela Sistema e vem para cá).
- **Cadastro de provedores**: cada serviço é um cartão com os seus campos (chave,
  cota, preço, câmbio...). As credenciais são salvas no banco, **cifradas** com a
  proteção de dados do usuário do Windows (DPAPI), e nunca voltam para o frontend: a
  tela mostra só os quatro últimos caracteres.
- **Testar conexão**: o cartão do ElevenLabs testa a chave listando as vozes e mostra
  o resultado (ok, chave inválida, sem rede).
- **Origem da chave**: o backend usa a chave da página; sem ela, cai na variável de
  ambiente. Catálogo, síntese e cartão de custo passam a ler dessa origem única, sem
  reiniciar o app.
- **YouTube**: o cartão guarda o Client ID e o Client Secret do OAuth do Google
  Cloud, cifrados, prontos para a `publicacao-automatica`.
- A tarefa 3.1 da `voz-provedores` passa a configurar a chave por esta página.

## Capabilities

### New Capabilities
- `configuracao-provedores`: cadastro, armazenamento cifrado, mascaramento, teste e
  resolução das credenciais e parâmetros dos serviços externos.

### Modified Capabilities
- `shell-workspace`: a seção de workspace muda da tela Sistema para a página
  Configurações (mesmo comportamento).

## Impact

- **Backend:** migration 033 (tabela `provedores`), novo `modulos/provedores.ts`
  (registro, cifra DPAPI, resolução), novas rotas `rotas/provedores.ts`;
  `servico_tts.ts`, `rotas/voz.ts` e `consumo_voz.ts` passam a resolver a chave e os
  parâmetros por esse módulo.
- **Frontend:** nova tela `telas/configuracoes.vue`, cartões de provedor, rota e item
  de menu; `sistema.vue` perde a seção de workspace.
- **Dependência:** parte do código da `voz-provedores` (ainda não arquivada); esta
  change entra antes da 3.1 dela.
- **Fora do escopo:**
  - conectar a conta do YouTube (consentimento OAuth, token, upload): fica na
    `publicacao-automatica`, que usa as credenciais guardadas aqui;
  - os cartões de Azure e Google: entram na `vozes-gratis`, no mesmo registro;
  - cifra em outro sistema operacional além do Windows;
  - várias contas por provedor e troca automática entre contas.
