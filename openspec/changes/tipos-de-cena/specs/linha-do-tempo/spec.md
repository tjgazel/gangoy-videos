## MODIFIED Requirements

### Requirement: Formato versionado da linha do tempo
A linha do tempo SHALL ser um JSON com `versao` (inteiro, hoje 2), `fps`, `largura`, `altura`, `duracao_s`, `estilo_legenda`, `marca` e `trilhas`, cada trilha com `id`, `tipo` e `itens` com `inicio_s` e `fim_s`. Os tipos desta versão SHALL ser `narracao`, `cenas`, `legenda`, `musica` e `efeitos`. Arquivos SHALL ser caminhos relativos à pasta do projeto. JSON com `versao` diferente da suportada (inclusive a 1) ou com tipo de trilha desconhecido SHALL ser recusado com erro em pt-BR.

#### Scenario: Versão futura recusada (teste automatizado)
- **WHEN** o contrato valida uma linha do tempo com `versao: 3`
- **THEN** a validação falha com mensagem em pt-BR que cita a versão não suportada

#### Scenario: Versão 1 recusada (teste automatizado)
- **WHEN** o contrato valida uma linha do tempo guardada com `versao: 1`
- **THEN** a validação falha com mensagem em pt-BR que cita a versão, sem conversão para a versão 2

#### Scenario: Trilha desconhecida (teste automatizado)
- **WHEN** o contrato valida uma linha do tempo com uma trilha `tipo: "transicao"` na versão 2
- **THEN** a validação falha citando o tipo de trilha

### Requirement: Visual da cena na linha do tempo
Cada item da trilha `cenas` SHALL dizer o visual da cena: `grafico` (o gráfico da cena, com os seus campos e o instante de entrada), `video` (o vídeo de movimento por IA de uma cena `video_ia`, com o último quadro congelado se for mais curto que a cena), `imagem` (a imagem da cena com o movimento Ken Burns escolhido, na duração toda da cena, também para a cena `video_ia` que caiu para imagem) ou `espera` (sem imagem nem vídeo).

#### Scenario: Vídeo mais curto que a fala (teste automatizado)
- **WHEN** a cena `video_ia` tem `video.mp4` de 4 s e a fala ocupa 7 s
- **THEN** o item tem visual `video` com `congelar_final: true` e dura 7 s

#### Scenario: Cena sem imagem (teste automatizado)
- **WHEN** a cena `imagem` não tem imagem nem vídeo
- **THEN** o item tem visual `espera`

#### Scenario: Cena de gráfico (teste automatizado)
- **WHEN** a cena é `grafico` com um `numero` cuja `palavra_gatilho` começa 1,2 s depois do início da cena
- **THEN** o item tem visual `{ tipo: "grafico", grafico }` com a entrada em 1,2 s, sem imagem

#### Scenario: Vídeo IA que caiu para imagem (teste automatizado)
- **WHEN** a cena `video_ia` tem `imagem.png`, não tem vídeo e está marcada como caída para imagem
- **THEN** o item tem visual `imagem`

### Requirement: Persistência e API da linha do tempo
A linha do tempo SHALL ser guardada por projeto e episódio. A API SHALL ter `GET /api/projetos/:id/episodios/:n/linha-do-tempo` (a linha do tempo, `desatualizada` e as pendências; 404 sem ela), `POST .../linha-do-tempo` (monta e grava) e `PATCH .../linha-do-tempo` (ajustes, validados). Projeto ou episódio inexistente SHALL responder 404 com `{ erro }` em pt-BR.

#### Scenario: Montar e ler (teste automatizado)
- **WHEN** o cliente faz `POST` e depois `GET` da linha do tempo do episódio 1 com a narração completa
- **THEN** o `GET` devolve 200 com a mesma linha do tempo, `versao: 2` e `desatualizada: false`

#### Scenario: Ajuste inválido (teste automatizado)
- **WHEN** o `PATCH` pede mover um corte em 3 s
- **THEN** a resposta é 422 em pt-BR e a linha do tempo guardada não muda

### Requirement: Linha do tempo desatualizada
A linha do tempo SHALL ficar `desatualizada` quando a voz, a imagem, o vídeo, o efeito, o texto falado, o tipo ou o gráfico de alguma cena do episódio mudarem depois de ela ter sido montada, quando uma faixa de música do episódio mudar, ou quando uma cena entrar ou sair do episódio.

#### Scenario: Voz ressintetizada (teste automatizado)
- **WHEN** a cena 2 é ressintetizada depois da montagem
- **THEN** o `GET` devolve `desatualizada: true`

#### Scenario: Tipo trocado (teste automatizado)
- **WHEN** a cena 3 passa de `imagem` para `grafico` depois da montagem
- **THEN** o `GET` devolve `desatualizada: true`

## ADDED Requirements

### Requirement: Trilhas de música e efeitos na montagem
A montagem SHALL pôr na trilha `musica` um item `{ arquivo, inicio_s, fim_s }` por bloco com faixa gerada: do início da primeira cena do bloco até o início do bloco seguinte mais 1,5 s de sobreposição (o último até `duracao_s`). Na trilha `efeitos`, SHALL pôr um item por cena com `efeito.flac`, no início da cena e com a duração do efeito. Bloco ou cena sem arquivo SHALL ficar sem item.

#### Scenario: Dois blocos com sobreposição (teste automatizado)
- **WHEN** um episódio de 60 s tem o bloco 2 começando na cena que inicia em 25 s, e os dois blocos têm faixa
- **THEN** a trilha `musica` tem os itens [0; 26,5] e [25; 60]

#### Scenario: Efeito no início da cena (teste automatizado)
- **WHEN** a cena 4 começa em 18 s e tem `efeito.flac` de 3 s, e a cena 5 não tem efeito
- **THEN** a trilha `efeitos` tem um item [18; 21] e nenhum da cena 5

### Requirement: Marca do canal na linha do tempo
A raiz da linha do tempo SHALL trazer `marca` { `cor_principal`, `cor_destaque`, `fonte_titulos`, `logo_url`? } do canal da série, usada pelos gráficos e pela legenda.

#### Scenario: Marca montada (teste automatizado)
- **WHEN** a linha do tempo de uma série cujo canal tem cores, fonte e logo é montada
- **THEN** `marca` traz as duas cores, a fonte e `logo_url`; sem logo, `logo_url` fica de fora
