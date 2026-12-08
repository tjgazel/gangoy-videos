# Spec Delta

## ADDED Requirements

### Requirement: Episódio e documento no wizard
O wizard de novo projeto SHALL ter:
- **no passo Ideia:** um campo de arquivo opcional "Documento com a história", que aceita `.txt`, `.md` e `.pdf`;
- **no passo Técnica:** o campo numérico "Minutos por episódio", de 3 a 10 e com padrão 5, com a ajuda "Alvo; cada episódio fica entre 1 min a menos e 1 min a mais".

#### Scenario: Campos no wizard (teste automatizado)
- **WHEN** o usuário abre o wizard
- **THEN** o passo Ideia tem o campo de arquivo que aceita `.txt`, `.md` e `.pdf`, e o passo Técnica tem "Minutos por episódio" valendo 5

### Requirement: Criação com documento
Ao criar, o app SHALL:
1. criar o projeto;
2. enviar o documento, quando houver um;
3. criar as sementes;
4. enfileirar o enredo.

Se o envio do documento falhar, o wizard SHALL mostrar o erro e a sugestão e SHALL NOT enfileirar o enredo. O projeto já criado SHALL ficar na lista, para o usuário tentar de novo.

#### Scenario: Wizard com documento (teste automatizado)
- **WHEN** o usuário escolhe um `.md`, define 7 minutos e clica em "Criar"
- **THEN** o projeto é criado com `max_min_episodio` 7, o documento é enviado antes de enfileirar o enredo e a rota passa a ser `/projetos/:id/roteiro`

#### Scenario: Documento recusado (teste automatizado)
- **WHEN** o envio do documento responde 422
- **THEN** o wizard mostra o erro e a sugestão, e `gerar_enredo` não é chamado

### Requirement: Cenas agrupadas por episódio
Com mais de um episódio, as etapas Roteiro, Cenas, Render e Voz SHALL agrupar as cenas sob o cabeçalho "Episódio N · título · duração". A etapa Roteiro SHALL listar os episódios com o resumo, o estado de geração e, nos que estão em erro ou prontos, o botão "Gerar de novo a partir deste episódio". Com um episódio só, as telas SHALL ficar como hoje.

#### Scenario: Agrupamento (teste automatizado)
- **WHEN** a etapa Cenas recebe 5 cenas, 3 no episódio 1 e 2 no episódio 2
- **THEN** a tela mostra dois cabeçalhos com 3 e 2 cards, na ordem

#### Scenario: Projeto em episódios na tela (verificação na tela)
- **WHEN** o usuário gera o enredo de um projeto com 2 episódios e percorre Roteiro, Cenas e Render
- **THEN** as cenas aparecem agrupadas por episódio, com título e duração, e o dock mostra um job por episódio

### Requirement: Montagem por episódio
Com mais de um episódio, a etapa Montagem SHALL mostrar um bloco por episódio. Cada bloco SHALL ter o título, a duração, o botão "Exportar episódio N", o progresso e o player do arquivo do episódio, com o aviso de desatualizado quando for o caso. O player SHALL usar a `url` vinda de `GET /api/projetos/:id/montagem`, não um nome fixo.

#### Scenario: Exportar um episódio (teste automatizado)
- **WHEN** o usuário clica em "Exportar episódio 2"
- **THEN** a tela chama `exportar_mp4(id, 2)` e, ao concluir, o bloco do episódio 2 mostra o player com a url do episódio 2

#### Scenario: Dois vídeos na tela (verificação na tela)
- **WHEN** um projeto com 2 episódios prontos exporta os dois pela Montagem
- **THEN** aparecem dois players, e a etapa fica pronta no stepper só depois do segundo
